// Vercel serverless entry: REST API only (Vercel cannot hold WebSocket connections)
import 'dotenv/config';
import app from '../app.js';
import connectDB from '../config/db.js';

export default async function handler(req, res) {
  await connectDB();
  return app(req, res);
}
