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
  })
  .superRefine((v, ctx) => {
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
