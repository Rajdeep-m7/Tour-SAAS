import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { env } from '@/config/env';

/**
 * Per-IP brake on top of the per-number limits in the database (cooldown, attempt cap).
 * In memory, so it is per process; move to a shared store before running several instances.
 */
export const ipRateLimit = (max: number, windowMs = 15 * 60 * 1000) =>
  rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    message: {
      success: false,
      error: { code: 'TOO_MANY_REQUESTS', message: 'Too many tries. Try again later.' },
    },
  });
