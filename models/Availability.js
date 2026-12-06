import mongoose from 'mongoose';

// One document per provider: weekly working hours + days off
const availabilitySchema = new mongoose.Schema(
  {
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'Provider', required: true, unique: true },
    weekly: [
      {
        dayOfWeek: { type: Number, min: 0, max: 6, required: true }, // 0 = Sunday
        startTime: { type: String, match: /^\d{2}:00$/, default: '09:00' },
        endTime: { type: String, match: /^\d{2}:00$/, default: '18:00' },
        active: { type: Boolean, default: true },
        _id: false,
      },
    ],
    daysOff: [{ type: String, match: /^\d{4}-\d{2}-\d{2}$/ }],
  },
  { timestamps: true }
);

export default mongoose.model('Availability', availabilitySchema);
