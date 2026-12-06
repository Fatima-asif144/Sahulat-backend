import Service from '../models/Service.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';

export const listServices = asyncHandler(async (req, res) => {
  const { q, category, minPrice, maxPrice, sort } = req.query;
  const filter = { isActive: true };
  if (category) filter.category = category;
  if (q) filter.name = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  if (minPrice || maxPrice) filter.basePrice = { ...(minPrice && { $gte: +minPrice }), ...(maxPrice && { $lte: +maxPrice }) };
  const order = sort === 'price_desc' ? { basePrice: -1 } : sort === 'price_asc' ? { basePrice: 1 } : { name: 1 };
  res.json({ services: await Service.find(filter).sort(order) });
});

export const getService = asyncHandler(async (req, res) => {
  const service = await Service.findById(req.params.id);
  if (!service) throw new ApiError(404, 'Service not found');
  res.json({ service });
});

export const createService = asyncHandler(async (req, res) => {
  const { name, nameUr, category, description, basePrice, durationMins, icon } = req.body;
  res.status(201).json({ service: await Service.create({ name, nameUr, category, description, basePrice, durationMins, icon }) });
});

export const updateService = asyncHandler(async (req, res) => {
  const allowed = ['name', 'nameUr', 'category', 'description', 'basePrice', 'durationMins', 'icon', 'isActive'];
  const update = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  const service = await Service.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
  if (!service) throw new ApiError(404, 'Service not found');
  res.json({ service });
});

export const deleteService = asyncHandler(async (req, res) => {
  // soft delete keeps old bookings readable
  const service = await Service.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
  if (!service) throw new ApiError(404, 'Service not found');
  res.json({ message: 'Service deactivated' });
});
