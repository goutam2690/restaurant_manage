export const ORDER_STATUS = {
  PAYMENT_PENDING: { label: 'Payment pending', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  PLACED: { label: 'New', className: 'bg-orange-100 text-orange-800 border-orange-200' },
  ACCEPTED: { label: 'Accepted', className: 'bg-sky-100 text-sky-800 border-sky-200' },
  PREPARING: { label: 'Preparing', className: 'bg-violet-100 text-violet-800 border-violet-200' },
  READY: { label: 'Ready to serve', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  SERVED: { label: 'Served', className: 'bg-teal-100 text-teal-800 border-teal-200' },
  COMPLETED: { label: 'Completed', className: 'bg-neutral-200 text-neutral-800 border-neutral-300' },
  CANCELLED: { label: 'Cancelled', className: 'bg-red-100 text-red-700 border-red-200' },
};

export const PAYMENT_STATUS = {
  PENDING: { label: 'Unpaid', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  PAID: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  FAILED: { label: 'Failed', className: 'bg-red-100 text-red-700 border-red-200' },
  REFUNDED: { label: 'Refunded', className: 'bg-neutral-200 text-neutral-700 border-neutral-300' },
  PARTIALLY_REFUNDED: { label: 'Part refunded', className: 'bg-neutral-200 text-neutral-700 border-neutral-300' },
  // Payment record statuses
  CREATED: { label: 'Created', className: 'bg-neutral-100 text-neutral-700 border-neutral-200' },
  SUCCESS: { label: 'Success', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

export const TABLE_STATUS = {
  AVAILABLE: { label: 'Available', className: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  OCCUPIED: { label: 'Occupied', className: 'bg-orange-100 text-orange-800 border-orange-200', dot: 'bg-orange-500' },
  RESERVED: { label: 'Reserved', className: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  NEEDS_CLEANING: { label: 'Needs cleaning', className: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
};

export const SERVICE_STATUS = {
  PENDING: { label: 'Pending', className: 'bg-orange-100 text-orange-800 border-orange-200' },
  ACCEPTED: { label: 'Accepted', className: 'bg-sky-100 text-sky-800 border-sky-200' },
  IN_PROGRESS: { label: 'In progress', className: 'bg-violet-100 text-violet-800 border-violet-200' },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

export const KITCHEN_STATUS = {
  NEW: { label: 'New', className: 'bg-orange-100 text-orange-800 border-orange-200' },
  PREPARING: { label: 'Preparing', className: 'bg-violet-100 text-violet-800 border-violet-200' },
  READY: { label: 'Ready', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

export const SERVICE_TYPES = [
  { type: 'CALL_WAITER', label: 'Call waiter', emoji: '🙋' },
  { type: 'WATER', label: 'Request water', emoji: '💧' },
  { type: 'EXTRA_PLATES', label: 'Extra plates', emoji: '🍽️' },
  { type: 'CUTLERY', label: 'Cutlery', emoji: '🍴' },
  { type: 'BILL', label: 'Request bill', emoji: '🧾' },
  { type: 'ASSISTANCE', label: 'General assistance', emoji: '💬' },
];

export const SERVICE_LABEL = Object.fromEntries(SERVICE_TYPES.map((s) => [s.type, s.label]));

export const TRACK_STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED', 'COMPLETED'];
