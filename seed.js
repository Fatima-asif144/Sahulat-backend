// Run with: npm run seed   (wipes and recreates demo data)
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from './config/db.js';
import User from './models/User.js';
import Provider from './models/Provider.js';
import Service from './models/Service.js';
import Availability from './models/Availability.js';
import Booking from './models/Booking.js';
import Payment from './models/Payment.js';
import WalletTransaction from './models/WalletTransaction.js';
import Notification from './models/Notification.js';
import Review from './models/Review.js';
import Counter from './models/Counter.js';

await connectDB();
// deleteMany on Booking is blocked by design, so use the raw collection for reseeding
await Promise.all([User, Provider, Service, Availability, Payment, WalletTransaction, Notification, Review, Counter].map((m) => m.deleteMany({})));
await mongoose.connection.collection('bookings').deleteMany({});

const services = await Service.insertMany([
  { name: 'AC Repair & Service', nameUr: 'اے سی کی مرمت', category: 'home', basePrice: 2500, icon: 'Snowflake', description: 'Gas check, cleaning and repair of split and window ACs.' },
  { name: 'Plumbing', nameUr: 'پلمبنگ', category: 'home', basePrice: 1200, icon: 'Droplets', description: 'Leak fixing, taps, pipes and bathroom fittings.' },
  { name: 'Electrician', nameUr: 'الیکٹریشن', category: 'home', basePrice: 1000, icon: 'Zap', description: 'Wiring, switches, fans and fault finding.' },
  { name: 'Home Deep Cleaning', nameUr: 'گھر کی صفائی', category: 'home', basePrice: 4500, icon: 'Sparkles', description: 'Full home deep cleaning by trained staff.' },
  { name: 'Carpenter', nameUr: 'کارپینٹر', category: 'home', basePrice: 1500, icon: 'Hammer', description: 'Furniture repair, doors and cabinets.' },
  { name: 'Doctor Home Visit', nameUr: 'ڈاکٹر ہوم وزٹ', category: 'health', basePrice: 3000, icon: 'Stethoscope', description: 'General physician visit at your home.' },
  { name: 'Nurse at Home', nameUr: 'نرس ایٹ ہوم', category: 'health', basePrice: 2000, icon: 'HeartPulse', description: 'Injections, dressing and patient care.' },
  { name: 'Lab Test Sample Collection', nameUr: 'لیب ٹیسٹ سیمپل', category: 'health', basePrice: 800, icon: 'TestTube', description: 'Blood sample collected at home.' },
  { name: 'Physiotherapy', nameUr: 'فزیوتھراپی', category: 'health', basePrice: 2500, icon: 'Activity', description: 'Physiotherapy session at home.' },
]);

await User.create({ name: 'Sahulat Admin', email: 'admin@sahulat.pk', password: 'Admin@123', role: 'admin', phone: '03001234567' });
const customers = [];
for (const [name, email] of [['Ayesha Khan', 'customer@sahulat.pk'], ['Bilal Ahmed', 'bilal@sahulat.pk']]) {
  const u = await User.create({ name, email, password: 'Customer@123', role: 'customer', phone: '03111234567', walletBalance: 10000,
    addresses: [{ label: 'Home', line: 'House 12, Street 4', area: 'Gulshan-e-Iqbal', city: 'Karachi' }] });
  customers.push(u);
}

const providerData = [
  ['Usman Ali', 'provider@sahulat.pk', 'home', ['AC Repair', 'Electrician'], ['Gulshan-e-Iqbal', 'DHA', 'Clifton'], 'approved', 8],
  ['Dr. Sana Malik', 'doctor@sahulat.pk', 'health', ['General Physician'], ['DHA', 'Clifton'], 'approved', 10],
  ['Hamza Plumbing', 'hamza@sahulat.pk', 'home', ['Plumbing', 'Carpenter'], ['North Nazimabad', 'Gulshan-e-Iqbal'], 'approved', 5],
  ['Newbie Provider', 'pending@sahulat.pk', 'home', ['Home Cleaning'], ['Saddar'], 'pending', 1],
];
for (const [name, email, category, skills, areas, status, exp] of providerData) {
  const user = await User.create({ name, email, password: 'Provider@123', role: 'provider', phone: '03211234567' });
  const p = await Provider.create({
    user: user._id, category, skills, areas, status, experienceYears: exp, bio: `${exp} years of experience serving Karachi homes.`,
    verifiedAt: status === 'approved' ? new Date() : undefined,
    documents: [{ type: 'CNIC (seed sample)', url: 'https://example.com/sample-cnic.jpg', publicId: 'seed' }],
  });
  await Availability.create({ provider: p._id, weekly: Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, startTime: '09:00', endTime: '18:00', active: d !== 0 })), daysOff: [] });
}

console.log(`Seeded ${services.length} services, ${customers.length + 1 + providerData.length} users.`);
console.log('Admin    admin@sahulat.pk     / Admin@123');
console.log('Customer customer@sahulat.pk  / Customer@123');
console.log('Provider provider@sahulat.pk  / Provider@123 (verified)   pending@sahulat.pk (awaiting approval)');
await mongoose.disconnect();
