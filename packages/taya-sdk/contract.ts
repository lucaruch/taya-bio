import { z } from 'zod';

export const selection = z.object({ serviceId: z.uuid(), professionalId: z.uuid() }).strict();
export const slot = z.object({ startsAt: z.iso.datetime(), endsAt: z.iso.datetime() }).strict();
export const availabilityQuery = selection.extend({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) });
export const detailsSchema = z.object({
  name: z.string().trim().min(2).max(100), phone: z.string().regex(/^\+[1-9]\d{7,14}$/),
  email: z.email().max(160).or(z.literal('')).optional(), notes: z.string().trim().max(300).optional(),
  consent: z.literal(true),
}).strict();
export const createBooking = selection.extend({
  startsAt: slot.shape.startsAt, details: detailsSchema, language: z.enum(['pt','fr','en']),
  requestId: z.uuid(),
});
export const rescheduleBooking = z.object({ startsAt: slot.shape.startsAt }).strict();
export const reservationSchema = selection.extend({
  ...slot.shape, reference: z.string().regex(/^[A-F0-9]{16}$/), state: z.enum(['confirmed','cancelled']),
  simulated: z.boolean(),
});
export const receiptSchema = z.object({ reservation: reservationSchema, token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export type Slot = z.infer<typeof slot>;
export type Reservation = z.infer<typeof reservationSchema>;
export type Receipt = z.infer<typeof receiptSchema>;
export type BookingInput = z.infer<typeof createBooking>;

export const bookingEvents = ['booking.confirmed','booking.professional-notified','booking.reminder','booking.cancelled','booking.rescheduled'] as const;
