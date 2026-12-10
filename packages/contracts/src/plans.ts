import { z } from 'zod';

export const PLAN_KEYS = ['free', 'individual', 'enterprise'] as const;
export const planKeySchema = z.enum(PLAN_KEYS);
export type PlanKey = z.infer<typeof planKeySchema>;

/** A limit of `null` means unlimited (or, for Enterprise, set by hand per agency). */
export interface PlanLimits {
  itinerariesPerMonth: number | null;
  members: number | null;
  sharedMessagesPerMonth: number | null;
}

export interface PlanDefinition {
  key: PlanKey;
  name: string;
  /** In paise. `null` for Enterprise: price agreed per agency. */
  pricePerMonthPaise: number | null;
  limits: PlanLimits;
  features: string[];
}

/**
 * The plan catalogue. Starting limits from docs/product/subscription-and-pricing.md; only the
 * three prices are final. The platform admin can override per agency later.
 */
export const PLANS: Record<PlanKey, PlanDefinition> = {
  free: {
    key: 'free',
    name: 'Free',
    pricePerMonthPaise: 0,
    limits: { itinerariesPerMonth: 5, members: 1, sharedMessagesPerMonth: 20 },
    features: ['Ready itineraries from the starter library', 'Share link for every itinerary', 'Pictures from the library'],
  },
  individual: {
    key: 'individual',
    name: 'Individual',
    pricePerMonthPaise: 50000,
    limits: { itinerariesPerMonth: 100, members: 10, sharedMessagesPerMonth: 500 },
    features: [
      'Everything in Free',
      'Save your own templates',
      'Upload your own pictures',
      'Your logo and colours on share pages',
      'Up to 10 team members',
    ],
  },
  enterprise: {
    key: 'enterprise',
    name: 'Enterprise',
    pricePerMonthPaise: null,
    limits: { itinerariesPerMonth: null, members: null, sharedMessagesPerMonth: null },
    features: ['Everything in Individual', 'Custom limits', 'Own WhatsApp number', 'Priority support'],
  },
};
