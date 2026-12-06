import mongoose from 'mongoose';

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    nameUr: { type: String, trim: true },
    category: { type: String, enum: ['home', 'health'], required: true, index: true },
    description: { type: String, default: '' },
    basePrice: { type: Number, required: true, min: 0 },
    durationMins: { type: Number, default: 60 },
    icon: { type: String, default: 'Wrench' }, // lucide-react icon name
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

serviceSchema.index({ name: 'text', description: 'text' });

export default mongoose.model('Service', serviceSchema);
