import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import * as admin from '../controllers/adminController.js';

const r = Router();
r.use(protect, authorize('admin')); // every admin route is protected on the server
r.get('/stats', admin.stats);
r.get('/providers', admin.listProviders);
r.patch('/providers/:id/review', admin.reviewProvider);
r.get('/users', admin.listUsers);
r.patch('/users/:id/toggle', admin.toggleUser);
r.get('/payments', admin.listPayments);
r.get('/export/bookings.csv', admin.exportBookingsCsv);
r.get('/export/report.pdf', admin.exportReportPdf);
export default r;
