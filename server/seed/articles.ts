import type { ArticleCategory } from '../../src/types/mms.ts';

export interface SeedArticle {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  authorId: string;
  authorName: string;
  readTime: number;
  featured: number;
  rank: number;
  publishedAt: string;
  preview: string;
  full: string;
}

const now = new Date('2026-12-10T09:00:00.000Z');
const iso = (minutesOffset: number) => new Date(now.getTime() + minutesOffset * 60_000).toISOString();

export const SEED_ARTICLES: SeedArticle[] = [
  {
    id: 'art-lekki-corridor',
    slug: 'lekki-deep-sea-port-west-african-transshipment-2026',
    title: 'Inside the Lekki Deep Sea Corridor: Can Nigeria Reclaim West African Transshipment?',
    subtitle: 'Cargo dwell times, automated customs clearing, and feeder-vessel economics along the Lagos–Ogun industrial belt.',
    category: 'Research/business intelligence',
    authorId: 'usr-creator-chidi',
    authorName: 'Chidi Okafor',
    readTime: 9,
    featured: 1,
    rank: 1,
    publishedAt: iso(-1440),
    preview:
      'When the first 14,000-TEU mainline vessel berthed at Lekki’s deep-water quay, port economists projected an immediate shift in regional feeder routes. Eighteen months into commercial operations, the reality on the ground reveals a sharper contest between maritime depth and hinterland rail velocity.\n\nTerminal gantry productivity has climbed 34% year-on-year, yet truck turnaround queues along the Epe corridor continue to determine whether importers save or forfeit demurrage margins.',
    full:
      'When the first 14,000-TEU mainline vessel berthed at Lekki’s deep-water quay, port economists projected an immediate shift in regional feeder routes. Eighteen months into commercial operations, the reality on the ground reveals a sharper contest between maritime depth and hinterland rail velocity.\n\nTerminal gantry productivity has climbed 34% year-on-year, yet truck turnaround queues along the Epe corridor continue to determine whether importers save or forfeit demurrage margins.\n\nOur six-month customs telemetry study tracked 412 containerized consignments routed through Lekki versus Apapa and Tin Can Island. Consignments cleared via pre-arrival risk assessment cleared quay gates in an average of 41 hours—less than half the legacy congestion baseline—provided shippers pre-booked barge transfers to Ikorodu or Epe.\n\nFor coastal transshipment to Togo, Ghana, and Côte d’Ivoire, port tariff competitiveness hinges on marine pilotage rebates and predictable 24-hour scanner uptime. Industry operators interviewed for this dossier estimate that linking the standard-gauge spur directly to the Dangote–Ibeju industrial zone would unlock an additional 280,000 TEUs in annual transit volume by 2027.\n\nKey institutional takeaway: capital expenditure at the quay wall only compounds when matched with single-window digital customs APIs and scheduled night-window haulage slots.',
  },
  {
    id: 'art-afcfta-rail-tariff',
    slug: 'afcfta-maritime-tariff-harmonization-report',
    title: 'AfCFTA Freight & Customs Protocols: What Clearing Agents Must Adjust Before Q3',
    subtitle: 'Special dossier on rules-of-origin certificates, coastal cabotage exemptions, and digital bond guarantees.',
    category: 'Special reports',
    authorId: 'usr-creator-chidi',
    authorName: 'Chidi Okafor',
    readTime: 7,
    featured: 1,
    rank: 2,
    publishedAt: iso(-2880),
    preview:
      'Cross-border maritime trade under the Guided Trade Initiative is moving from ministerial communiqués into enforceable customs tariff schedules. Freight forwarders handling intra-African manufactured cargo now face stricter electronic origin audits.\n\nThis special report breaks down the updated port documentation matrix across Lagos, Tema, Abidjan, and Walvis Bay.',
    full:
      'Cross-border maritime trade under the Guided Trade Initiative is moving from ministerial communiqués into enforceable customs tariff schedules. Freight forwarders handling intra-African manufactured cargo now face stricter electronic origin audits.\n\nThis special report breaks down the updated port documentation matrix across Lagos, Tema, Abidjan, and Walvis Bay.\n\nFirst, customs administrations are transitioning from paper stamps to QR-verifiable electronic certificates of origin. Consignments lacking supplier value-added breakdowns risk automatic fallback to Most-Favoured-Nation duty bands—erasing the 90% tariff reduction advantage.\n\nSecond, regional transit bond insurers have introduced corridor-wide electronic seals that lower collateral deposits by up to 22% for Tier-1 authorized economic operators.\n\nClearing houses that integrate automated HS-code pre-validation before vessel manifest submission report 63% fewer post-landing query holds.',
  },
  {
    id: 'art-barge-logistics-story',
    slug: 'inland-waterways-barge-operators-fuel-economics',
    title: 'Why Lagos Inland Barge Operators Are Retrofitting Dual-Fuel Tugs',
    subtitle: 'Rising marine gasoil costs force coastal shuttle fleets to rethink vessel propulsion and night berthing.',
    category: 'Single story',
    authorId: 'usr-creator-chidi',
    authorName: 'Chidi Okafor',
    readTime: 5,
    featured: 1,
    rank: 3,
    publishedAt: iso(-3600),
    preview:
      'Along the Kirikiri and Mile 2 jetties, marine diesel expenses now consume nearly half of every container-barge round trip. Smaller operators are forming pooled fuel cooperatives to stay solvent.\n\nTwo fleet owners shared their operating ledgers to illustrate how engine hybridization and slot scheduling are reshaping waterway freight.',
    full:
      'Along the Kirikiri and Mile 2 jetties, marine diesel expenses now consume nearly half of every container-barge round trip. Smaller operators are forming pooled fuel cooperatives to stay solvent.\n\nTwo fleet owners shared their operating ledgers to illustrate how engine hybridization and slot scheduling are reshaping waterway freight.\n\nBy pairing shallow-draft push tugs with LNG-ready auxiliary generators and GPS tide routing, pilot fleets reduced idle burn at anchorage by 19% over ninety days.\n\nPort authorities have also signaled that night-channel navigation buoys along the Badagry creek stretch will allow double-shift turnarounds without raising highway axle congestion.',
  },
  {
    id: 'art-conference-port-decarbonization',
    slug: 'west-africa-blue-economy-conference-paper-2026',
    title: 'Cold Ironing & Shore Power Economics for Sub-Saharan Container Terminals',
    subtitle: 'Peer-reviewed conference paper presented at the West Africa Maritime & Trade Symposium 2026.',
    category: 'Conference papers',
    authorId: 'usr-creator-zainab',
    authorName: 'Zainab Bello',
    readTime: 14,
    featured: 0,
    rank: 4,
    publishedAt: iso(-4320),
    preview:
      'International shipping lines face escalating carbon intensity penalties on European and Asian legs, prompting renewed scrutiny of auxiliary emissions while vessels sit at berth in West African ports.\n\nThis full conference paper models grid-tie vs captive gas-solar microgrids for 600-meter deep-water berths.',
    full:
      'International shipping lines face escalating carbon intensity penalties on European and Asian legs, prompting renewed scrutiny of auxiliary emissions while vessels sit at berth in West African ports.\n\nThis full conference paper models grid-tie vs captive gas-solar microgrids for 600-meter deep-water berths.\n\n1. Methodology & Load Profile: We analyzed 1,140 port calls across three regional terminals, measuring peak hoteling loads between 1.8 MW and 4.2 MW for geared container ships and reefers.\n\n2. Levelized Cost of Shore Power: Captive embedded gas turbines paired with 12 MWp rooftop warehouse solar arrays achieve a levelized tariff of $0.145/kWh—underbidding onboard marine gasoil generation by 27% at current bunker spreads.\n\n3. Financing Structure: Blended green maritime bonds with 10-year take-or-pay berth concessions shorten payback to 5.4 years while cutting berth-side NOx and particulate emissions by 84%.',
  },
  {
    id: 'art-opinion-single-window',
    slug: 'opinion-port-single-window-needs-enforcement',
    title: 'Opinion: Why Digital Port Single Windows Fail Without Agency Mandate Consolidation',
    subtitle: 'Software portals cannot streamline cargo inspection if seven physical agencies retain overlapping veto powers.',
    category: 'Opinions',
    authorId: 'usr-creator-chidi',
    authorName: 'Chidi Okafor',
    readTime: 4,
    featured: 0,
    rank: 5,
    publishedAt: iso(-5040),
    preview:
      'Every five years, a new port digitization initiative promises 48-hour cargo clearance. Yet clearing agents still walk physical folders between desk counters before final release.\n\nTechnology is rarely the bottleneck; statutory inspection overlap is.',
    full:
      'Every five years, a new port digitization initiative promises 48-hour cargo clearance. Yet clearing agents still walk physical folders between desk counters before final release.\n\nTechnology is rarely the bottleneck; statutory inspection overlap is.\n\nUntil joint risk-profiling replaces sequential physical examination, a faster web portal merely digitizes waiting time. Reformers must publish weekly agency-by-agency release timestamps so importers and terminal operators can hold bottlenecks publicly accountable.',
  },
  {
    id: 'art-aviation-cargo-hubs',
    slug: 'perishable-air-cargo-cold-chain-lagos-abuja',
    title: 'Cold-Chain Bottlenecks in West African Perishable Air Freight',
    subtitle: 'Exporters of fresh produce lose up to 18% shelf value during tarmac staging delays.',
    category: 'Single story',
    authorId: 'usr-creator-zainab',
    authorName: 'Zainab Bello',
    readTime: 5,
    featured: 0,
    rank: 6,
    publishedAt: iso(-5760),
    preview:
      'Agricultural exporters targeting European retail shelves rely on narrow temperature tolerances from packhouse to wide-body belly hold. A 90-minute tarmac exposure during midday heat can ruin an entire shipment.\n\nNew private bonded cold-rooms near cargo aprons are beginning to close the gap.',
    full:
      'Agricultural exporters targeting European retail shelves rely on narrow temperature tolerances from packhouse to wide-body belly hold. A 90-minute tarmac exposure during midday heat can ruin an entire shipment.\n\nNew private bonded cold-rooms near cargo aprons are beginning to close the gap.\n\nOperators combining pre-cooled ULD dollies with digital phytosanitary pre-clearance have cut rejection claims at destination hubs by nearly two-thirds this harvest cycle.',
  },
  {
    id: 'art-bi-insurance-marine',
    slug: 'marine-hull-cargo-underwriting-gulf-of-guinea-2026',
    title: 'Marine Hull & War-Risk Premiums in the Gulf of Guinea: 2026 Underwriting Outlook',
    subtitle: 'Declining offshore piracy incidents reshape London and Lagos syndicate pricing.',
    category: 'Research/business intelligence',
    authorId: 'usr-creator-chidi',
    authorName: 'Chidi Okafor',
    readTime: 8,
    featured: 0,
    rank: 7,
    publishedAt: iso(-6480),
    preview:
      'Sustained naval patrol coordination and regional maritime domain awareness centers have driven recorded piracy incidents to multi-year lows. Yet additional war-risk surcharges still linger on many charterparties.\n\nWe examine how local P&I correspondents and syndicates are renegotiating risk bands.',
    full:
      'Sustained naval patrol coordination and regional maritime domain awareness centers have driven recorded piracy incidents to multi-year lows. Yet additional war-risk surcharges still linger on many charterparties.\n\nWe examine how local P&I correspondents and syndicates are renegotiating risk bands.\n\nData compiled across 180 tanker and bulk fixtures shows average war-risk riders fell 31% for vessels equipped with verified AIS-transponder telemetry and certified citadel protocols, saving regional charterers an estimated $14,000 per voyage.',
  },
  {
    id: 'art-special-railway-intermodal',
    slug: 'standard-gauge-intermodal-dry-ports-report',
    title: 'Inland Dry Ports & Standard-Gauge Rail: Mapping Bankable Freight Volumes',
    subtitle: 'A corridor-by-corridor financial appraisal of Kano, Kaduna, and Ibadan dry port concessions.',
    category: 'Special reports',
    authorId: 'usr-creator-zainab',
    authorName: 'Zainab Bello',
    readTime: 9,
    featured: 0,
    rank: 8,
    publishedAt: iso(-7200),
    preview:
      'Inland container depots promised to bring seaport customs clearance closer to northern manufacturing clusters. Utilization has historically lagged because last-mile rail siding connections remained incomplete.\n\nThis report evaluates freight tariff elasticity across three active dry port concessions.',
    full:
      'Inland container depots promised to bring seaport customs clearance closer to northern manufacturing clusters. Utilization has historically lagged because last-mile rail siding connections remained incomplete.\n\nThis report evaluates freight tariff elasticity across three active dry port concessions.\n\nWhen block trains run three fixed departures weekly, door-to-door rail freight undercuts heavy-truck haulage by 24% on 40-foot export containers carrying sesame, hibiscus, and processed hides.',
  },
];
