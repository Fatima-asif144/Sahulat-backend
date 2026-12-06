import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import * as notif from '../controllers/notificationController.js';
import * as reviews from '../controllers/reviewController.js';
import * as pub from '../controllers/publicController.js';

export const notificationRoutes = Router();
notificationRoutes.use(protect);
notificationRoutes.get('/', notif.list);
notificationRoutes.patch('/read-all', notif.markAllRead);
notificationRoutes.patch('/:id/read', notif.markRead);

export const reviewRoutes = Router();
reviewRoutes.get('/provider/:providerId', reviews.providerReviews);
reviewRoutes.post('/', protect, authorize('customer'),
  [body('bookingId').isMongoId(), body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1-5')], validate, reviews.createReview);

export const publicRoutes = Router();
publicRoutes.get('/track/:trackingNumber', pub.trackBooking);
publicRoutes.post('/assistant', pub.askAssistant);
