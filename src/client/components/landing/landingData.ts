export interface HeroMetric {
  value: string;
  label: string;
}

export interface FeatureRow {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  points: readonly string[];
  visualKey: 'hazard-astar' | 'agent-negotiation' | 'multimodal-fleet';
}

export interface ProcessStep {
  number: string;
  title: string;
  description: string;
}

export interface TestimonialItem {
  id: string;
  quote: string;
  name: string;
  role: string;
  initials: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  price: string;
  cadence: string;
  summary: string;
  recommended?: boolean;
  features: readonly string[];
  ctaLabel: string;
  action: 'demo' | 'auth';
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const NAV_LINKS = [
  { label: 'Capabilities', href: '#capabilities' },
  { label: 'How It Works', href: '#process' },
  { label: 'Pricing', href: '#pricing' },
  { label: 'FAQ', href: '#faq' },
] as const;

export const HERO_METRICS: readonly HeroMetric[] = [
  { value: '5 Agents', label: 'Autonomous triage & routing' },
  { value: '< 2s', label: 'Mid-transit hazard reroute' },
  { value: '3 Modes', label: 'Road, amphibious & VTOL air' },
];

export const PARTNER_LOGOS = [
  { id: 'cascadia', name: 'Cascadia EOC' },
  { id: 'stjude', name: 'St. Jude Trauma' },
  { id: 'harbor', name: 'Harborview Ops' },
  { id: 'pacific', name: 'Pacific Relief' },
  { id: 'highland', name: 'Highland Airlift' },
  { id: 'civic', name: 'CivicShelter Net' },
] as const;

export const FEATURE_ROWS: readonly FeatureRow[] = [
  {
    id: 'hazard-routing',
    eyebrow: '01 · Spatial Awareness',
    title: 'Hazard-aware A* routing around floods, storms, and washouts',
    description:
      'WeatherSentinel continuously projects active flood perimeters, storm wind cells, and bridge failures onto the road and air corridor graph so convoys steer clear before bottlenecks trap supplies.',
    points: [
      'Dynamic edge risk scoring across highways, bridges, mountain passes, and air lanes',
      'Live corridor toggles and point-and-click or keyboard hazard injection',
      'Automated BFS reachability checks flag isolated shelter zones immediately',
    ],
    visualKey: 'hazard-astar',
  },
  {
    id: 'swarm-negotiation',
    eyebrow: '02 · Multi-Agent Consensus',
    title: 'Five specialized agents negotiating inventory and priority in real time',
    description:
      'Instead of static dispatch tables, DemandTriage, SupplyOptimizer, RouteDispatcher, WeatherSentinel, and SwarmOrchestrator coordinate every tick—splitting oversized orders and balancing depot reserves.',
    points: [
      'Prioritizes critical hospital medical, water, power, rations, and shelter burn rates',
      'Splits loads automatically when emergency requests exceed single-vehicle capacity',
      'Full transparent message bus plus natural-language Swarm Ops Command Console',
    ],
    visualKey: 'agent-negotiation',
  },
  {
    id: 'fleet-escalation',
    eyebrow: '03 · Multi-Modal Fleet',
    title: 'Automatic escalation across trucks, amphibious haulers, and VTOL drones',
    description:
      'When rising floodwaters sever ground bridges, the swarm preserves road capacity and escalates critical deliveries to amphibious all-terrain haulers or high-speed VTOL cargo drones.',
    points: [
      'Cargo conservation returns stranded truck inventory if a road becomes impassable',
      'High-wind storm cells automatically ground threatened air corridors until safe',
      'Five built-in disaster scenarios ready for live simulation and operator drills',
    ],
    visualKey: 'multimodal-fleet',
  },
];

export const PROCESS_STEPS: readonly ProcessStep[] = [
  {
    number: '01',
    title: 'Detect & Triage',
    description:
      'Track moving weather cells, corridor risk scores, and per-zone supply burn rates to surface critical deficits first.',
  },
  {
    number: '02',
    title: 'Source & Dispatch',
    description:
      'Evaluate feasible depot-and-vehicle pairings with risk-weighted A* paths, splitting large orders across available units.',
  },
  {
    number: '03',
    title: 'Reroute & Deliver',
    description:
      'Monitor every leg mid-transit, divert around newly blocked roads automatically, and log verified deliveries to shelter stock.',
  },
];

export const TESTIMONIALS: readonly TestimonialItem[] = [
  {
    id: 'lead',
    quote:
      'During simulated river basin flash floods, AEGIS-SWARM rerouted three inbound medical convoys around a submerged bridge and launched VTOL relief within a single cycle—without waiting for manual dispatch tables.',
    name: 'Elena Vance',
    role: 'Director of Logistics Drills · Cascadia EOC (Representative Scenario)',
    initials: 'EV',
  },
  {
    id: 'support-1',
    quote:
      'Having cargo conservation and automatic amphibious escalation in one tactical theater cut our tabletop coordination delays in half.',
    name: 'Marcus Chen',
    role: 'Emergency Supply Coordinator · Harborview Ops (Representative Scenario)',
    initials: 'MC',
  },
  {
    id: 'support-2',
    quote:
      'The natural-language command console lets shift leads inject flood scenarios, block corridors, and inspect agent reasoning without digging through spreadsheets.',
    name: 'Priya Nair',
    role: 'Trauma Readiness Lead · St. Jude Field Network (Representative Scenario)',
    initials: 'PN',
  },
];

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: 'community',
    name: 'Community Response',
    price: '$0',
    cadence: 'per month',
    summary: 'Full in-browser simulation engine for municipal drills, classrooms, and local resilience teams.',
    features: [
      '5-agent autonomous swarm engine',
      '5 built-in disaster presets',
      'Interactive tactical SVG theater',
      'Natural-language Swarm Ops Console',
    ],
    ctaLabel: 'Explore Live Demo',
    action: 'demo',
  },
  {
    id: 'regional',
    name: 'Regional Command',
    price: '$490',
    cadence: 'per month',
    summary: 'Real-time Express SSE telemetry server, verified operator authentication, and multi-operator control.',
    recommended: true,
    features: [
      'Live SSE telemetry stream & persistence',
      'Firebase & Google OAuth RS256 verification',
      'Custom depot & corridor network configs',
      'Operator command audit trail & SLA support',
    ],
    ctaLabel: 'Launch Command Center',
    action: 'auth',
  },
  {
    id: 'coalition',
    name: 'National Coalition',
    price: 'Custom',
    cadence: 'annual deployment',
    summary: 'Dedicated multi-theater deployment for statewide emergency agencies and humanitarian coalitions.',
    features: [
      'Isolated VPC or on-premise runtime',
      'Strict origin CORS & enforced token auth',
      'Custom external telemetry webhooks',
      '24/7 readiness engineering & onboarding',
    ],
    ctaLabel: 'Sign In to Console',
    action: 'auth',
  },
];

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'faq-1',
    question: 'How do the five swarm agents coordinate without conflicting dispatches?',
    answer:
      'Each simulation tick follows a deterministic coordination cycle: WeatherSentinel updates corridor statuses, RouteDispatcher verifies and reroutes in-transit convoys, DemandTriage ranks unmet shelter deficits, and SupplyOptimizer reserves depot inventory before dispatching idle vehicles.',
  },
  {
    id: 'faq-2',
    question: 'How does A* routing treat flooded roads versus blocked bridges and air lanes?',
    answer:
      'Road trucks avoid both BLOCKED and FLOODED corridors and weight risk scores heavily. Amphibious haulers can traverse FLOODED corridors at reduced speed. VTOL cargo drones use dedicated air corridors unaffected by ground floods, grounding only during severe high-wind storm cells.',
  },
  {
    id: 'faq-3',
    question: 'What happens to cargo if a corridor closes while a truck is already en route?',
    answer:
      'RouteDispatcher immediately attempts an A* reroute from the vehicle’s next safe node. If every ground corridor is severed, the engine conserves loaded cargo back into depot inventory and returns the order to the queue for amphibious or VTOL drone reassignment.',
  },
  {
    id: 'faq-4',
    question: 'Can we run the platform locally or on static hosting without a database?',
    answer:
      'Yes. When connected to the Express backend, telemetry streams over authenticated Server-Sent Events (SSE). On static hosts without a backend API, the client automatically runs the full SwarmEngine inside the browser.',
  },
  {
    id: 'faq-5',
    question: 'How is operator authentication secured for live deployments?',
    answer:
      'When REQUIRE_FIREBASE_AUTH is enabled, the Express middleware verifies RS256 Firebase or Google OAuth ID tokens against Google public certificates and JWKS, enforces strict CSP/CORS/rate limits, and blocks unauthenticated SSE and mutation requests.',
  },
  {
    id: 'faq-6',
    question: 'Can operators intervene manually during an autonomous simulation?',
    answer:
      'Yes. Operators can deploy or clear hazards from the map or keyboard toolbar, manually block or reopen any road corridor, inject priority SOS relief orders, control simulation speed (1x/2x/4x), or issue natural-language commands in the Swarm Ops Console.',
  },
];

export const FOOTER_COLUMNS = [
  {
    title: 'Platform',
    links: [
      { label: 'Capabilities', href: '#capabilities' },
      { label: 'How It Works', href: '#process' },
      { label: 'Pricing', href: '#pricing' },
      { label: 'FAQ', href: '#faq' },
    ],
  },
  {
    title: 'Operations',
    links: [
      { label: 'Tactical Map Theater', action: 'demo' as const },
      { label: 'Operator Sign-In', action: 'auth' as const },
      { label: 'Swarm Comms Console', action: 'demo' as const },
      { label: 'Scenario Drills', action: 'demo' as const },
    ],
  },
  {
    title: 'Architecture',
    links: [
      { label: 'Hazard-Aware A* Routing', href: '#capabilities' },
      { label: '5-Agent Consensus Loop', href: '#process' },
      { label: 'RS256 Token Auth', href: '#faq' },
      { label: 'Accessibility & WCAG AA', href: '#faq' },
    ],
  },
] as const;
