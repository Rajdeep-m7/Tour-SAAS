import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from '@toursaas/contracts';
import { createApp } from '@/app';

const app = createApp({ NODE_ENV: 'test', WEB_ORIGIN: 'http://localhost:3000' });

describe('GET /api/health', () => {
  it('returns ok and matches the shared contract', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(healthResponseSchema.parse(res.body).status).toBe('ok');
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
