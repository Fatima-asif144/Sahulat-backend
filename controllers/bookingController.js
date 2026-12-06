import Booking from '../models/Booking.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import Counter from '../models/Counter.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { FLOW, PROVIDER_ALLOWED, SLOTS, todayStr, slotLockKey, refundRatio } from '../utils/bookingRules.js';
import { notify, emitBookingUpdate } from '../services/notificationService.js';
import { refundBooking, COMMISSION_RATE } from '../services/paymentService.js';
import { freeSlots } from './availabilityController.js';
import { getIO } from '../sockets/index.js';

const POPULATE = [
  { path: 'service', select: 'name nameUr category icon basePrice' },
  { path: 'customer', select: 'name phone' },
  { path: 'provider', select: 'category ratingAvg status' },
  { path: 'providerUser', select: 'name phone' },
];

async function nextTrackingNumber() {
  const year = new Date().getFullYear();
  const c = await Counter.findOneAndUpdate({ key: `booking-${year}` }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return `SH-${year}-${String(c.seq).padStart(4, '0')}`;
}

const historyEntry = (user, status, note) => ({
  status, at: new Date(), actor: user._id, actorRole: user.role, actorName: user.name, note,
});

// ---------- Create ----------
export const createBooking = asyncHandler(async (req, res) => {
  const { serviceId, providerId, scheduledDate, timeSlot, address, notes } = req.body;

  const service = await Service.findOne({ _id: serviceId, isActive: true });
  if (!service) throw new ApiError(404, 'Service not found');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate || '') || scheduledDate < todayStr()) throw new ApiError(400, 'Choose a valid future date');
  if (!SLOTS.includes(timeSlot)) throw new ApiError(400, 'Invalid time slot');
  if (!address?.line || !address?.area) throw new ApiError(400, 'Address line and area are required');

  let provider = null;
  if (providerId) {
    provider = await Provider.findOne({ _id: providerId, status: 'approved', category: service.category });
    if (!provider) throw new ApiError(400, 'Selected provider is not verified for this service');
    const free = await freeSlots(provider._id, scheduledDate);
    if (!free.includes(timeSlot)) throw new ApiError(409, 'That time slot is not available for this provider');
  }

  let booking;
  try {
    booking = await Booking.create({
      trackingNumber: await nextTrackingNumber(),
      customer: req.user._id,
      service: service._id,
      provider: provider?._id || null,
      providerUser: provider?.user || null,
      scheduledDate, timeSlot,
      address: { line: address.line, area: address.area, city: address.city || 'Karachi' },
      notes,
      price: service.basePrice,
      slotLock: provider ? slotLockKey(provider._id, scheduledDate, timeSlot) : undefined,
      statusHistory: [historyEntry(req.user, 'requested', 'Booking created')],
    });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'That slot was just taken. Please pick another time.');
    throw err;
  }

  // New job alerts
  const message = `${service.name} on ${scheduledDate} at ${timeSlot} in ${booking.address.area}`;
  const targets = provider ? [provider] : await Provider.find({ status: 'approved', category: service.category }).select('user');
  await Promise.all(targets.map((p) => notify(p.user, { title: 'New job request', message, type: 'booking', booking: booking._id })));
  getIO()?.to(targets.map((p) => `user:${p.user}`)).emit('job:new', { bookingId: booking._id, trackingNumber: booking.trackingNumber, message });

  emitBookingUpdate(booking);
  res.status(201).json({ booking: await booking.populate(POPULATE) });
});

// ---------- Read ----------
export const listBookings = asyncHandler(async (req, res) => {
  const { status, q, from, to } = req.query;
  const filter = {};
  if (req.user.role === 'customer') filter.customer = req.user._id;
  if (req.user.role === 'provider') filter.providerUser = req.user._id;
  if (status) filter.status = status;
  if (q) filter.trackingNumber = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (from || to) filter.scheduledDate = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const bookings = await Booking.find(filter).populate(POPULATE).sort({ createdAt: -1 }).limit(200);
  res.json({ bookings });
});

// Jobs nobody has accepted yet, for verified providers of the same category
export const openJobs = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider || provider.status !== 'approved') return res.json({ bookings: [], note: 'Only verified providers can see open jobs' });
  const services = await Service.find({ category: provider.category }).distinct('_id');
  const bookings = await Booking.find({ status: 'requested', providerUser: null, service: { $in: services } })
    .populate(POPULATE).sort({ scheduledDate: 1 }).limit(100);
  res.json({ bookings });
});

export const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate(POPULATE);
  if (!booking) throw new ApiError(404, 'Booking not found');
  const uid = String(req.user._id);
  const isOwner =
    req.user.role === 'admin' ||
    String(booking.customer._id) === uid ||
    String(booking.providerUser?._id) === uid;
  let canView = isOwner;
  if (!canView && req.user.role === 'provider' && booking.status === 'requested' && !booking.providerUser) {
    const p = await Provider.findOne({ user: req.user._id });
    canView = p?.status === 'approved' && p.category === booking.service.category;
  }
  if (!canView) throw new ApiError(403, 'You cannot access this booking');
  res.json({ booking });
});

// ---------- Status changes ----------
const MESSAGES = {
  accepted: 'Your booking was accepted',
  on_the_way: 'Your provider is on the way',
  in_progress: 'Your service has started',
  completed: 'Your service is completed. Please leave a review',
  cancelled: 'Your booking was cancelled',
};

export const updateStatus = asyncHandler(async (req, res) => {
  const { status: to, note } = req.body;
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found');

  const user = req.user;
  const uid = String(user._id);
  const from = booking.status;

  // Rule 1: the transition must be valid
  if (!FLOW[from]?.includes(to)) throw new ApiError(400, `Cannot change status from "${from}" to "${to}"`);

  // Rule 2: who may do it (checked on the server, always)
  let provider = null;
  if (user.role === 'customer') {
    if (String(booking.customer) !== uid) throw new ApiError(403, 'This is not your booking');
    if (to !== 'cancelled') throw new ApiError(403, 'Customers can only cancel bookings');
  } else if (user.role === 'provider') {
    provider = await Provider.findOne({ user: user._id });
    if (!provider || provider.status !== 'approved') throw new ApiError(403, 'Only verified providers can update bookings');
    if (!PROVIDER_ALLOWED.includes(to)) throw new ApiError(403, 'Not allowed');
    const isAssigned = String(booking.providerUser) === uid;
    const isOpenAccept = !booking.providerUser && from === 'requested' && to === 'accepted';
    if (!isAssigned && !isOpenAccept) throw new ApiError(403, 'This job is not assigned to you');
    if (isOpenAccept) {
      const svc = await Service.findById(booking.service);
      if (svc.category !== provider.category) throw new ApiError(403, 'This job is outside your category');
      const free = await freeSlots(provider._id, booking.scheduledDate);
      if (!free.includes(booking.timeSlot)) throw new ApiError(409, 'You are not available at that time');
    }
  } // admin: allowed by transition rules (practically cancel)

  const entry = historyEntry(user, to, note);
  const ended = ['completed', 'cancelled'].includes(to);
  const update = { $set: { status: to }, $push: { statusHistory: entry } };

  let filter = { _id: booking._id, status: from };
  if (to === 'accepted') {
    filter.providerUser = booking.providerUser ? user._id : null;
    update.$set.provider = provider._id;
    update.$set.providerUser = user._id;
    update.$set.slotLock = slotLockKey(provider._id, booking.scheduledDate, booking.timeSlot);
  }
  if (ended) update.$unset = { slotLock: '' };

  let updated;
  try {
    // filter on current status makes this atomic: two providers cannot both accept
    updated = await Booking.findOneAndUpdate(filter, update, { new: true });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, 'You already have a job in that time slot');
    throw err;
  }
  if (!updated) throw new ApiError(409, 'This booking was just updated by someone else. Refresh and try again.');

  // Side effects
  if (to === 'cancelled' && updated.paymentStatus === 'paid') {
    await refundBooking(updated, user.role === 'customer' ? refundRatio(updated) : 1);
  }
  if (to === 'completed') {
    await Provider.updateOne({ _id: updated.provider }, { $inc: { completedJobs: 1, earnings: Math.round(updated.price * (1 - COMMISSION_RATE)) } });
  }

  const fresh = await Booking.findById(updated._id).populate(POPULATE);
  emitBookingUpdate(fresh);

  const trackingText = `${fresh.trackingNumber}: ${MESSAGES[to]}`;
  if (user.role !== 'customer') await notify(fresh.customer._id, { title: 'Booking update', message: trackingText, type: 'booking', booking: fresh._id });
  if (user.role === 'customer' && fresh.providerUser) await notify(fresh.providerUser._id, { title: 'Booking cancelled', message: `${fresh.trackingNumber} was cancelled by the customer`, type: 'booking', booking: fresh._id });

  res.json({ booking: fresh });
});
