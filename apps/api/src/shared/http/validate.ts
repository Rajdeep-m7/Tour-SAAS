import type { ZodError } from 'zod';
import { AppError } from '@/shared/errors/AppError';

type Schema<T> = {
  safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: ZodError };
};

/** Parses one part of a request. A bad value is a 400 naming the first problem. */
export const parse = <T>(schema: Schema<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    throw AppError.badRequest(
      first ? `${first.path.join('.') || 'request'}: ${first.message}` : 'Invalid request',
      'VALIDATION',
    );
  }
  return result.data;
};
