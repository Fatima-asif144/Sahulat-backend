import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import WalletTransaction from '../models/WalletTransaction.js';
import ApiError from '../utils/ApiError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { payBooking, topUp } from '../services/paymentService.js';

export const DEMO_NOTICE = 'Demo Payment Only — No Real Money Is Charged.';

export const getWallet = asyncHandler(async (req, res) => {
  const transactions = await WalletTransaction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100);
  res.json({ balance: req.user.walletBalance, currency: 'PKR', notice: DEMO_NOTICE, transactions });
});

export const walletTopUp = asyncHandler(async (req, res) => {
  const { tx, replayed } = await topUp(req.user, Number(req.body.amount), req.get('Idempotency-Key'));
  res.status(replayed ? 200 : 201).json({ transaction: tx, replayed, notice: DEMO_NOTICE });
});

export const pay = asyncHandler(async (req, res) => {
  const { payment, replayed } = await payBooking(req.user, req.body.bookingId, req.get('Idempotency-Key'));
  res.status(replayed ? 200 : 201).json({ payment, replayed, notice: DEMO_NOTICE });
});

export const myPayments = asyncHandler(async (req, res) => {
  const payments = await Payment.find({ customer: req.user._id }).populate('booking', 'trackingNumber scheduledDate').sort({ createdAt: -1 });
  res.json({ payments });
});

// Shared loader: only the paying customer or an admin may read a receipt
async function loadReceipt(req) {
  const payment = await Payment.findOne({ booking: req.params.bookingId });
  if (!payment) throw new ApiError(404, 'No payment found for this booking');
  if (req.user.role !== 'admin' && String(payment.customer) !== String(req.user._id)) throw new ApiError(403, 'You cannot access this receipt');
  const booking = await Booking.findById(payment.booking).populate('service', 'name').populate('customer', 'name').populate('providerUser', 'name');
  return { payment, booking };
}

const trackUrl = (b) => `${(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim()}/track/${b.trackingNumber}`;

export const getReceipt = asyncHandler(async (req, res) => {
  const { payment, booking } = await loadReceipt(req);
  const qr = await QRCode.toDataURL(trackUrl(booking), { margin: 1, width: 200 });
  res.json({ payment, booking, qr, notice: DEMO_NOTICE });
});

export const getReceiptPdf = asyncHandler(async (req, res) => {
  const { payment, booking } = await loadReceipt(req);
  const qr = await QRCode.toBuffer(trackUrl(booking), { margin: 1, width: 160 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${booking.trackingNumber}-receipt.pdf"`);
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(res);
  doc.fontSize(22).fillColor('#1e3a8a').text('SAHULAT', { continued: true }).fontSize(12).fillColor('#666').text('   Payment Receipt');
  doc.moveDown().fontSize(11).fillColor('#000');
  [
    ['Tracking No', booking.trackingNumber], ['Transaction ID', payment.transactionId],
    ['Customer', booking.customer.name], ['Service', booking.service.name],
    ['Provider', booking.providerUser?.name || 'To be assigned'],
    ['Scheduled', `${booking.scheduledDate} ${booking.timeSlot}`], ['Area', booking.address.area],
    ['Amount', `PKR ${payment.amount}`], ['Status', payment.status], ['Paid on', payment.createdAt.toISOString()],
  ].forEach(([k, v]) => doc.text(`${k}: ${v}`));
  doc.image(qr, 50, doc.y + 15, { width: 110 });
  doc.moveDown(9).fillColor('#e11d48').text(DEMO_NOTICE);
  doc.end();
});
