'use client';

import { useQuery } from '@tanstack/react-query';
import { PLANS, PLAN_KEYS, type PlanInfoDto } from '@toursaas/contracts';
import { Badge, Card, ErrorNote, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';

const rupees = (paise: number | null) => (paise === null ? 'Custom' : paise === 0 ? '₹0' : `₹${paise / 100}/month`);
const limitText = (n: number | null) => (n === null ? 'Unlimited / custom' : String(n));

function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const warn = limit !== null && pct >= 80;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium text-slate-700">{label}</span>
        <span className={warn ? 'font-medium text-slate-900' : 'text-slate-500'}>
          {used} of {limit === null ? 'unlimited' : limit}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${warn ? 'bg-slate-800' : 'bg-brand-500'}`} style={{ width: `${limit === null ? 4 : Math.max(pct, used ? 4 : 0)}%` }} />
      </div>
    </div>
  );
}

export default function PlanPage() {
  const q = useQuery({ queryKey: ['plan'], queryFn: () => api<PlanInfoDto>('/settings/plan') });
  if (q.isLoading) return <p className="text-slate-500">Loading…</p>;
  if (q.isError) return <ErrorNote message={q.error.message} />;
  const info = q.data!;
  const { plan } = info;

  return (
    <>
      <PageHeader title="My plan" />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-brand-700">{plan.name}</h2>
            <Badge tone={info.status === 'suspended' ? 'red' : info.expired ? 'amber' : 'green'}>
              {info.status === 'suspended' ? 'Suspended' : info.expired ? 'Paid days ended' : 'Active'}
            </Badge>
          </div>
          <p className="mt-1 text-slate-600">{rupees(plan.price_per_month_paise)}</p>

          {info.ends_at && (
            <p className="mt-3 text-sm text-slate-600">
              {info.expired
                ? `Your paid days ended on ${new Date(info.ends_at).toLocaleDateString('en-IN')}. You are on Free limits now. Your data is safe.`
                : `Paid until ${new Date(info.ends_at).toLocaleDateString('en-IN')} (${info.days_left} day${info.days_left === 1 ? '' : 's'} left).`}
            </p>
          )}

          <div className="mt-5 space-y-4">
            <Meter label="Team members" used={info.usage.members} limit={plan.limits.members} />
          </div>
          <ul className="mt-5 space-y-1.5 text-sm text-slate-700">
            {plan.features.map((t) => (
              <li key={t} className="flex gap-2">
                <span className="text-brand-600">✓</span>
                {t}
              </li>
            ))}
          </ul>
        </Card>

        <Card className="h-fit bg-brand-50">
          <h3 className="font-semibold text-brand-800">Need more?</h3>
          <p className="mt-1 text-sm text-slate-600">
            Plan changes are set by our team for now. Tell us which plan you want and for how long, and we will switch it on.
          </p>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold text-slate-900">All plans</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {PLAN_KEYS.map((k) => {
          const p = PLANS[k];
          const current = p.key === plan.key;
          return (
            <Card key={k} className={current ? 'border-brand-500 ring-2 ring-brand-200' : ''}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">{p.name}</h3>
                {current && <Badge tone="blue">Your plan</Badge>}
              </div>
              <p className="mt-1 text-xl font-bold text-brand-700">{rupees(p.pricePerMonthPaise)}</p>
              <dl className="mt-3 space-y-1 text-sm text-slate-600">
                <div className="flex justify-between"><dt>New itineraries a month</dt><dd>{limitText(p.limits.itinerariesPerMonth)}</dd></div>
                <div className="flex justify-between"><dt>Team members</dt><dd>{limitText(p.limits.members)}</dd></div>
                <div className="flex justify-between"><dt>Messages a month</dt><dd>{limitText(p.limits.sharedMessagesPerMonth)}</dd></div>
              </dl>
            </Card>
          );
        })}
      </div>
    </>
  );
}
