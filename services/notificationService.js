import Notification from '../models/Notification.js';
import { getIO } from '../sockets/index.js';

// Saves a notification in MongoDB and pushes it live if the user is online
export async function notify(userId, { title, message, type = 'info', booking }) {
  const n = await Notification.create({ user: userId, title, message, type, booking });
  getIO()?.to(`user:${userId}`).emit('notification:new', n);
  return n;
}

// Broadcast a booking change to everyone involved
export function emitBookingUpdate(booking) {
  const io = getIO();
  if (!io) return;
  const payload = {
    _id: booking._id,
    trackingNumber: booking.trackingNumber,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    statusHistory: booking.statusHistory,
  };
  const rooms = [`user:${booking.customer}`, 'role:admin'];
  if (booking.providerUser) rooms.push(`user:${booking.providerUser}`);
  io.to(rooms).emit('booking:updated', payload);
}
