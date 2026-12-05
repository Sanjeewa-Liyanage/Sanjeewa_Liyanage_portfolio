// Landmark kit: turns any project in portfolio.json into a city landmark without per-project code.
// A landmark = archetype (silhouette) + modules (props) + emblem (icon) + district (placement).
// Everything is inferred from the project's text and tech stack; `project.landmark` overrides any part.

import { EMBLEM_ICONS } from './emblem-icons';

export const ARCHETYPES = {
  tower: { label: 'Tower', hint: 'SaaS, dashboards, finance, general apps', emblem: 'code-xml', district: 'tech', footprint: 2.8 },
  hall: { label: 'Hall', hint: 'Events, conferences, media, booking', emblem: 'mic', district: 'plaza', footprint: 4.6 },
  campus: { label: 'Campus', hint: 'Education, LMS, courses, schools', emblem: 'graduation-cap', district: 'campus', footprint: 4.0 },
  vault: { label: 'Vault', hint: 'Auth, security, backends, identity', emblem: 'lock-keyhole', district: 'infrastructure', footprint: 3.4 },
  market: { label: 'Market', hint: 'POS, e-commerce, retail, inventory', emblem: 'shopping-cart', district: 'commerce', footprint: 3.6 },
  bridge: { label: 'Bridge', hint: 'Platforms connecting two groups', emblem: 'handshake', district: 'campus', footprint: 1.6 },
  dome: { label: 'Dome', hint: 'Research, AI, experiments', emblem: 'atom', district: 'innovation', footprint: 3.4 },
} as const;
export type ArchetypeId = keyof typeof ARCHETYPES;

export const MODULES = {
  antenna: { label: 'Antenna', hint: 'Realtime, WebSockets, streaming, IoT' },
  'ai-orb': { label: 'AI orb', hint: 'AI, ML, NLP, LLMs' },
  ticker: { label: 'Ticker ring', hint: 'Stocks, trading, prices' },
  screen: { label: 'Video wall', hint: 'Video, dashboards, analytics' },
  kiosk: { label: 'Card kiosk', hint: 'Payments, checkout, POS' },
  drones: { label: 'Message drones', hint: 'SMS, email, notifications, chat' },
  'qr-panel': { label: 'QR panel', hint: 'QR, attendance, check-in, tickets' },
  shield: { label: 'Shield dome', hint: 'Auth, security, certificates' },
  containers: { label: 'Containers', hint: 'Docker, Kubernetes' },
  database: { label: 'Data silo', hint: 'SQL / NoSQL databases' },
} as const;
export type ModuleId = keyof typeof MODULES;

export const DISTRICTS = {
  plaza: { label: 'Central Plaza', sign: 'CENTRAL PLAZA' },
  campus: { label: 'Campus Quarter', sign: 'CAMPUS QUARTER' },
  finance: { label: 'Financial District', sign: 'FINANCIAL DISTRICT' },
  commerce: { label: 'Market Street', sign: 'MARKET STREET' },
  infrastructure: { label: 'Infrastructure Zone', sign: 'INFRASTRUCTURE ZONE' },
  innovation: { label: 'Innovation Hill', sign: 'INNOVATION HILL' },
  tech: { label: 'Tech Corridor (near its skills)', sign: 'TECH CORRIDOR' },
} as const;
export type DistrictId = keyof typeof DISTRICTS;

export const EMBLEMS = Object.keys(EMBLEM_ICONS);

/** Optional, admin-editable overrides stored on a project as `landmark`. */
export interface LandmarkConfig {
  archetype?: ArchetypeId;
  /** Explicit module list; omit to infer. */
  modules?: ModuleId[];
  emblem?: string;
  /** Raw SVG markup uploaded in the admin panel; wins over `emblem`. */
  emblemSvg?: string;
  district?: DistrictId;
}

export interface LandmarkProject {
  id: string;
  title?: string;
  description?: string;
  architecture?: string;
  techStack?: string[];
  status?: string;
  type?: string;
  landmark?: LandmarkConfig;
}

export interface LandmarkSpec {
  archetype: ArchetypeId;
  modules: ModuleId[];
  emblem: string;
  emblemSvg?: string;
  district: DistrictId;
  ongoing: boolean;
  /** 0..1 - drives height/scale, from tech stack size. */
  scale: number;
  seed: number;
  /** What inference alone would pick, for showing suggestions in the admin panel. */
  inferred: { archetype: ArchetypeId; modules: ModuleId[]; emblem: string; district: DistrictId };
}

type Rule = [RegExp, number];

const ARCHETYPE_RULES: Record<ArchetypeId, Rule[]> = {
  market: [[/point[- ]of[- ]sale|\bpos\b/, 4], [/e-?commerce|retail|\bshop|\bstore\b|storefront/, 3], [/inventory|checkout|\bcart\b|\borders?\b|sales/, 2], [/payment|billing|invoice/, 1]],
  campus: [[/\blms\b|learning management|e-?learning/, 4], [/tuition|course|classroom|\bclass\b|lesson|exam|quiz/, 3], [/education|school|student|teacher|enrol/, 2], [/universit|academic|study/, 1]],
  hall: [[/conference|summit|festival|concert|expo/, 4], [/\bevents?\b(?!-driven)|speaker|ticketing|webinar/, 3], [/booking|venue|schedule|submission/, 1]],
  vault: [[/authenticat|authoriz|identity|\biam\b|\bsso\b/, 3], [/security|secure|encrypt|certificate|password/, 2], [/\broles?\b|permission|user management|access control/, 2], [/backend|\bapi\b/, 1]],
  bridge: [[/internship|recruit|job board|placement/, 4], [/connects?\b|connecting|bridge|matching|between/, 2], [/partners?|coordinat|collaborat|supervisor/, 1]],
  dome: [[/research|experiment|prototype|thesis|paper/, 4], [/machine learning|deep learning|neural|computer vision/, 2], [/\bai\b|\bml\b|\bnlp\b|\bllm/, 1]],
  tower: [[/stock|trading|\bfinanc|\bbank|crypto|invest|fintech/, 4], [/dashboard|analytics|saas|\bcrm\b|\berp\b|enterprise|platform/, 1]],
};

const DISTRICT_RULES: Partial<Record<DistrictId, Rule[]>> = {
  finance: [[/stock|trading|\bfinanc|\bbank|crypto|invest|fintech|accounting/, 3]],
  campus: [[/universit|academic|student|school|\blms\b|tuition|education|course|internship|ieee/, 2]],
  commerce: [[/point[- ]of[- ]sale|\bpos\b|e-?commerce|retail|\bshop|inventory/, 2]],
  infrastructure: [[/authenticat|security|devops|infrastructure|monitoring|deploy|gateway/, 2]],
  innovation: [[/research|experiment|machine learning|neural/, 2]],
};

const MODULE_RULES: Record<ModuleId, { text?: RegExp; tech?: RegExp }> = {
  antenna: { text: /websocket|socket\.io|real-?time|\blive\b|streaming|\biot\b|mqtt/, tech: /websocket|socket|mqtt|kafka/ },
  'ai-orb': { text: /\bai\b|machine learning|\bml\b|hugging ?face|\bnlp\b|neural|\bllm|openai|gpt|gemini|deep learning|computer vision/, tech: /hugging|tensorflow|pytorch|openai|langchain|scikit|keras/ },
  ticker: { text: /stock|trading|crypto|forex|\bprices?\b|market data|financial/ },
  screen: { text: /video|dashboard|analytics|heatmap|visuali[sz]|monitoring|media|stream/ },
  kiosk: { text: /payment|checkout|\bcart\b|point[- ]of[- ]sale|\bpos\b|e-?commerce|barcode|billing|invoice/, tech: /stripe|paypal|payhere/ },
  drones: { text: /\bsms\b|e-?mail|notification|messag|\bchat\b|push alert/, tech: /twilio|firebase messaging|fcm/ },
  'qr-panel': { text: /\bqr\b|attendance|check-?in|\btickets?\b/ },
  shield: { text: /authenticat|security|secure|encrypt|certificate|\bssl\b|\btls\b|\bjwt\b|oauth|permission|role-based|\brbac\b/ },
  containers: { tech: /docker|kubernetes|\bk8s\b|compose|podman|container/ },
  database: { tech: /mysql|postgres|mongo|redis|sqlite|supabase|firebase|mariadb|dynamo|prisma|database|\bsql\b/ },
};

const EMBLEM_RULES: [RegExp, string][] = [
  [/\bmath|algebra|calculus/, 'sigma'],
  [/stock|trading|crypto|forex/, 'chart-candlestick'],
  [/internship|\bjobs?\b|career|recruit/, 'briefcase'],
  [/health|medical|hospital|clinic|patient/, 'heart-pulse'],
  [/\bgames?\b|gaming/, 'gamepad-2'],
  [/logistic|delivery|fleet|shipping/, 'truck'],
  [/\bmusic|audio|podcast/, 'music'],
  [/photo|camera|gallery/, 'camera'],
  [/\bmaps?\b|location|travel|touris/, 'map-pin'],
  [/\bchat\b|messag/, 'message-circle'],
  [/booking|appointment|reservation/, 'calendar-days'],
];

const MAX_AUTO_MODULES = 4;

function hashString(value: string) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function score(text: string, rules: Rule[]) {
  return rules.reduce((sum, [pattern, weight]) => sum + (pattern.test(text) ? weight : 0), 0);
}

function projectText(project: LandmarkProject) {
  const title = (project.title ?? '').toLowerCase();
  // Title counts twice: it is the strongest signal of what the project is.
  return `${title} ${title} ${(project.description ?? '').toLowerCase()} ${(project.architecture ?? '').toLowerCase()}`;
}

function bestOf<T extends string>(text: string, table: Partial<Record<T, Rule[]>>, threshold: number): T | null {
  let best: T | null = null;
  let bestScore = threshold - 1;
  for (const [key, rules] of Object.entries(table) as [T, Rule[]][]) {
    const value = score(text, rules);
    if (value > bestScore) {
      best = key;
      bestScore = value;
    }
  }
  return best;
}

function isArchetype(value: unknown): value is ArchetypeId {
  return typeof value === 'string' && value in ARCHETYPES;
}
function isDistrict(value: unknown): value is DistrictId {
  return typeof value === 'string' && value in DISTRICTS;
}

export function resolveLandmark(project: LandmarkProject): LandmarkSpec {
  const text = projectText(project);
  const tech = (project.techStack ?? []).join(' ').toLowerCase();
  const config = project.landmark ?? {};

  const inferredArchetype: ArchetypeId =
    project.type === 'research' ? 'dome' : bestOf<ArchetypeId>(text, ARCHETYPE_RULES, 2) ?? 'tower';
  const archetype = isArchetype(config.archetype) ? config.archetype : inferredArchetype;

  const inferredModules = (Object.keys(MODULE_RULES) as ModuleId[])
    .map((id, order) => {
      const rule = MODULE_RULES[id];
      const textHits = rule.text ? (text.match(new RegExp(rule.text.source, 'g'))?.length ?? 0) : 0;
      const techHits = rule.tech ? (tech.match(new RegExp(rule.tech.source, 'g'))?.length ?? 0) : 0;
      // Infra modules come from the stack alone and are common, so they rank below domain signals.
      const weight = rule.text ? 1 : 0.5;
      return { id, hits: (textHits + techHits) * weight, order };
    })
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.order - b.order)
    .slice(0, MAX_AUTO_MODULES)
    .map((entry) => entry.id);
  const modules = Array.isArray(config.modules)
    ? config.modules.filter((id): id is ModuleId => id in MODULES)
    : inferredModules;

  const inferredEmblem = EMBLEM_RULES.find(([pattern]) => pattern.test(text))?.[1] ?? ARCHETYPES[archetype].emblem;
  const emblem = config.emblem && config.emblem in EMBLEM_ICONS ? config.emblem : inferredEmblem;

  const archetypeDistrict = ARCHETYPES[archetype].district as DistrictId;
  const inferredDistrict: DistrictId =
    archetype === 'dome' ? 'innovation' : bestOf<DistrictId>(text, DISTRICT_RULES, 2) ?? archetypeDistrict;
  const district = isDistrict(config.district) ? config.district : inferredDistrict;

  const emblemSvg = typeof config.emblemSvg === 'string' && /^\s*<svg[\s>]/i.test(config.emblemSvg) ? config.emblemSvg : undefined;

  return {
    archetype,
    modules,
    emblem,
    emblemSvg,
    district,
    ongoing: project.status === 'ongoing',
    scale: Math.min(1, (project.techStack?.length ?? 0) / 8),
    seed: hashString(project.id),
    inferred: { archetype: inferredArchetype, modules: inferredModules, emblem: inferredEmblem, district: inferredDistrict },
  };
}

// ==========================================
// DISTRICT LAYOUT
// ==========================================

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface Anchor {
  angle: number;
  radius: number;
}

export interface PlacedLandmark {
  id: string;
  x: number;
  z: number;
  angle: number;
  radius: number;
  /** Rotation of the landmark's front (+z): outwards near the centre, towards the centre farther out. */
  rotationY: number;
  district: DistrictId;
}

/** Landmarks closer to the centre than this face outwards (towards the overview camera); farther ones face the centre. */
export const TRACK_RADIUS = 22;
/** The courier robot's circular service lane (see city/Courier); buildings stay off it. */
export const SERVICE_LANE_RADIUS = 19.6;
const SERVICE_LANE_CLEARANCE = 1.2;
const BRIDGE_HALF_SPAN = 3.6;
const MIN_RADIUS = 9.5; // clock tower plinth
const MAX_RADIUS = 64; // inside the GitHub skyline ring (radius 68)
const GAP = 1.2;

function polar(angle: number, radius: number) {
  return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius };
}

function clear(x: number, z: number, r: number, obstacles: Obstacle[]) {
  return obstacles.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + r + GAP);
}

/**
 * Places every landmark as close as possible to its district anchor while keeping clear of
 * the clock tower, railway (passed in as obstacles), companies, skill plants and other landmarks.
 * Deterministic: same data -> same city.
 */
export function layoutLandmarks(
  items: { id: string; spec: LandmarkSpec }[],
  anchorFor: (item: { id: string; spec: LandmarkSpec }) => Anchor,
  fixedObstacles: Obstacle[],
): PlacedLandmark[] {
  const obstacles = [...fixedObstacles];
  const placed: PlacedLandmark[] = [];

  for (const item of items) {
    const { spec } = item;
    const footprint = ARCHETYPES[spec.archetype].footprint;
    const anchor = anchorFor(item);
    const isBridge = spec.archetype === 'bridge';

    const candidates: { angle: number; radius: number; cost: number }[] = [];
    const radialSteps = [0, 3, -3, 6, -6, 9, -9, 12, -12];
    for (const dr of radialSteps) {
      const radius = anchor.radius + dr;
      for (let step = 0; step <= 24; step++) {
        const arc = (step % 2 === 0 ? 1 : -1) * Math.ceil(step / 2) * 2.5;
        // Radial moves cost more: neighbours line up side by side instead of hiding behind each other.
        candidates.push({ angle: anchor.angle + arc / radius, radius, cost: Math.hypot(dr * 2.5, arc) });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);

    const fits = ({ angle, radius }: { angle: number; radius: number }) => {
      if (isBridge) {
        const inner = polar(angle, radius - BRIDGE_HALF_SPAN);
        const outer = polar(angle, radius + BRIDGE_HALF_SPAN);
        if (radius - BRIDGE_HALF_SPAN - footprint < MIN_RADIUS || radius + BRIDGE_HALF_SPAN + footprint > MAX_RADIUS) return false;
        return clear(inner.x, inner.z, footprint, obstacles) && clear(outer.x, outer.z, footprint, obstacles);
      }
      if (radius - footprint < MIN_RADIUS || radius + footprint > MAX_RADIUS) return false;
      if (Math.abs(radius - SERVICE_LANE_RADIUS) < SERVICE_LANE_CLEARANCE + footprint) return false;
      const { x, z } = polar(angle, radius);
      return clear(x, z, footprint, obstacles);
    };

    // Nothing near the anchor fits: widen the search to the whole map, nearest free spot first, so a
    // landmark is never dropped on top of another building.
    let choice = candidates.find(fits);
    if (!choice) {
      const wide: { angle: number; radius: number; cost: number }[] = [];
      const anchorPoint = polar(anchor.angle, anchor.radius);
      for (let radius = MIN_RADIUS + footprint; radius + footprint <= MAX_RADIUS; radius += 1.5) {
        const steps = Math.ceil((Math.PI * 2 * radius) / 2);
        for (let step = 0; step < steps; step++) {
          const angle = (step / steps) * Math.PI * 2;
          const point = polar(angle, radius);
          wide.push({ angle, radius, cost: Math.hypot(point.x - anchorPoint.x, point.z - anchorPoint.z) });
        }
      }
      wide.sort((a, b) => a.cost - b.cost);
      choice = wide.find(fits) ?? { angle: anchor.angle, radius: anchor.radius, cost: 0 };
    }
    const { x, z } = polar(choice.angle, choice.radius);
    // Near the centre, face outwards (towards the overview camera); outside it, face the centre.
    const facesOutward = !isBridge && choice.radius < TRACK_RADIUS;
    const rotationY = facesOutward ? choice.angle : choice.angle + Math.PI;
    placed.push({ id: item.id, x, z, angle: choice.angle, radius: choice.radius, rotationY, district: spec.district });

    if (isBridge) {
      for (const sign of [-1, 1]) {
        const tower = polar(choice.angle, choice.radius + sign * BRIDGE_HALF_SPAN);
        obstacles.push({ ...tower, r: footprint });
      }
    } else {
      obstacles.push({ x, z, r: footprint });
    }
  }

  return placed;
}

/** Average angle of a set of points, as an anchor at a clamped radius. */
export function centroidAnchor(points: [number, number, number][], minRadius: number, maxRadius: number): Anchor | null {
  if (points.length === 0) return null;
  const x = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const z = points.reduce((sum, p) => sum + p[2], 0) / points.length;
  const radius = Math.min(maxRadius, Math.max(minRadius, Math.hypot(x, z) * 0.55));
  return { angle: Math.atan2(x, z), radius };
}

export function landmarkSeedAngle(spec: LandmarkSpec) {
  return spec.seed * Math.PI * 2;
}
