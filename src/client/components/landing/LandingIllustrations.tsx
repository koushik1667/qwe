export function AegisLogoMark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M14 2.5L24 6.5V13.8C24 19.8 19.7 24.7 14 26C8.3 24.7 4 19.8 4 13.8V6.5L14 2.5Z"
        stroke="#2e5bff"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M10.5 11.5L17.5 11.5L14 18.2Z" stroke="#2e5bff" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="10.5" cy="11.5" r="2" fill="#2e5bff" />
      <circle cx="17.5" cy="11.5" r="2" fill="#2e5bff" />
      <circle cx="14" cy="18.2" r="2" fill="#2e5bff" />
    </svg>
  );
}

export function HeroProductFrame() {
  const agents = [
    { name: 'WeatherSentinel', state: 'ALERTING' },
    { name: 'DemandTriage', state: 'EXECUTING' },
    { name: 'SupplyOptimizer', state: 'EXECUTING' },
    { name: 'RouteDispatcher', state: 'ROUTING' },
    { name: 'SwarmOrchestrator', state: 'ACTIVE' },
  ];

  return (
    <div
      role="img"
      aria-label="Browser preview of the AEGIS-SWARM tactical disaster map and five-agent logistics sidebar"
      className="overflow-hidden rounded-[8px] border border-[#e0e0df] bg-[#ffffff]"
    >
      {/* Browser Window Chrome */}
      <div className="flex items-center justify-between border-b border-[#e0e0df] bg-[#f7f6f6] px-4 py-2.5">
        <div aria-hidden="true" className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e0e0df]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#e0e0df]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#e0e0df]" />
        </div>
        <div className="rounded-full border border-[#e0e0df] bg-[#ffffff] px-4 py-0.5 text-[12px] font-medium text-[#494949]">
          aegis-swarm.app/console
        </div>
        <span className="text-[11px] font-medium text-[#494949]">LIVE</span>
      </div>

      {/* Product Split Screen */}
      <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_1fr]">
        {/* Tactical Vector Theater */}
        <div className="border-b border-[#e0e0df] bg-[#ffffff] p-4 sm:border-b-0 sm:border-r">
          <svg viewBox="0 0 420 290" className="h-auto w-full" aria-hidden="true">
            <defs>
              <pattern id="heroGrid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#f0efef" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="420" height="290" rx="6" fill="url(#heroGrid)" />

            {/* River band */}
            <path
              d="M 18 148 C 95 140 155 182 225 162 C 295 142 340 175 405 198"
              fill="none"
              stroke="#e5ecff"
              strokeWidth="22"
              strokeLinecap="round"
            />
            <path
              d="M 18 148 C 95 140 155 182 225 162 C 295 142 340 175 405 198"
              fill="none"
              stroke="#2e5bff"
              strokeOpacity="0.28"
              strokeWidth="3"
              strokeLinecap="round"
            />

            {/* Flood hazard zone */}
            <circle
              cx="214"
              cy="152"
              r="54"
              fill="#f7f6f6"
              fillOpacity="0.72"
              stroke="#606060"
              strokeDasharray="4 3"
              strokeWidth="1.2"
            />
            <text x="214" y="108" textAnchor="middle" fill="#494949" fontSize="9" fontWeight="600">
              FLOOD CELL · 84%
            </text>

            {/* Secondary road network */}
            <path
              d="M 62 66 L 148 66 L 245 78 L 352 68 M 62 66 L 74 220 L 178 232 L 340 226 M 148 66 L 136 226 M 245 78 L 340 226"
              fill="none"
              stroke="#e0e0df"
              strokeWidth="2"
            />

            {/* Blocked bridge marker */}
            <line x1="214" y1="126" x2="214" y2="180" stroke="#494949" strokeDasharray="3 3" strokeWidth="1.6" />
            <circle cx="214" cy="153" r="8" fill="#141314" />
            <path d="M 210 149 L 218 157 M 218 149 L 210 157" stroke="#fcfcfd" strokeWidth="1.5" />

            {/* Active A* Detour Route */}
            <path
              d="M 62 66 L 148 66 L 136 226 L 178 232 L 340 226"
              fill="none"
              stroke="#2e5bff"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Air Corridor */}
            <path
              d="M 352 68 L 225 182"
              fill="none"
              stroke="#2e5bff"
              strokeDasharray="5 4"
              strokeWidth="1.8"
            />

            {/* Supplier Hubs */}
            <g transform="translate(62,66)">
              <rect x="-12" y="-12" width="24" height="24" rx="6" fill="#2e5bff" />
              <text textAnchor="middle" y="3.5" fill="#fcfcfd" fontSize="10" fontWeight="700">
                S1
              </text>
            </g>
            <g transform="translate(352,68)">
              <rect x="-12" y="-12" width="24" height="24" rx="6" fill="#2e5bff" />
              <text textAnchor="middle" y="3.5" fill="#fcfcfd" fontSize="10" fontWeight="700">
                S2
              </text>
            </g>

            {/* Demand Zones */}
            <g transform="translate(340,226)">
              <rect x="-13" y="-13" width="26" height="26" rx="6" fill="#141314" />
              <text textAnchor="middle" y="3.5" fill="#fcfcfd" fontSize="10" fontWeight="700">
                H1
              </text>
            </g>
            <g transform="translate(225,182)">
              <rect x="-11" y="-11" width="22" height="22" rx="6" fill="#ffffff" stroke="#201f20" strokeWidth="1.8" />
              <text textAnchor="middle" y="3.5" fill="#201f20" fontSize="9" fontWeight="700">
                C2
              </text>
            </g>

            {/* In-Transit Vehicle Pill */}
            <g transform="translate(136,154)">
              <rect x="-32" y="-11" width="64" height="22" rx="11" fill="#ffffff" stroke="#2e5bff" strokeWidth="1.6" />
              <text textAnchor="middle" y="3.5" fill="#201f20" fontSize="9" fontWeight="600">
                Atlas-1
              </text>
            </g>
            <g transform="translate(292,122)">
              <rect x="-34" y="-11" width="68" height="22" rx="11" fill="#ffffff" stroke="#2e5bff" strokeWidth="1.6" />
              <text textAnchor="middle" y="3.5" fill="#201f20" fontSize="9" fontWeight="600">
                SkyLift-A
              </text>
            </g>
          </svg>
        </div>

        {/* 5-Agent Sidebar */}
        <div className="flex flex-col justify-between bg-[#ffffff] p-4">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#494949]">
                Swarm Agents
              </span>
              <span className="rounded-full bg-[#f7f6f6] px-2 py-0.5 text-[11px] font-medium text-[#201f20]">
                5/5 Online
              </span>
            </div>
            <ul className="space-y-2">
              {agents.map((ag) => (
                <li
                  key={ag.name}
                  className="flex items-center justify-between rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] px-2.5 py-2"
                >
                  <span className="text-[12px] font-medium text-[#201f20]">{ag.name}</span>
                  <span className="text-[11px] font-medium text-[#2e5bff]">{ag.state}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4 rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] px-3 py-2 text-[11px] text-[#494949]">
            <strong className="font-semibold text-[#201f20]">Reroute #4:</strong> Atlas-1 avoided Centennial Bridge (+4m).
          </div>
        </div>
      </div>
    </div>
  );
}

export function PartnerLogoMark({ id }: { id: string }) {
  const paths: Record<string, React.ReactNode> = {
    cascadia: (
      <>
        <circle cx="10" cy="10" r="7" stroke="#201f20" strokeWidth="1.6" />
        <path d="M6 11L10 7L14 11" stroke="#2e5bff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    stjude: (
      <>
        <rect x="3" y="3" width="14" height="14" rx="3" stroke="#201f20" strokeWidth="1.6" />
        <path d="M10 6.5V13.5M6.5 10H13.5" stroke="#2e5bff" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    harbor: (
      <>
        <path d="M3 12C5.5 10 7.5 10 10 12C12.5 14 14.5 14 17 12" stroke="#2e5bff" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M4 7H16" stroke="#201f20" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
    pacific: (
      <>
        <polygon points="10,2.5 17.5,16 2.5,16" stroke="#201f20" strokeWidth="1.6" strokeLinejoin="round" />
        <circle cx="10" cy="12" r="2" fill="#2e5bff" />
      </>
    ),
    highland: (
      <>
        <path d="M3 14L8 6L12 11L14.5 8L17.5 14H3Z" stroke="#201f20" strokeWidth="1.6" strokeLinejoin="round" />
      </>
    ),
    civic: (
      <>
        <circle cx="6.5" cy="10" r="3" stroke="#201f20" strokeWidth="1.6" />
        <circle cx="13.5" cy="10" r="3" stroke="#2e5bff" strokeWidth="1.6" />
      </>
    ),
  };

  return (
    <svg viewBox="0 0 20 20" fill="none" className="h-5 w-5 shrink-0" aria-hidden="true">
      {paths[id]}
    </svg>
  );
}

export function FeatureIllustration({
  kind,
}: {
  kind: 'hazard-astar' | 'agent-negotiation' | 'multimodal-fleet';
}) {
  if (kind === 'hazard-astar') {
    return (
      <div className="rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] p-5">
        <svg viewBox="0 0 440 250" className="h-auto w-full rounded-[6px] bg-[#ffffff]" role="img" aria-label="Diagram of hazard-aware A* pathfinding routing around a flooded corridor">
          <title>Hazard-Aware A* Detour Path</title>
          <defs>
            <pattern id="featGrid1" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#f0efef" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="440" height="250" fill="url(#featGrid1)" />
          <circle cx="220" cy="125" r="56" fill="#f7f6f6" stroke="#494949" strokeDasharray="5 4" strokeWidth="1.5" />
          <text x="220" y="128" textAnchor="middle" fill="#494949" fontSize="11" fontWeight="600">
            FLOODED SECTOR
          </text>
          <line x1="65" y1="125" x2="375" y2="125" stroke="#e0e0df" strokeWidth="2.5" strokeDasharray="4 4" />
          <path
            d="M 65 125 L 140 56 L 298 56 L 375 125"
            fill="none"
            stroke="#2e5bff"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[
            [65, 125, 'DEPOT'],
            [140, 56, 'J-NC'],
            [298, 56, 'J-NE'],
            [375, 125, 'HOSPITAL'],
          ].map(([cx, cy, label]) => (
            <g key={String(label)} transform={`translate(${cx}, ${cy})`}>
              <circle r="7" fill="#ffffff" stroke="#2e5bff" strokeWidth="2.5" />
              <text y="22" textAnchor="middle" fill="#201f20" fontSize="10" fontWeight="600">
                {label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  if (kind === 'agent-negotiation') {
    const rows = [
      { from: 'DemandTriage', to: 'SupplyOptimizer', msg: 'Critical medical deficit at St. Jude (92u)' },
      { from: 'SupplyOptimizer', to: 'RouteDispatcher', msg: 'Reserved 60u Northridge · Split 32u order' },
      { from: 'RouteDispatcher', to: 'SwarmOrchestrator', msg: 'Dispatched Atlas-1 via Hwy-4 · ETA 14.2m' },
    ];
    return (
      <div className="rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] p-5">
        <div className="space-y-3 rounded-[6px] border border-[#e0e0df] bg-[#ffffff] p-4">
          <div className="flex items-center justify-between border-b border-[#e0e0df] pb-2.5 text-[12px] font-semibold text-[#201f20]">
            <span>Swarm Negotiation Bus</span>
            <span className="text-[#2e5bff]">Tick T+14</span>
          </div>
          {rows.map((r) => (
            <div key={r.from} className="rounded-[6px] border border-[#e0e0df] bg-[#f7f6f6] p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#201f20]">
                <span>
                  {r.from} → {r.to}
                </span>
                <span className="text-[#2e5bff]">VERIFIED</span>
              </div>
              <p className="mt-1 text-[12px] text-[#494949]">{r.msg}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[8px] border border-[#e0e0df] bg-[#f7f6f6] p-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { mode: 'Road Truck', cap: '110 units', speed: '75 km/h', terrain: 'Open & congested highways' },
          { mode: 'Amphibious', cap: '85 units', speed: '55 km/h', terrain: 'Fords flooded bridges' },
          { mode: 'VTOL Drone', cap: '45 units', speed: '115 km/h', terrain: 'Dedicated air lanes' },
        ].map((unit) => (
          <div
            key={unit.mode}
            className="flex flex-col justify-between rounded-[6px] border border-[#e0e0df] bg-[#ffffff] p-3.5"
          >
            <div>
              <div className="mb-2 inline-flex rounded-full bg-[#f7f6f6] px-2.5 py-0.5 text-[11px] font-semibold text-[#2e5bff]">
                {unit.speed}
              </div>
              <div className="text-[14px] font-semibold text-[#201f20]">{unit.mode}</div>
              <p className="mt-1 text-[12px] text-[#494949]">{unit.terrain}</p>
            </div>
            <div className="mt-4 border-t border-[#e0e0df] pt-2 text-[12px] font-medium tabular-nums text-[#201f20]">
              Cap {unit.cap}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
