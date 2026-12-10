import { Check, ChevronDown } from 'lucide-react';
import {
  FAQ_ITEMS,
  FEATURE_ROWS,
  PARTNER_LOGOS,
  PRICING_PLANS,
  PROCESS_STEPS,
  TESTIMONIALS,
} from './landingData.js';
import { FeatureIllustration, PartnerLogoMark } from './LandingIllustrations.js';

export function LogoCloudSection() {
  return (
    <section aria-labelledby="partners-caption" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <p id="partners-caption" className="text-center text-[14px] font-medium text-[#494949]">
          Modeled on multi-agency regional disaster logistics and emergency command workflows
        </p>
        <ul className="mt-8 grid grid-cols-2 items-center gap-6 sm:grid-cols-3 lg:grid-cols-6">
          {PARTNER_LOGOS.map((partner) => (
            <li
              key={partner.id}
              className="flex items-center justify-center gap-2.5 rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] px-3 py-3.5"
            >
              <PartnerLogoMark id={partner.id} />
              <span className="whitespace-nowrap text-[13px] font-medium text-[#201f20]">
                {partner.name}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function FeaturesSection() {
  return (
    <section id="capabilities" aria-labelledby="features-heading" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-2xl">
          <h2
            id="features-heading"
            className="text-[32px] font-medium leading-[1.15] tracking-[-0.015em] text-[#201f20] lg:text-[40px]"
          >
            Built to keep relief flowing when infrastructure breaks.
          </h2>
          <p className="mt-4 text-[16px] text-[#494949]">
            Every hazard update, depot allocation, and route detour happens continuously inside one unified theater.
          </p>
        </div>

        <div className="mt-14 space-y-16 lg:space-y-24">
          {FEATURE_ROWS.map((row, idx) => {
            const imageFirst = idx % 2 === 1;
            return (
              <div
                key={row.id}
                className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14"
              >
                <div className={`lg:col-span-5 ${imageFirst ? 'lg:order-2' : ''}`}>
                  <p className="text-[13px] font-medium uppercase tracking-wider text-[#2e5bff]">
                    {row.eyebrow}
                  </p>
                  <h3 className="mt-3 text-[24px] font-medium leading-[1.2] tracking-[-0.01em] text-[#201f20] lg:text-[28px]">
                    {row.title}
                  </h3>
                  <p className="mt-4 text-[16px] text-[#494949]">{row.description}</p>
                  <ul className="mt-6 space-y-2.5">
                    {row.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5 text-[15px] text-[#201f20]">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-[#2e5bff]" aria-hidden="true" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={`lg:col-span-7 ${imageFirst ? 'lg:order-1' : ''}`}>
                  <FeatureIllustration kind={row.visualKey} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ProcessSection() {
  return (
    <section id="process" aria-labelledby="process-heading" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-xl">
          <h2
            id="process-heading"
            className="text-[32px] font-medium leading-[1.15] tracking-[-0.015em] text-[#201f20] lg:text-[40px]"
          >
            How the swarm coordinates each tick.
          </h2>
          <p className="mt-3 text-[16px] text-[#494949]">
            Three deterministic stages connect telemetry directly to fleet movement.
          </p>
        </div>

        <div className="relative mt-12">
          <div
            aria-hidden="true"
            className="absolute left-8 right-8 top-10 hidden h-px bg-[#e0e0df] lg:block"
          />
          <ol className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {PROCESS_STEPS.map((step) => (
              <li
                key={step.number}
                className="relative rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] p-6"
              >
                <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full border border-[#e0e0df] bg-[#ffffff] px-2.5 text-[13px] font-semibold tabular-nums text-[#2e5bff]">
                  {step.number}
                </span>
                <h3 className="mt-5 text-[20px] font-medium text-[#201f20]">{step.title}</h3>
                <p className="mt-2.5 text-[15px] text-[#494949]">{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function TestimonialsSection() {
  const lead = TESTIMONIALS[0];
  const supporting = TESTIMONIALS.slice(1);

  return (
    <section aria-labelledby="testimonials-heading" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <h2
          id="testimonials-heading"
          className="text-[32px] font-medium leading-[1.15] tracking-[-0.015em] text-[#201f20] lg:text-[40px]"
        >
          Built from real-world crisis drill friction.
        </h2>

        <figure className="mt-10 rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] p-8 lg:p-10">
          <blockquote className="text-[20px] font-medium leading-[1.45] text-[#201f20] lg:text-[24px]">
            “{lead.quote}”
          </blockquote>
          <figcaption className="mt-6 flex items-center gap-3.5">
            <AvatarBadge initials={lead.initials} />
            <div>
              <div className="text-[15px] font-medium text-[#201f20]">{lead.name}</div>
              <div className="text-[14px] text-[#494949]">{lead.role}</div>
            </div>
          </figcaption>
        </figure>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {supporting.map((item) => (
            <figure
              key={item.id}
              className="flex flex-col justify-between rounded-[8px] border border-[#e0e0df] bg-[#ffffff] p-6"
            >
              <blockquote className="text-[16px] leading-[1.6] text-[#201f20]">
                “{item.quote}”
              </blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <AvatarBadge initials={item.initials} />
                <div>
                  <div className="text-[14px] font-medium text-[#201f20]">{item.name}</div>
                  <div className="text-[13px] text-[#494949]">{item.role}</div>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

export function PricingSection({ onAction }: { onAction: (action: 'demo' | 'auth') => void }) {
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="max-w-xl">
          <h2
            id="pricing-heading"
            className="text-[32px] font-medium leading-[1.15] tracking-[-0.015em] text-[#201f20] lg:text-[40px]"
          >
            Deployment tiers for every scale of response.
          </h2>
          <p className="mt-3 text-[16px] text-[#494949]">
            Run immediately in local browser mode or deploy an authenticated command server.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {PRICING_PLANS.map((plan) => (
            <article
              key={plan.id}
              className={`flex flex-col justify-between rounded-[8px] border p-7 ${
                plan.recommended
                  ? 'border-[#2e5bff] bg-[#f7f6f6]'
                  : 'border-[#e0e0df] bg-[#ffffff]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[20px] font-medium text-[#201f20]">{plan.name}</h3>
                  {plan.recommended && (
                    <span className="whitespace-nowrap rounded-full bg-[#2e5bff] px-3 py-0.5 text-[12px] font-medium text-[#fcfcfd]">
                      Recommended
                    </span>
                  )}
                </div>

                <div className="mt-5 flex items-baseline gap-2">
                  <span className="whitespace-nowrap text-[36px] font-medium tabular-nums tracking-tight text-[#201f20]">
                    {plan.price}
                  </span>
                  <span className="text-[14px] text-[#494949]">{plan.cadence}</span>
                </div>

                <p className="mt-3 text-[15px] text-[#494949]">{plan.summary}</p>

                <ul className="mt-6 space-y-3 border-t border-[#e0e0df] pt-6">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-[14px] text-[#201f20]">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2e5bff]" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onAction(plan.action)}
                className={`mt-8 inline-flex min-h-11 w-full items-center justify-center rounded-full px-5 py-2.5 text-[15px] font-medium transition ${
                  plan.recommended
                    ? 'bg-[#2e5bff] text-[#fcfcfd] hover:opacity-90'
                    : 'border border-[#e0e0df] bg-[#ffffff] text-[#201f20] hover:bg-[#f7f6f6]'
                }`}
              >
                {plan.ctaLabel}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FaqSection({
  openFaqIds,
  onToggleFaq,
}: {
  openFaqIds: Set<string>;
  onToggleFaq: (id: string) => void;
}) {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2
              id="faq-heading"
              className="text-[32px] font-medium leading-[1.15] tracking-[-0.015em] text-[#201f20] lg:text-[40px]"
            >
              Frequently asked questions.
            </h2>
            <p className="mt-3 text-[16px] text-[#494949]">
              Operational details on routing logic, cargo safety, and authentication.
            </p>
          </div>

          <div className="space-y-3 lg:col-span-8">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqIds.has(item.id);
              const panelId = `${item.id}-panel`;
              const btnId = `${item.id}-btn`;
              return (
                <div key={item.id} className="rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6]">
                  <h3>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => onToggleFaq(item.id)}
                      className="flex min-h-14 w-full items-center justify-between gap-4 px-5 py-4 text-left text-[16px] font-medium text-[#201f20]"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-[#494949] transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={btnId}
                      className="border-t border-[#e0e0df] px-5 py-4 text-[15px] leading-[1.6] text-[#494949]"
                    >
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function AvatarBadge({ initials }: { initials: string }) {
  return (
    <div
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e0e0df] bg-[#ffffff] text-[13px] font-semibold text-[#2e5bff]"
    >
      {initials}
    </div>
  );
}
