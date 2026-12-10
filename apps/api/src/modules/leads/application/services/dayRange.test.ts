import { describe, expect, it } from 'vitest';
import { istDayRange } from './dayRange';

describe('istDayRange', () => {
  it('uses the Indian calendar day, not UTC', () => {
    // 20:00 UTC on 9 Jan is 01:30 IST on 10 Jan.
    const { start, end } = istDayRange(new Date('2027-01-09T20:00:00Z'));
    expect(start.toISOString()).toBe('2027-01-09T18:30:00.000Z'); // 00:00 IST, 10 Jan
    expect(end.toISOString()).toBe('2027-01-10T18:30:00.000Z');
  });

  it('the last minute of the IST day still belongs to that day', () => {
    const { start } = istDayRange(new Date('2027-01-10T18:29:59Z')); // 23:59:59 IST, 10 Jan
    expect(start.toISOString()).toBe('2027-01-09T18:30:00.000Z');
  });

  it('the first instant of the next IST day starts a new range', () => {
    const { start } = istDayRange(new Date('2027-01-10T18:30:00Z')); // 00:00 IST, 11 Jan
    expect(start.toISOString()).toBe('2027-01-10T18:30:00.000Z');
  });
});
