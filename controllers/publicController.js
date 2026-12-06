import Booking from '../models/Booking.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

// Public tracking: no names, phone numbers or full address
export const trackBooking = asyncHandler(async (req, res) => {
  const b = await Booking.findOne({ trackingNumber: String(req.params.trackingNumber).toUpperCase() }).populate('service', 'name');
  if (!b) throw new ApiError(404, 'No booking found with this tracking number');
  res.json({
    trackingNumber: b.trackingNumber, service: b.service.name, status: b.status,
    scheduledDate: b.scheduledDate, timeSlot: b.timeSlot, area: b.address.area,
    timeline: b.statusHistory.map((h) => ({ status: h.status, at: h.at })),
  });
});

// FAQ-based assistant (rule based, no external AI)
const FAQ = [
  { k: ['book', 'booking', 'order'], a: 'Open Services, pick a service, choose a date, time and address, then confirm. You can pay from your Sahulat Wallet right after.' },
  { k: ['cancel', 'refund'], a: 'You can cancel before the provider is on the way. Cancelling 2+ hours before the slot refunds 100% to your wallet, otherwise 50%.' },
  { k: ['pay', 'payment', 'wallet', 'money'], a: 'Payments use the Sahulat Wallet. This is a demo: no real money is ever charged.' },
  { k: ['track', 'tracking', 'status'], a: 'Use your tracking number (like SH-2026-0001) on the Track page, or open My Bookings for the live timeline.' },
  { k: ['verify', 'verified', 'badge'], a: 'Providers upload documents which an admin reviews. Verified providers get a badge and are the only ones who can accept jobs.' },
  { k: ['provider', 'join', 'work', 'apply'], a: 'Sign up as a Provider, upload your CNIC and certificates, and wait for admin approval.' },
  { k: ['review', 'rating', 'rate'], a: 'After a job is completed, open the booking and leave 1-5 stars. Provider ratings update automatically.' },
  { k: ['urdu', 'language'], a: 'Use the language switch in the top bar to change between English and Urdu.' },
];

export const askAssistant = asyncHandler(async (req, res) => {
  const q = String(req.body.question || '').toLowerCase();
  const hit = FAQ.find((f) => f.k.some((w) => q.includes(w)));
  res.json({ answer: hit?.a || 'I can help with booking, payments, cancellation, tracking, verification and reviews. Try asking about one of those.' });
});
