// Long-running server: REST API + Socket.IO. Deploy this on Render / Railway / Fly.
import 'dotenv/config';
import http from 'http';
import app from './app.js';
import connectDB from './config/db.js';
import { initSocket } from './sockets/index.js';

const required = ['MONGO_URI', 'JWT_SECRET', 'ADMIN_INVITE_CODE'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) { console.error(`Missing env vars: ${missing.join(', ')}`); process.exit(1); }

await connectDB();
const server = http.createServer(app);
initSocket(server);
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Sahulat API + Socket.IO on port ${PORT}`));
