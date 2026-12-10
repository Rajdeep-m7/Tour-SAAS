import { describe, expect, it } from 'vitest';
import { defaultSchedule, derive, istToday } from './booking.logic';

describe('istToday', () => {
  it('rolls over at 18:30 UTC, when it is midnight in India', () => {
    expect(istToday(new Date('2027-03-10T18:29:00Z'))).toBe('2027-03-10');
    expect(istToday(new Date('2027-03-10T18:30:00Z'))).toBe('2027-03-11');
  });
});

describe('defaultSchedule', () => {
  it('asks 30% now and the rest a week before travel', () => {
    expect(defaultSchedule(100000, '2027-03-20', '2027-03-01')).toEqual([
      { label: 'Advance (30%)', due_date: '2027-03-01', amount_paise: 30000 },
      { label: 'Balance', due_date: '2027-03-13', amount_paise: 70000 },
    ]);
  });
  it('never puts the balance in the past, and always adds up to the total', () => {
    const s = defaultSchedule(100001, '2027-03-03', '2027-03-01');
    expect(s[1]!.due_date).toBe('2027-03-01');
    expect(s.reduce((n, x) => n + x.amount_paise, 0)).toBe(100001);
  });
  it('is one payment with no due date when there is no travel date', () => {
    expect(defaultSchedule(5000, null, '2027-03-01')).toEqual([{ label: 'Full payment', due_date: null, amount_paise: 5000 }]);
  });
});

describe('derive', () => {
  const schedule = [
    { label: 'Advance', due_date: '2027-03-01', amount_paise: 30000 },
    { label: 'Balance', due_date: '2027-03-13', amount_paise: 70000 },
  ];
  const b = (paid: number, status: 'confirmed' | 'cancelled' = 'confirmed') => ({ total_paise: 100000, paid_paise: paid, schedule, status });

  it('is unpaid with the advance overdue after its date', () => {
    const d = derive(b(0), '2027-03-05');
    expect(d).toMatchObject({ payment_status: 'unpaid', balance_paise: 100000, overdue: true, next_due_date: '2027-03-01', next_due_paise: 30000 });
  });
  it('fills instalments in order and moves the next due date on', () => {
    const d = derive(b(40000), '2027-03-05');
    expect(d.instalments).toEqual([{ paid_paise: 30000, overdue: false }, { paid_paise: 10000, overdue: false }]);
    expect(d).toMatchObject({ payment_status: 'part_paid', overdue: false, next_due_date: '2027-03-13', next_due_paise: 60000 });
  });
  it('is paid in full with nothing due', () => {
    expect(derive(b(100000), '2027-04-01')).toMatchObject({ payment_status: 'paid', balance_paise: 0, overdue: false, next_due_date: null, next_due_paise: 0 });
  });
  it('a cancelled booking is never overdue or due', () => {
    expect(derive(b(0, 'cancelled'), '2027-04-01')).toMatchObject({ overdue: false, next_due_date: null });
  });
});
