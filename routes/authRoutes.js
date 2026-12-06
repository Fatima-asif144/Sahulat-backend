import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { signup, login, me, updateProfile, changePassword } from '../controllers/authController.js';

const r = Router();
r.post('/signup',
  [body('name').trim().isLength({ min: 2 }).withMessage('Name is required'),
   body('email').isEmail().withMessage('Valid email required'),
   body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
   body('phone').optional({ checkFalsy: true }).matches(/^(\+92|0)?3\d{9}$/).withMessage('Invalid Pakistani mobile number')],
  validate, signup);
r.post('/login', [body('email').isEmail().withMessage('Valid email required'), body('password').notEmpty().withMessage('Password required')], validate, login);
r.get('/me', protect, me);
r.put('/profile', protect, updateProfile);
r.put('/password', protect, [body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')], validate, changePassword);
export default r;
