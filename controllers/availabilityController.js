import Availability from '../models/Availability.js';
import Provider from '../models/Provider.js';
import Booking from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { SLOTS } from '../utils/bookingRules.js';

const defaultWeekly = () => Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, startTime: '09:00', endTime: '18:00', active: d !== 0 }));

export const getMine = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  const availability = (await Availability.findOne({ provider: provider._id })) || { weekly: defaultWeekly(), daysOff: [] };
  res.json({ availability });
});

export const updateMine = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  const { weekly, daysOff } = req.body;
  if (weekly && (!Array.isArray(weekly) || weekly.some((w) => w.startTime >= w.endTime))) throw new ApiError(400, 'End time must be after start time');
  const availability = await Availability.findOneAndUpdate(
    { provider: provider._id },
    { ...(weekly && { weekly }), ...(daysOff && { daysOff }) },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  res.json({ availability });
});

// Free hourly slots for a provider on a date (used by the booking form)
export async function freeSlots(providerId, date) {
  const avail = (await Availability.findOne({ provider: providerId })) || { weekly: defaultWeekly(), daysOff: [] };
  if (avail.daysOff.includes(date)) return [];
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const rule = avail.weekly.find((w) => w.dayOfWeek === day);
  if (!rule || !rule.active) return [];
  const taken = await Booking.find({ provider: providerId, scheduledDate: date, status: { $in: ['requested', 'accepted', 'on_the_way', 'in_progress'] } }).distinct('timeSlot');
  return SLOTS.filter((s) => s >= rule.startTime && s < rule.endTime && !taken.includes(s));
}

export const providerSlots = asyncHandler(async (req, res) => {
  const { date } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new ApiError(400, 'date=YYYY-MM-DD is required');
  res.json({ date, slots: await freeSlots(req.params.id, date) });
});
