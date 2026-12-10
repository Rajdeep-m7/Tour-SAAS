import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(8100),
    WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
    MONGO_URI: z.string().optional(),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    // Signs sessions and hashes login codes. At least 32 characters, never committed.
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    // How login codes are delivered. "console" only prints them, so it is refused in production.
    OTP_SENDER: z.enum(['console']).default('console'),
    // Mobile numbers (comma separated) allowed into the platform admin screens. Empty means nobody.
    PLATFORM_ADMIN_PHONES: z.string().default(''),
    // The password for those numbers. Empty means nobody can sign in. Never commit it.
    PLATFORM_ADMIN_PASSWORD: z.string().default(''),
  })
  .superRefine((v, ctx) => {
    // A short password is fine on a laptop demo, never on a live server.
    if (v.NODE_ENV === 'production' && v.PLATFORM_ADMIN_PHONES.trim() && v.PLATFORM_ADMIN_PASSWORD.length < 12) {
      ctx.addIssue({ code: 'custom', path: ['PLATFORM_ADMIN_PASSWORD'], message: 'must be at least 12 characters in production' });
    }
    if (v.NODE_ENV === 'production' && v.OTP_SENDER === 'console') {
      ctx.addIssue({ code: 'custom', path: ['OTP_SENDER'], message: 'console sender is not allowed in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Validated once at startup. A bad or missing setting stops the server with a clear message. */
export const loadEnv = (source: NodeJS.ProcessEnv = process.env): Env => {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  return parsed.data;
};

export const env = loadEnv();
