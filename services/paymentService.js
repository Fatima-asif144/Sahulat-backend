import crypto from 'crypto';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import WalletTransaction from '../models/WalletTransaction.js';
import ApiError from '../utils/ApiError.js';
import { notify } from './notificationService.js';

export const COMMISSION_RATE = 0.1; // platform share, simulated

export const newTxnId = (prefix = 'TXN') =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

// Pay a booking from the wallet. Safe to retry: same Idempotency-Key never charges twice.
export async function payBooking(user, bookingId, idempotencyKey) {
  if (!idempotencyKey || idempotencyKey.length < 8) throw new ApiError(400, 'Idempotency-Key header is required (min 8 chars)');

  const existing = await Payment.findOne({ customer: user._id, idempotencyKey });
  if (existing) return { payment: existing, replayed: true };

  const session = await mongoose.startSession();
  let payment;
  try {
    await session.withTransaction(async () => {
      // Atomic flip unpaid -> paid. Only the owner can pay, only for live bookings.
      const booking = await Booking.findOneAndUpdate(
        { _id: bookingId, customer: user._id, paymentStatus: 'unpaid', status: { $nin: ['cancelled', 'completed'] } },
        { $set: { paymentStatus: 'paid' } },
        { new: true, session }
      );
      if (!booking) throw new ApiError(409, 'Booking not found, already paid, or not payable');

      const updated = await User.findOneAndUpdate(
        { _id: user._id, walletBalance: { $gte: booking.price } },
        { $inc: { walletBalance: -booking.price } },
        { new: true, session }
      );
      if (!updated) throw new ApiError(402, 'Insufficient wallet balance');

      const transactionId = newTxnId('PAY');
      [payment] = await Payment.create(
        [{ transactionId, booking: booking._id, customer: user._id, amount: booking.price, idempotencyKey }],
        { session }
      );
      await WalletTransaction.create(
        [{
          transactionId, user: user._id, type: 'payment', direction: 'debit', amount: booking.price,
          balanceAfter: updated.walletBalance, booking: booking._id,
          description: `Payment for ${booking.trackingNumber}`, idempotencyKey,
        }],
        { session }
      );
    });
  } catch (err) {
    if (err.code === 11000) {
      // A parallel request with the same key won the race: return its result
      const again = await Payment.findOne({ customer: user._id, idempotencyKey });
      if (again) return { payment: again, replayed: true };
    }
    throw err;
  } finally {
    session.endSession();
  }

  const booking = await Booking.findById(bookingId);
  await notify(user._id, {
    title: 'Payment successful', type: 'payment', booking: bookingId,
    message: `PKR ${payment.amount} paid for ${booking.trackingNumber} (demo payment).`,
  });
  return { payment, replayed: false };
}

// Refund a paid booking after cancellation. The atomic status flip prevents double refunds.
export async function refundBooking(booking, ratio) {
  const flipped = await Booking.findOneAndUpdate(
    { _id: booking._id, paymentStatus: 'paid' },
    { $set: { paymentStatus: 'refunded' } },
    { new: true }
  );
  if (!flipped) return null;

  const amount = Math.round(booking.price * ratio);
  const user = await User.findByIdAndUpdate(booking.customer, { $inc: { walletBalance: amount } }, { new: true });
  const transactionId = newTxnId('REF');
  await WalletTransaction.create({
    transactionId, user: booking.customer, type: 'refund', direction: 'credit', amount,
    balanceAfter: user.walletBalance, booking: booking._id,
    description: `Refund for ${booking.trackingNumber} (${Math.round(ratio * 100)}%)`,
  });
  await Payment.findOneAndUpdate(
    { booking: booking._id },
    { status: ratio === 1 ? 'refunded' : 'partially_refunded', refundedAmount: amount }
  );
  await notify(booking.customer, {
    title: 'Refund issued', type: 'payment', booking: booking._id,
    message: `PKR ${amount} was returned to your Sahulat Wallet (demo).`,
  });
  return amount;
}

// Demo top-up, also idempotent
export async function topUp(user, amount, idempotencyKey) {
  if (!idempotencyKey || idempotencyKey.length < 8) throw new ApiError(400, 'Idempotency-Key header is required (min 8 chars)');
  if (!Number.isFinite(amount) || amount < 100 || amount > 50000) throw new ApiError(400, 'Amount must be between PKR 100 and 50,000');

  const existing = await WalletTransaction.findOne({ user: user._id, idempotencyKey });
  if (existing) return { tx: existing, replayed: true };

  try {
    const updated = await User.findByIdAndUpdate(user._id, { $inc: { walletBalance: amount } }, { new: true });
    const tx = await WalletTransaction.create({
      transactionId: newTxnId('TOP'), user: user._id, type: 'topup', direction: 'credit',
      amount, balanceAfter: updated.walletBalance, description: 'Demo wallet top-up', idempotencyKey,
    });
    return { tx, replayed: false };
  } catch (err) {
    if (err.code === 11000) {
      // duplicate key means this top-up was already applied; undo the extra credit
      await User.findByIdAndUpdate(user._id, { $inc: { walletBalance: -amount } });
      const tx = await WalletTransaction.findOne({ user: user._id, idempotencyKey });
      return { tx, replayed: true };
    }
    throw err;
  }
}
