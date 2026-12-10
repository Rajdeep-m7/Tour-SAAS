import { AppError } from '@/shared/errors/AppError';

/**
 * Turns what a person typed into one canonical form (+919876543210), so the same number is
 * always the same user. A bare 10-digit number is taken as Indian.
 */
export const normalizePhone = (input: string): string => {
  const digits = input.replace(/[\s\-().]/g, '');
  let e164: string | null = null;
  if (/^\d{10}$/.test(digits)) e164 = `+91${digits}`;
  else if (/^91\d{10}$/.test(digits)) e164 = `+${digits}`;
  else if (/^0\d{10}$/.test(digits)) e164 = `+91${digits.slice(1)}`;
  else if (/^\+\d{10,15}$/.test(digits)) e164 = digits;
  if (!e164) throw AppError.badRequest('Enter a valid mobile number', 'INVALID_PHONE');
  // Indian mobile numbers start with 6-9 after the country code.
  if (e164.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(e164)) {
    throw AppError.badRequest('Enter a valid mobile number', 'INVALID_PHONE');
  }
  return e164;
};
