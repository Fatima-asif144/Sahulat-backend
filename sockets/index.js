import { Server } from 'socket.io';
import User from '../models/User.js';
import { verifyToken } from '../utils/token.js';

let io = null;
export const getIO = () => io;

export function initSocket(httpServer) {
  const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim());
  io = new Server(httpServer, {
    cors: { origin: origins, credentials: true },
    // lets a briefly disconnected client resume and receive missed events
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  });

  // JWT authentication for every socket
  io.use(async (socket, next) => {
    try {
      const decoded = verifyToken(socket.handshake.auth?.token);
      const user = await User.findById(decoded.id).select('role isActive');
      if (!user || !user.isActive) return next(new Error('Unauthorized'));
      socket.user = { id: String(user._id), role: user.role };
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.user.id}`);
    socket.join(`role:${socket.user.role}`);
    socket.emit('connected', { userId: socket.user.id, role: socket.user.role });
  });

  return io;
}
