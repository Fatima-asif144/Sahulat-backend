import mongoose from 'mongoose';

const walletTxSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['topup', 'payment', 'refund'], required: true },
    amount: { type: Number, required: true }, // always positive
    direction: { type: String, enum: ['credit', 'debit'], required: true },
    balanceAfter: { type: Number, required: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    description: String,
    idempotencyKey: String,
  },
  { timestamps: true }
);

walletTxSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });

export default mongoose.model('WalletTransaction', walletTxSchema);
