import type { PaymentMethod, PlanKey } from '@toursaas/contracts';

/** Money an agency paid us, and the paid days it bought. Only ever added, never changed. */
export interface PaymentRecord {
  id: string;
  orgId: string;
  /** The agency's name at the time, so the record still reads well after a rename. */
  orgName: string;
  amountPaise: number;
  /** The day the money arrived, YYYY-MM-DD. */
  paidOn: string;
  method: PaymentMethod;
  reference: string | null;
  plan: PlanKey;
  extendDays: number;
  /** The moment the paid days end after this payment. */
  planEndsAt: Date;
  recordedBy: string;
  at: Date;
}

export type NewPayment = Omit<PaymentRecord, 'id' | 'at'>;

export interface PaymentLogPort {
  add(p: NewPayment): Promise<PaymentRecord>;
  /** Newest payment first. */
  list(filter: { orgId?: string }, page: number, limit: number): Promise<{ items: PaymentRecord[]; total: number }>;
  /** Money received in each of these months (YYYY-MM, by the day it arrived). Months with none read 0. */
  sumByMonth(months: string[]): Promise<Record<string, number>>;
  totalPaise(): Promise<number>;
}
