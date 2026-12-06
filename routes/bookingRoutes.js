import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { createBooking, listBookings, openJobs, getBooking, updateStatus } from '../controllers/bookingController.js';
import { STATUS } from '../utils/bookingRules.js';

const r = Router();
r.use(protect);
r.post('/', authorize('customer'),
  [body('serviceId').isMongoId().withMessage('Valid service required'),
   body('scheduledDate').notEmpty().withMessage('Date required'),
   body('timeSlot').notEmpty().withMessage('Time slot required')], validate, createBooking);
r.get('/', listBookings);
r.get('/open', authorize('provider'), openJobs);
r.get('/:id', getBooking);
r.patch('/:id/status', [body('status').isIn(STATUS).withMessage('Invalid status')], validate, updateStatus);
export default r;
