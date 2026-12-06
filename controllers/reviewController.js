import Booking from '../models/Booking.js';
import Review from '../models/Review.js';
import Provider from '../models/Provider.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { notify } from '../services/notificationService.js';

export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment } = req.body;
  const booking = await Booking.findOne({ _id: bookingId, customer: req.user._id });
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (booking.status !== 'completed') throw new ApiError(400, 'You can only review completed bookings');
  if (await Review.findOne({ booking: booking._id })) throw new ApiError(409, 'You already reviewed this booking');

  const review = await Review.create({ booking: booking._id, customer: req.user._id, provider: booking.provider, rating, comment });

  // Automatic rating aggregation
  const [agg] = await Review.aggregate([
    { $match: { provider: booking.provider } },
    { $group: { _id: '$provider', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Provider.findByIdAndUpdate(booking.provider, { ratingAvg: Math.round(agg.avg * 10) / 10, ratingCount: agg.count });
  await notify(booking.providerUser, { title: 'New review', message: `You received ${rating} stars for ${booking.trackingNumber}`, type: 'info', booking: booking._id });
  res.status(201).json({ review });
});

export const providerReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ provider: req.params.providerId }).populate('customer', 'name').sort({ createdAt: -1 }).limit(50);
  res.json({ reviews });
});
