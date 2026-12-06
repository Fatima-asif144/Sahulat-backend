import User from '../models/User.js';
import Provider from '../models/Provider.js';
import WalletTransaction from '../models/WalletTransaction.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { signToken } from '../utils/token.js';
import { newTxnId } from '../services/paymentService.js';

export const signup = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role = 'customer', inviteCode, category, skills, areas, bio, experienceYears } = req.body;

  if (!['customer', 'provider', 'admin'].includes(role)) throw new ApiError(400, 'Invalid role');
  if (role === 'admin' && (!inviteCode || inviteCode !== process.env.ADMIN_INVITE_CODE)) {
    throw new ApiError(403, 'Invalid admin invite code');
  }
  if (role === 'provider' && !['home', 'health'].includes(category)) throw new ApiError(400, 'Provider category must be home or health');
  if (await User.findOne({ email: String(email).toLowerCase() })) throw new ApiError(409, 'Email already registered');

  const user = await User.create({ name, email, phone, password, role, walletBalance: role === 'customer' ? 5000 : 0 });

  if (role === 'customer') {
    await WalletTransaction.create({
      transactionId: newTxnId('TOP'), user: user._id, type: 'topup', direction: 'credit',
      amount: 5000, balanceAfter: 5000, description: 'Welcome demo balance',
    });
  }
  if (role === 'provider') {
    await Provider.create({ user: user._id, category, skills, areas, bio, experienceYears });
  }
  res.status(201).json({ token: signToken(user), user });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, 'Invalid email or password');
  if (!user.isActive) throw new ApiError(403, 'Your account has been disabled');
  res.json({ token: signToken(user), user });
});

export const me = asyncHandler(async (req, res) => {
  const provider = req.user.role === 'provider' ? await Provider.findOne({ user: req.user._id }) : null;
  res.json({ user: req.user, provider });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, addresses, language } = req.body;
  if (name !== undefined) req.user.name = name;
  if (phone !== undefined) req.user.phone = phone;
  if (Array.isArray(addresses)) req.user.addresses = addresses.slice(0, 5);
  if (language) req.user.language = language;
  await req.user.save();
  res.json({ user: req.user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(req.body.currentPassword))) throw new ApiError(400, 'Current password is incorrect');
  user.password = req.body.newPassword;
  await user.save();
  res.json({ message: 'Password updated' });
});
