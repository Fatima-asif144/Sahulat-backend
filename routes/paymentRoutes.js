import { Router } from 'express';
import { protect, authorize } from '../middleware/auth.js';
import { getWallet, walletTopUp, pay, myPayments, getReceipt, getReceiptPdf } from '../controllers/paymentController.js';

const r = Router();
r.use(protect);
r.get('/wallet', authorize('customer'), getWallet);
r.post('/wallet/topup', authorize('customer'), walletTopUp);
r.post('/pay', authorize('customer'), pay);
r.get('/mine', authorize('customer'), myPayments);
r.get('/receipt/:bookingId', getReceipt);
r.get('/receipt/:bookingId/pdf', getReceiptPdf);
export default r;
