import PDFDocument from 'pdfkit';
import User from '../models/User.js';
import Provider from '../models/Provider.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { notify } from '../services/notificationService.js';
import { COMMISSION_RATE } from '../services/paymentService.js';

const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));

export const stats = asyncHandler(async (req, res) => {
  const [customers, providers, providerStatus, byStatus, byCategory, byArea, revenue, trend] = await Promise.all([
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'provider' }),
    Provider.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.aggregate([
      { $lookup: { from: 'services', localField: 'service', foreignField: '_id', as: 's' } }, { $unwind: '$s' },
      { $group: { _id: '$s.category', count: { $sum: 1 } } },
    ]),
    Booking.aggregate([{ $group: { _id: '$address.area', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }]),
    Payment.aggregate([{ $group: { _id: null, gross: { $sum: '$amount' }, refunded: { $sum: '$refundedAmount' } } }]),
    Booking.aggregate([
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: -1 } }, { $limit: 14 }, { $sort: { _id: 1 } },
    ]),
  ]);
  const gross = revenue[0]?.gross || 0;
  const net = gross - (revenue[0]?.refunded || 0);
  const ps = toMap(providerStatus);
  res.json({
    totals: { customers, providers, verifiedProviders: ps.approved || 0, pendingProviders: ps.pending || 0, rejectedProviders: ps.rejected || 0 },
    bookingsByStatus: toMap(byStatus),
    bookingsByCategory: toMap(byCategory),
    bookingsByArea: byArea.map((a) => ({ area: a._id, count: a.count })),
    revenue: { gross, net, platformCommission: Math.round(net * COMMISSION_RATE), note: 'Simulated revenue (demo payments)' },
    bookingsTrend: trend.map((t) => ({ date: t._id, count: t.count })),
  });
});

export const listProviders = asyncHandler(async (req, res) => {
  const filter = req.query.status ? { status: req.query.status } : {};
  const providers = await Provider.find(filter).populate('user', 'name email phone isActive').sort({ createdAt: -1 });
  res.json({ providers });
});

export const reviewProvider = asyncHandler(async (req, res) => {
  const { action, reason } = req.body; // approve | reject
  if (!['approve', 'reject'].includes(action)) throw new ApiError(400, 'action must be approve or reject');
  const provider = await Provider.findById(req.params.id);
  if (!provider) throw new ApiError(404, 'Provider not found');
  if (action === 'approve') {
    if (!provider.documents.length) throw new ApiError(400, 'Provider has not uploaded any documents yet');
    provider.status = 'approved'; provider.verifiedAt = new Date(); provider.rejectionReason = undefined;
  } else {
    provider.status = 'rejected'; provider.rejectionReason = reason || 'Documents not acceptable';
  }
  await provider.save();
  await notify(provider.user, {
    title: action === 'approve' ? 'You are verified!' : 'Application rejected', type: 'provider',
    message: action === 'approve' ? 'Your provider account is verified. You can now accept jobs.' : `Reason: ${provider.rejectionReason}`,
  });
  res.json({ provider });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { role, q } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (q) { const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); filter.$or = [{ name: rx }, { email: rx }]; }
  res.json({ users: await User.find(filter).sort({ createdAt: -1 }).limit(200) });
});

export const toggleUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (String(user._id) === String(req.user._id)) throw new ApiError(400, 'You cannot disable your own account');
  user.isActive = !user.isActive;
  await user.save();
  res.json({ user });
});

export const listPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find().populate('customer', 'name email').populate('booking', 'trackingNumber').sort({ createdAt: -1 }).limit(200);
  res.json({ payments });
});

// ---- Exports ----
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export const exportBookingsCsv = asyncHandler(async (req, res) => {
  const rows = await Booking.find().populate('service', 'name category').populate('customer', 'name').populate('providerUser', 'name').sort({ createdAt: -1 });
  const header = ['Tracking', 'Service', 'Category', 'Customer', 'Provider', 'Date', 'Slot', 'Area', 'Price', 'Status', 'Payment'];
  const lines = rows.map((b) => [b.trackingNumber, b.service?.name, b.service?.category, b.customer?.name, b.providerUser?.name, b.scheduledDate, b.timeSlot, b.address.area, b.price, b.status, b.paymentStatus].map(csvCell).join(','));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="sahulat-bookings.csv"');
  res.send([header.join(','), ...lines].join('\n'));
});

export const exportReportPdf = asyncHandler(async (req, res) => {
  const [byStatus, revenue, providers] = await Promise.all([
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Payment.aggregate([{ $group: { _id: null, gross: { $sum: '$amount' } } }]),
    Provider.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="sahulat-report.pdf"');
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(res);
  doc.fontSize(22).fillColor('#1e3a8a').text('SAHULAT Admin Report');
  doc.fontSize(10).fillColor('#666').text(`Generated ${new Date().toISOString()}`).moveDown();
  doc.fontSize(13).fillColor('#000').text('Bookings by status');
  byStatus.forEach((r) => doc.fontSize(11).text(`  ${r._id}: ${r.count}`));
  doc.moveDown().fontSize(13).text('Providers by status');
  providers.forEach((r) => doc.fontSize(11).text(`  ${r._id}: ${r.count}`));
  doc.moveDown().fontSize(13).text(`Simulated gross revenue: PKR ${revenue[0]?.gross || 0}`);
  doc.moveDown().fontSize(9).fillColor('#e11d48').text('Demo data only. No real money was processed.');
  doc.end();
});
