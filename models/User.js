import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Invalid email'] },
    phone: { type: String, trim: true, match: [/^(\+92|0)?3\d{9}$/, 'Invalid Pakistani mobile number'] },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['customer', 'provider', 'admin'], default: 'customer', index: true },
    walletBalance: { type: Number, default: 0, min: 0 }, // PKR, demo only
    addresses: [{ label: String, line: String, area: String, city: { type: String, default: 'Karachi' } }],
    language: { type: String, enum: ['en', 'ur'], default: 'en' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.set('toJSON', { transform: (doc, ret) => { delete ret.password; delete ret.__v; return ret; } });

export default mongoose.model('User', userSchema);
