import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { FOOTER_COLUMNS, HERO_METRICS, NAV_LINKS } from './landing/landingData.js';
import { AegisLogoMark, HeroProductFrame } from './landing/LandingIllustrations.js';
import {
  FaqSection,
  FeaturesSection,
  LogoCloudSection,
  PricingSection,
  ProcessSection,
  TestimonialsSection,
} from './landing/LandingSections.js';

interface LandingPageProps {
  isAuthenticated: boolean;
  onLaunchAuth: () => void;
  onLaunchDemo: () => void;
}

export function LandingPage({
  isAuthenticated,
  onLaunchAuth,
  onLaunchDemo,
}: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIds, setOpenFaqIds] = useState<Set<string>>(() => new Set(['faq-1']));

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePlanAction = (action: 'demo' | 'auth') => {
    if (action === 'demo') onLaunchDemo();
    else onLaunchAuth();
  };

  return (
    <div className="landing-surface font-host-grotesk min-h-screen bg-[#ffffff] text-[16px] leading-[1.6] text-[#201f20] antialiased selection:bg-[#2e5bff]/15 selection:text-[#201f20]">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#2e5bff] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[#fcfcfd]"
      >
        Skip to main content
      </a>

      {/* 1. Site Header */}
      <header className="sticky top-0 z-40 border-b border-[#e0e0df] bg-[#ffffff]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-4 px-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-[#201f20]"
          >
            <AegisLogoMark className="h-6 w-6 shrink-0" />
            <span className="whitespace-nowrap">AEGIS-SWARM</span>
          </a>

          <nav aria-label="Primary navigation" className="hidden items-center gap-8 md:flex">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap text-[15px] font-medium text-[#494949] transition-colors hover:text-[#201f20]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={onLaunchAuth}
              className="inline-flex min-h-10 items-center justify-center rounded-full px-4 py-2 text-[14px] font-medium text-[#201f20] transition-colors hover:bg-[#f7f6f6]"
            >
              {isAuthenticated ? 'Operator Active' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={onLaunchAuth}
              className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-[#2e5bff] px-5 py-2 text-[14px] font-medium text-[#fcfcfd] transition-opacity hover:opacity-90"
            >
              Launch Console
            </button>
          </div>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[#e0e0df] bg-[#ffffff] text-[#201f20] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div id="mobile-nav-drawer" className="border-t border-[#e0e0df] bg-[#ffffff] px-6 py-5 md:hidden">
            <nav aria-label="Mobile navigation" className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-[8px] px-2 py-2 text-[15px] font-medium text-[#201f20] hover:bg-[#f7f6f6]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-4 flex flex-col gap-2.5 border-t border-[#e0e0df] pt-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchDemo();
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#e0e0df] bg-[#ffffff] px-5 py-2.5 text-[14px] font-medium text-[#201f20]"
              >
                Explore Live Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchAuth();
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#2e5bff] px-5 py-2.5 text-[14px] font-medium text-[#fcfcfd]"
              >
                Launch Command Center
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="landing-main">
        {/* 2. Hero */}
        <section id="top" className="bg-[#ffffff] pb-12 pt-16 lg:pb-16 lg:pt-24">
          <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h1 className="text-[36px] font-medium leading-[1.08] tracking-[-0.02em] text-[#201f20] lg:text-[48px]">
                Autonomous relief logistics, routed through disaster.
              </h1>
              <p className="mt-5 text-[16px] leading-[1.6] text-[#494949]">
                Five collaborating AI agents continuously triage shelter shortages, evaluate flood
                and storm hazards, and dispatch trucks, amphibious haulers, and VTOL drones along
                safe A* corridors.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onLaunchAuth}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#2e5bff] px-6 py-2.5 text-[15px] font-medium text-[#fcfcfd] transition-opacity hover:opacity-90"
                >
                  Launch Command Center
                </button>
                <button
                  type="button"
                  onClick={onLaunchDemo}
                  className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[#e0e0df] bg-[#ffffff] px-6 py-2.5 text-[15px] font-medium text-[#201f20] transition-colors hover:bg-[#f7f6f6]"
                >
                  Explore Live Demo
                </button>
              </div>

              <p className="mt-4 text-[14px] text-[#606060]">
                Built for regional emergency operations centers and humanitarian logistics teams.
              </p>

              <dl className="mt-10 grid grid-cols-3 gap-5 border-t border-[#e0e0df] pt-6">
                {HERO_METRICS.map((metric) => (
                  <div key={metric.value}>
                    <dt className="text-[13px] leading-[1.4] text-[#494949]">{metric.label}</dt>
                    <dd className="order-first whitespace-nowrap text-[22px] font-medium tabular-nums tracking-tight text-[#201f20] lg:text-[24px]">
                      {metric.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-7">
              <HeroProductFrame />
            </div>
          </div>
        </section>

        <LogoCloudSection />
        <FeaturesSection />
        <ProcessSection />
        <TestimonialsSection />
        <PricingSection onAction={handlePlanAction} />
        <FaqSection openFaqIds={openFaqIds} onToggleFaq={toggleFaq} />

        {/* 9. Closing */}
        <section
          aria-labelledby="closing-heading"
          className="landing-inverse bg-[#141314] pb-16 pt-16 text-[#fcfcfd] lg:pb-24 lg:pt-24"
        >
          <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-8 px-6 lg:flex-row lg:items-center">
            <h2
              id="closing-heading"
              className="max-w-xl text-[32px] font-medium leading-[1.12] tracking-[-0.015em] text-[#fcfcfd] lg:text-[42px]"
            >
              Ready to test autonomous routing under real crisis pressure?
            </h2>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onLaunchAuth}
                className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#2e5bff] px-6 py-2.5 text-[15px] font-medium text-[#fcfcfd] transition-opacity hover:opacity-90"
              >
                Launch Command Center
              </button>
              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[#fcfcfd]/40 bg-transparent px-6 py-2.5 text-[15px] font-medium text-[#fcfcfd] transition-colors hover:bg-[#fcfcfd]/10"
              >
                Explore Live Demo
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 10. Footer */}
      <footer className="border-t border-[#e0e0df] bg-[#ffffff] pb-12 pt-16">
        <div className="mx-auto max-w-[1200px] px-6">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <div className="inline-flex items-center gap-2.5 text-[15px] font-semibold text-[#201f20]">
                <AegisLogoMark className="h-6 w-6" />
                <span>AEGIS-SWARM</span>
              </div>
              <p className="mt-3 max-w-xs text-[14px] text-[#494949]">
                Autonomous emergency response and multi-modal relief logistics platform.
              </p>
              <div className="mt-5 flex items-center gap-3">
                <SocialLink
                  label="AEGIS-SWARM GitHub repository"
                  href="https://github.com/koushik1667/qwe"
                  path="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49 0-.24-.01-1.04-.01-1.88-2.78.62-3.37-1.2-3.37-1.2-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.94c.85 0 1.71.12 2.51.35 1.91-1.32 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.81-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.27 10.27 0 0 0 22 12.26C22 6.58 17.52 2 12 2Z"
                />
                <SocialLink
                  label="AEGIS-SWARM Operations Status"
                  href="#top"
                  path="M4 12h4l3-7 4 14 2-7h3"
                  strokeOnly
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-8">
              {FOOTER_COLUMNS.map((col) => (
                <div key={col.title}>
                  <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[#201f20]">
                    {col.title}
                  </h3>
                  <ul className="mt-4 space-y-2.5">
                    {col.links.map((item) => (
                      <li key={item.label}>
                        {'href' in item ? (
                          <a
                            href={item.href}
                            className="text-[14px] text-[#494949] transition-colors hover:text-[#201f20]"
                          >
                            {item.label}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePlanAction(item.action)}
                            className="text-left text-[14px] text-[#494949] transition-colors hover:text-[#201f20]"
                          >
                            {item.label}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#e0e0df] pt-6 text-[13px] text-[#606060] sm:flex-row sm:items-center">
            <p>© 2026 AEGIS-SWARM. Autonomous Emergency Logistics Swarm.</p>
            <p>Simulated emergency scenarios &amp; representative operational quotes.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SocialLink({
  label,
  href,
  path,
  strokeOnly,
}: {
  label: string;
  href: string;
  path: string;
  strokeOnly?: boolean;
}) {
  const isExternal = href.startsWith('https://');
  return (
    <a
      href={href}
      aria-label={label}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#e0e0df] bg-[#f7f6f6] text-[#201f20] transition-colors hover:border-[#2e5bff]"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        aria-hidden="true"
        fill={strokeOnly ? 'none' : 'currentColor'}
        stroke={strokeOnly ? 'currentColor' : 'none'}
        strokeWidth={strokeOnly ? '2' : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </a>
  );
}
