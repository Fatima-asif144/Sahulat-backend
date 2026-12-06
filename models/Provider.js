import mongoose from 'mongoose';

const providerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    category: { type: String, enum: ['home', 'health'], required: true, index: true },
    skills: [{ type: String, trim: true }],
    bio: { type: String, maxlength: 500, default: '' },
    areas: [{ type: String, trim: true }],
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    documents: [{ type: { type: String }, url: String, publicId: String, uploadedAt: { type: Date, default: Date.now } }],
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    rejectionReason: String,
    verifiedAt: Date,
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    completedJobs: { type: Number, default: 0 },
    earnings: { type: Number, default: 0 }, // simulated PKR
  },
  { timestamps: true }
);

providerSchema.virtual('verified').get(function () { return this.status === 'approved'; });
providerSchema.set('toJSON', { virtuals: true });

export default mongoose.model('Provider', providerSchema);
