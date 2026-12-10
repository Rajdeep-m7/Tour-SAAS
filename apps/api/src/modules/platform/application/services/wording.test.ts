import { describe, expect, it } from 'vitest';
import { endOfDayIst, planChangeSummary, showDay } from './wording';

describe('endOfDayIst', () => {
  it('is the last moment of that day in India', () => {
    expect(endOfDayIst('2027-03-31')!.toISOString()).toBe('2027-03-31T18:29:59.999Z');
  });
  it('accepts a leap day only in a leap year', () => {
    expect(endOfDayIst('2028-02-29')).not.toBeNull();
    expect(endOfDayIst('2027-02-29')).toBeNull();
  });
  it('refuses days that do not exist and text that is not a date', () => {
    for (const bad of ['2030-02-31', '2030-04-31', '2030-13-01', '2030-00-10', '2030-01-00', '31/03/2030', '', 'tomorrow']) {
      expect(endOfDayIst(bad), bad).toBeNull();
    }
  });
});

describe('planChangeSummary', () => {
  const ends = endOfDayIst('2027-03-31')!;
  it('says what the agency moved from and to', () => {
    expect(planChangeSummary({ plan: 'free', endsAt: null }, { plan: 'individual', endsAt: ends })).toBe('Free to Individual until 31 Mar 2027');
    expect(planChangeSummary({ plan: 'individual', endsAt: ends }, { plan: 'free', endsAt: null })).toBe('Individual until 31 Mar 2027 to Free');
  });
  it('says when only the end date moved', () => {
    const later = endOfDayIst('2027-06-30')!;
    expect(planChangeSummary({ plan: 'individual', endsAt: ends }, { plan: 'individual', endsAt: later })).toBe(
      'Individual: end date changed from 31 Mar 2027 to 30 Jun 2027',
    );
  });
  it('says so when nothing changed on Free', () => {
    expect(planChangeSummary({ plan: 'free', endsAt: null }, { plan: 'free', endsAt: null })).toBe('Free: no change');
  });
});

describe('showDay', () => {
  it('uses the day in India, not in UTC', () => {
    // 20:00 UTC on 30 March is already 31 March at 01:30 in India.
    expect(showDay(new Date('2027-03-30T20:00:00Z'))).toBe('31 Mar 2027');
  });
});
