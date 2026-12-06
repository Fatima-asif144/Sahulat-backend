import mongoose from 'mongoose';
import { STATUS } from '../utils/bookingRules.js';

// History entries are only ever appended, never edited or removed
const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUS, required: true },
    at: { type: Date, default: Date.now },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorRole: { type: String, enum: ['customer', 'provider', 'admin', 'system'] },
    actorName: String,
    note: String,
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: { type: String, unique: true, index: true },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', default: null, index: true },
    providerUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    scheduledDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    timeSlot: { type: String, required: true, match: /^\d{2}:00$/ },
    address: {
      line: { type: String, required: true, trim: true },
      area: { type: String, required: true, trim: true },
      city: { type: String, default: 'Karachi' },
    },
    notes: { type: String, maxlength: 300 },
    price: { type: Number, required: true, min: 0 },
    status: { type: String, enum: STATUS, default: 'requested', index: true },
    paymentStatus: { type: String, enum: ['unpaid', 'paid', 'refunded'], default: 'unpaid' },
    statusHistory: { type: [historySchema], default: [] },
    // Unique key "provider_date_slot" blocks double booking; removed when booking ends
    slotLock: { type: String, unique: true, sparse: true },
  },
  { timestamps: true }
);

bookingSchema.index({ scheduledDate: 1, status: 1 });

// ---- Immutability guards for statusHistory ----
bookingSchema.post('init', function () { this.$locals.historyLen = this.statusHistory.length; });

bookingSchema.pre('save', function () {
  if (!this.isNew && this.isModified('statusHistory')) {
    const before = this.$locals.historyLen ?? 0;
    if (this.statusHistory.length < before) throw new Error('Status history is immutable');
  }
});

const blockHistoryEdits = function () {
  const u = this.getUpdate() || {};
  const touched = JSON.stringify([u.$set, u.$unset, u.$pull, u.$pop, u.$pullAll]);
  if (touched && touched.includes('statusHistory')) throw new Error('Status history is immutable');
  if (u.statusHistory) throw new Error('Status history is immutable');
};
['findOneAndUpdate', 'updateOne', 'updateMany'].forEach((h) => bookingSchema.pre(h, blockHistoryEdits));
['deleteOne', 'deleteMany', 'findOneAndDelete'].forEach((h) =>
  bookingSchema.pre(h, function () { throw new Error('Bookings cannot be deleted'); })
);

export default mongoose.model('Booking', bookingSchema);
