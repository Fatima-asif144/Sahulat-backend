import mongoose from 'mongoose';

// Atomic counters used for tracking numbers
const counterSchema = new mongoose.Schema({ key: { type: String, unique: true }, seq: { type: Number, default: 0 } });
export default mongoose.model('Counter', counterSchema);
