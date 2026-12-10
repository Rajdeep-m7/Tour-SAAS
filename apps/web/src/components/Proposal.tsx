import type { CSSProperties, ReactNode } from 'react';
import type { ProposalDto } from '@toursaas/contracts';
import { fmtDate, rupees } from '@/lib/format';

const tint = (brand: string, pct: number) => `color-mix(in srgb, ${brand} ${pct}%, white)`;
const stars = (n: number) => (n > 0 ? '★'.repeat(n) : '');

const Section = ({ title, brand, children }: { title: string; brand: string; children: ReactNode }) => (
  <section className="px-6 py-6 sm:px-10 print:px-2 print:py-4">
    <h2 className="mb-4 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.18em] print:break-after-avoid" style={{ color: brand }}>
      <span className="h-px w-6" style={{ backgroundColor: brand }} />
      {title}
    </h2>
    {children}
  </section>
);
const Lines = ({ text, mark, color }: { text: string; mark: string; color: string }) => (
  <ul className="space-y-1.5 text-sm text-slate-700">
    {text.split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => (
      <li key={i} className="flex gap-2"><span className="font-bold" style={{ color }}>{mark}</span><span>{l}</span></li>
    ))}
  </ul>
);

/** The page a traveller reads. Used by the in-app preview now and by the public share link next. */
export function Proposal({ p, children }: { p: ProposalDto; children?: ReactNode }) {
  const brand = p.agency.brand_color || '#0F62AB';
  const kids = p.children_with_bed + p.children_no_bed;
  const facts: [string, string][] = [
    ['Travel dates', p.start_date ? `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}` : 'To be confirmed'],
    ['Duration', `${p.nights + 1} days, ${p.nights} night${p.nights > 1 ? 's' : ''}`],
    ['Travellers', `${p.adults} adult${p.adults > 1 ? 's' : ''}${kids ? `, ${kids} child${kids > 1 ? 'ren' : ''}` : ''}`],
    ['Rooms', String(p.rooms)],
    ...(p.vehicle ? [['Vehicle', p.vehicle] as [string, string]] : []),
  ];
  const totals = p.options.map((o) => o.total_paise).filter((n) => n > 0);
  const lowest = totals.length > 1 ? Math.min(...totals) : null;
  const hero: CSSProperties = { backgroundImage: `linear-gradient(135deg, ${brand} 0%, color-mix(in srgb, ${brand} 65%, black) 100%)` };

  return (
    <article className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-lg shadow-slate-200/70 ring-1 ring-slate-200 print:max-w-none print:rounded-none print:shadow-none print:ring-0">
      <header className="relative overflow-hidden px-6 pb-8 pt-6 text-white sm:px-10 print:rounded-2xl" style={hero}>
        <span className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute -bottom-24 right-24 h-48 w-48 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          {p.agency.logo_url && <img src={p.agency.logo_url} alt="" className="h-11 w-11 rounded-xl bg-white object-contain p-1" />}
          <p className="text-base font-semibold tracking-wide">{p.agency.name}</p>
          <span className="ml-auto rounded-full bg-white/15 px-3 py-1 text-xs font-medium">{p.code}</span>
        </div>
        <p className="relative mt-8 text-xs font-medium uppercase tracking-[0.2em] text-white/70">Travel proposal · {p.destination_name}</p>
        <h1 className="relative mt-1 text-3xl font-extrabold leading-tight sm:text-4xl">{p.title}</h1>
        <p className="relative mt-2 text-sm text-white/85">Prepared for <span className="font-semibold">{p.customer_name}</span></p>
      </header>

      <dl className="relative z-10 mx-6 -mt-5 grid grid-cols-2 overflow-hidden rounded-xl bg-white shadow-md shadow-slate-300/40 ring-1 ring-slate-200 sm:mx-10 sm:grid-cols-3 lg:grid-cols-5 print:mx-2 print:grid-cols-5 print:shadow-none">
        {facts.map(([k, v]) => (
          <div key={k} className="border-b border-r border-slate-100 px-4 py-3">
            <dt className="text-[0.65rem] font-semibold uppercase tracking-wider text-slate-400">{k}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>

      {p.days.length > 0 && (
        <Section title="Your itinerary" brand={brand}>
          <ol className="relative">
            <span className="absolute bottom-2 left-[1.0625rem] top-2 w-px bg-slate-200" />
            {p.days.map((d) => (
              <li key={d.day} className="relative flex gap-4 pb-6 last:pb-0 print:break-inside-avoid">
                <span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold ring-4 ring-white" style={{ backgroundColor: tint(brand, 14), color: brand }}>{d.day}</span>
                <div className="min-w-0 flex-1 pt-1">
                  <p className="font-semibold text-slate-900">{d.title || `Day ${d.day}`}{d.date && <span className="ml-2 text-xs font-medium text-slate-400">{fmtDate(d.date)}</span>}</p>
                  {d.description && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">{d.description}</p>}
                  {(d.transfers.length > 0 || d.activities.length > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {d.transfers.map((t) => <span key={t} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">🚗 {t}</span>)}
                      {d.activities.map((a) => <span key={a.name} className="rounded-full px-2.5 py-1 text-xs" style={{ backgroundColor: tint(brand, 10), color: brand }}>★ {a.name}</span>)}
                    </div>
                  )}
                  {d.stay_point && <p className="mt-2 text-xs text-slate-500">Overnight in {d.stay_point}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Section>
      )}

      <Section title={p.options.length > 1 ? 'Choose your stay' : 'Your stay and price'} brand={brand}>
        {p.options.length === 0 ? (
          <p className="text-sm text-slate-500">Hotels and price will be added soon.</p>
        ) : (
          <div className={`grid gap-4 ${p.options.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {p.options.map((o) => (
              <div key={o.name} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 print:break-inside-avoid">
                <div className="flex items-center justify-between px-5 py-3" style={{ backgroundColor: tint(brand, 10) }}>
                  <p className="font-bold text-slate-900">{o.name}</p>
                  {lowest !== null && o.total_paise === lowest && <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">Best price</span>}
                </div>
                <ul className="flex-1 space-y-3 px-5 py-4 text-sm">
                  {o.hotels.map((h) => (
                    <li key={`${h.first_night}-${h.hotel_name}`}>
                      <p className="font-semibold text-slate-900">{h.hotel_name} <span className="text-xs text-amber-500">{stars(h.star)}</span></p>
                      <p className="text-xs text-slate-500">{h.nights} night{h.nights > 1 ? 's' : ''} · {h.room_name} · {h.meal_plan}{h.stay_point && ` · ${h.stay_point}`}</p>
                    </li>
                  ))}
                  {o.hotels.length === 0 && <li className="text-slate-500">Land package, hotels not included.</li>}
                </ul>
                <div className="border-t border-slate-100 px-5 py-4">
                  <p className="text-3xl font-extrabold tracking-tight" style={{ color: brand }}>{o.total_paise > 0 ? rupees(o.total_paise) : 'On request'}</p>
                  {o.total_paise > 0 && <p className="mt-0.5 text-xs text-slate-500">for the group{p.gst_percent > 0 ? `, incl. ${p.gst_percent}% tax` : ''} · {rupees(o.per_person_paise)} per person</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {(p.agency.inclusions || p.agency.exclusions) && (
        <Section title="What is included" brand={brand}>
          <div className="grid gap-6 sm:grid-cols-2 print:break-inside-avoid">
            {p.agency.inclusions && <div className="rounded-xl bg-green-50 p-4"><p className="mb-2 text-sm font-bold text-green-800">Included</p><Lines text={p.agency.inclusions} mark="✓" color="#15803d" /></div>}
            {p.agency.exclusions && <div className="rounded-xl bg-red-50 p-4"><p className="mb-2 text-sm font-bold text-red-800">Not included</p><Lines text={p.agency.exclusions} mark="✕" color="#b91c1c" /></div>}
          </div>
        </Section>
      )}
      {p.notes && <Section title="Notes" brand={brand}><p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{p.notes}</p></Section>}
      {(p.agency.terms || p.agency.cancellation_policy) && (
        <Section title="Terms and cancellation" brand={brand}>
          <div className="grid gap-6 sm:grid-cols-2 print:break-inside-avoid">
            {p.agency.terms && <div><p className="mb-2 text-sm font-bold text-slate-800">Terms</p><Lines text={p.agency.terms} mark="•" color={brand} /></div>}
            {p.agency.cancellation_policy && <div><p className="mb-2 text-sm font-bold text-slate-800">Cancellation</p><Lines text={p.agency.cancellation_policy} mark="•" color={brand} /></div>}
          </div>
        </Section>
      )}

      {children}

      <footer className="mt-2 px-6 py-6 text-white sm:px-10 print:break-inside-avoid print:rounded-2xl" style={hero}>
        <p className="text-lg font-bold">{p.agency.name}</p>
        <p className="mt-1 text-sm text-white/85">{[p.agency.phone, p.agency.email, p.agency.website].filter(Boolean).join('  ·  ')}</p>
        {p.agency.address && <p className="text-sm text-white/75">{p.agency.address}</p>}
      </footer>
    </article>
  );
}
