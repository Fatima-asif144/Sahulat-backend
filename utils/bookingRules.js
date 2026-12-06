// Single source of truth for booking status rules
export const STATUS = ['requested', 'accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled'];

export const FLOW = {
  requested: ['accepted', 'cancelled'],
  accepted: ['on_the_way', 'cancelled'],
  on_the_way: ['in_progress'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};

// Statuses a provider may set. Customers may only cancel.
export const PROVIDER_ALLOWED = ['accepted', 'on_the_way', 'in_progress', 'completed', 'cancelled'];

// Hourly slots from 08:00 to 20:00
export const SLOTS = Array.from({ length: 13 }, (_, i) => `${String(i + 8).padStart(2, '0')}:00`);

export const todayStr = () => new Date().toISOString().slice(0, 10);
export const slotLockKey = (providerId, date, slot) => `${providerId}_${date}_${slot}`;

// Refund: 100% if cancelled 2+ hours before the slot, otherwise 50%
export function refundRatio(booking) {
  const start = new Date(`${booking.scheduledDate}T${booking.timeSlot}:00+05:00`);
  return start.getTime() - Date.now() >= 2 * 3600 * 1000 ? 1 : 0.5;
}
