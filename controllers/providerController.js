import Provider from '../models/Provider.js';
import Booking from '../models/Booking.js';
import Review from '../models/Review.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import cloudinary, { cloudinaryReady } from '../config/cloudinary.js';

// Public list: only approved (verified) providers
export const listProviders = asyncHandler(async (req, res) => {
  const { category, area, minRating, q } = req.query;
  const filter = { status: 'approved' };
  if (category) filter.category = category;
  if (area) filter.areas = { $regex: String(area).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (minRating) filter.ratingAvg = { $gte: +minRating };
  let providers = await Provider.find(filter).populate('user', 'name phone').sort({ ratingAvg: -1 });
  if (q) providers = providers.filter((p) => p.user.name.toLowerCase().includes(String(q).toLowerCase()) || p.skills.some((s) => s.toLowerCase().includes(String(q).toLowerCase())));
  res.json({ providers });
});

export const getProvider = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ _id: req.params.id, status: 'approved' }).populate('user', 'name');
  if (!provider) throw new ApiError(404, 'Provider not found');
  const reviews = await Review.find({ provider: provider._id }).populate('customer', 'name').sort({ createdAt: -1 }).limit(20);
  res.json({ provider, reviews });
});

export const myDashboard = asyncHandler(async (req, res) => {
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  const [active, completed] = await Promise.all([
    Booking.countDocuments({ providerUser: req.user._id, status: { $in: ['accepted', 'on_the_way', 'in_progress'] } }),
    Booking.find({ providerUser: req.user._id, status: 'completed' }).populate('service', 'name').sort({ updatedAt: -1 }).limit(10),
  ]);
  res.json({
    provider,
    stats: { active, completedJobs: provider.completedJobs, earnings: provider.earnings, ratingAvg: provider.ratingAvg, ratingCount: provider.ratingCount },
    recentCompleted: completed,
  });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const { bio, skills, areas, experienceYears } = req.body;
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  if (bio !== undefined) provider.bio = bio;
  if (Array.isArray(skills)) provider.skills = skills;
  if (Array.isArray(areas)) provider.areas = areas;
  if (experienceYears !== undefined) provider.experienceYears = experienceYears;
  await provider.save();
  res.json({ provider });
});

// Verification documents: Multer (memory) -> Cloudinary
export const uploadDocuments = asyncHandler(async (req, res) => {
  if (!cloudinaryReady()) throw new ApiError(503, 'File storage is not configured on the server');
  if (!req.files?.length) throw new ApiError(400, 'Please attach at least one file');
  const provider = await Provider.findOne({ user: req.user._id });
  if (!provider) throw new ApiError(404, 'Provider profile not found');
  if (provider.status === 'approved') throw new ApiError(400, 'Already verified');

  const types = [].concat(req.body.types || []);
  for (const [i, file] of req.files.entries()) {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: `sahulat/providers/${provider._id}`, resource_type: 'auto' }, (err, r) => (err ? reject(err) : resolve(r)))
        .end(file.buffer);
    });
    provider.documents.push({ type: types[i] || 'document', url: result.secure_url, publicId: result.public_id });
  }
  provider.status = 'pending'; // re-submitting sends it back to review
  provider.rejectionReason = undefined;
  await provider.save();
  res.status(201).json({ provider });
});
