import { z } from 'zod';
import type { Site } from '../site-config/index.ts';
import { receiptSchema, reservationSchema, slot, type BookingInput } from './contract.ts';

export class ApiError extends Error {
  constructor(readonly status: number) { super('Booking API ' + status); }
}

export function bookingClient(site: Site, fixture: boolean) {
  const origin = fixture ? '' : site.apiBase?.replace(/\/$/, '');
  if (origin === undefined || (site.demo && !fixture)) return null;
  const base = origin + '/api/public/v1/sites/' + site.id;
  async function request<T>(endpoint: string, schema: z.ZodType<T>, options?: RequestInit) {
    const response = await fetch(base + endpoint, { cache: 'no-store', credentials: 'omit', redirect: 'error', ...options,
      headers: { ...(options?.body ? { 'Content-Type': 'application/json' } : {}), ...options?.headers } });
    if (!response.ok) throw new ApiError(response.status);
    return schema.parse(await response.json());
  }
  const auth = (token: string) => ({ Authorization: 'Bearer ' + token });
  const checked = <T extends { simulated: boolean }>(value: T) => {
    if (value.simulated !== fixture) throw new Error('Unexpected booking environment');
    return value;
  };
  return {
    availability(serviceId: string, professionalId: string, month: string, signal?: AbortSignal) {
      return request('/availability?' + new URLSearchParams({serviceId,professionalId,month}), z.array(slot), {signal});
    },
    async book(input: BookingInput) {
      const receipt = await request('/bookings', receiptSchema, {method:'POST',body:JSON.stringify(input)});
      checked(receipt.reservation);
      return receipt;
    },
    async manage(reference: string, token: string, action?: 'cancel' | 'reschedule', startsAt?: string) {
      if (!/^[A-F0-9]{16}$/.test(reference)) throw new ApiError(404);
      return checked(await request('/bookings/' + reference + (action ? '/' + action : ''), reservationSchema,
        {method:action ? 'POST' : 'GET',headers:auth(token),body:startsAt ? JSON.stringify({startsAt}) : undefined}));
    },
  };
}
export type Client = NonNullable<ReturnType<typeof bookingClient>>;
