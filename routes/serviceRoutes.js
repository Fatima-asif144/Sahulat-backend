import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect, authorize } from '../middleware/auth.js';
import { listServices, getService, createService, updateService, deleteService } from '../controllers/serviceController.js';

const r = Router();
r.get('/', listServices);
r.get('/:id', getService);
r.post('/', protect, authorize('admin'),
  [body('name').notEmpty(), body('category').isIn(['home', 'health']), body('basePrice').isFloat({ min: 0 }).withMessage('Valid price required')], validate, createService);
r.put('/:id', protect, authorize('admin'), updateService);
r.delete('/:id', protect, authorize('admin'), deleteService);
export default r;
