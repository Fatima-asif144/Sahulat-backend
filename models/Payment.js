import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true }, // one payment per booking
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, default: 'sahulat_wallet' },
    status: { type: String, enum: ['paid', 'refunded', 'partially_refunded'], default: 'paid' },
    refundedAmount: { type: Number, default: 0 },
    idempotencyKey: { type: String, required: true },
    demo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

paymentSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true });

export default mongoose.model('Payment', paymentSchema);
