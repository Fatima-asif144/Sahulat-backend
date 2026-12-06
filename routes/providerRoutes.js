import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import upload from '../middleware/upload.js';
import { listProviders, getProvider, myDashboard, updateMyProfile, uploadDocuments } from '../controllers/providerController.js';
import { getMine, updateMine, providerSlots } from '../controllers/availabilityController.js';

const r = Router();
r.get('/', listProviders);
// "me" routes must be declared before "/:id"
r.get('/me/dashboard', protect, authorize('provider'), myDashboard);
r.put('/me', protect, authorize('provider'), updateMyProfile);
r.post('/me/documents', protect, authorize('provider'), upload.array('documents', 4), uploadDocuments);
r.get('/me/availability', protect, authorize('provider'), getMine);
r.put('/me/availability', protect, authorize('provider'), updateMine);
r.get('/:id/slots', providerSlots);
r.get('/:id', getProvider);
export default r;
