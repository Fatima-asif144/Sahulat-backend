import mongoose from 'mongoose';

let cached = null; // reused between serverless invocations on Vercel

export default async function connectDB() {
  if (cached) return cached;
  mongoose.set('strictQuery', true);
  cached = mongoose.connect(process.env.MONGO_URI);
  await cached;
  console.log('MongoDB connected');
  return cached;
}
