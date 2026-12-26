'use client';

import { useRef, useState, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import type { MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Billboard, Html, Stars, Text, CameraControls, Line, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import type { ContributionSkyline } from '@/lib/github';
import { citySound } from '@/lib/citySound';
import { ARCHETYPES, DISTRICTS, SERVICE_LANE_RADIUS, TRACK_RADIUS, centroidAnchor, landmarkSeedAngle, layoutLandmarks, resolveLandmark } from '@/lib/landmarks';
import type { Anchor, DistrictId, LandmarkSpec, Obstacle, PlacedLandmark } from '@/lib/landmarks';
import { Landmark, ThinEdges, WorkerRobot, landmarkTop } from './city/Landmark';
import { Courier } from './city/Courier';
import { CAMPUS_FOOTPRINT, COMPANY_FOOTPRINT, CompanyBuilding, EducationBuilding } from './city/Institutions';
import type { ExperienceEntry } from './city/Institutions';
import type { CourierEvent, CourierStop } from './city/Courier';
import { CommunityHub, HUB_FOOTPRINT, HUB_TOP, hubKind } from './city/Community';
import { SkyClouds, SnowGround, Snowfall, WinterDecorations } from './city/Winter';
import type { CommunityHubKind, VolunteerEntry } from './city/Community';
import {
  Briefcase,
  ChevronLeft,
  Clock,
  Cpu,
  Map as MapIcon,
  MessageSquare,
  Search,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';

import { COLORS, COMMUNITY_COLORS } from '@/lib/city-colors';

const EDUCATION_RADIUS = 35;
/** The GitHub contribution skyline ring that encloses the city. */
const SKYLINE_RADIUS = 68;
/** Skill power plants sit in the four corners of the town, just in front of the skyline ring. */
const POWER_CORNER_ANGLES = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
const POWER_CORNER_RADIUS = 58;
/** Furthest a plant may stand from the centre and still be in front of the skyline towers. */
const POWER_MAX_RADIUS = SKYLINE_RADIUS - 7;
/** How far a plant's skill sub-stations stand from it, and the whole yard's footprint. */
const POWER_YARD_RADIUS = 7;
const POWER_YARD_FOOTPRINT = 8.2;

/**
 * Control points of the closed career railway loop (x, z). From the first company's station it runs
 * up the west side of the city, passes north of the clock tower to the east, then returns along the
 * south between the clock tower and the university, back to where it started.
 */
const CAREER_LINE_WAYPOINTS: [number, number][] = [
  [-24, 32], [-32, 16], [-32, 2], [-20, -6], [-8, -12], [6, -18], [17, -22], [26, -12], [34, -2], [48, -2],
  [52, 9], [44, 20], [30, 25], [14, 26], [0, 28], [-12, 34],
];
/** Wraps a progress value around the closed loop into [0, 1). */
const wrapProgress = (progress: number) => ((progress % 1) + 1) % 1;
/**
 * Hand-picked company lots along the line, at least ~34 units apart, each clear of the skill
 * plants, campuses and clock tower. x/z is the building; stopX/stopZ its station on the line.
 */
const COMPANY_LOTS = [
  { x: -30, z: 38, stopX: -24, stopZ: 32 },
  { x: -41, z: 4, stopX: -32, stopZ: 3 },
  { x: -16, z: -19, stopX: -8, stopZ: -12 },
  { x: 20, z: -30, stopX: 17, stopZ: -22 },
  { x: 42, z: 6, stopX: 40, stopZ: -2 },
];
/** Campuses and community hubs keep their whole footprint inside this radius (clear of the skyline ring). */
const INSTITUTION_MAX_RADIUS = SKYLINE_RADIUS - 6;
/**
 * The university district fills the open south-east corner between the Frontend and Backend plants:
 * the campus sits out near the skyline, its campus projects around it and the community hubs on the
 * open ground behind it (towards the city centre).
 */
const UNIVERSITY_ANGLE = 0.47;
const UNIVERSITY_RADIUS = 52;
/** How far the back row of community hubs stands from the university's centre (towards the city centre). */
const COMMUNITY_BACK_DISTANCE = 18;
/**
 * Where each hub kind stands around the university. "back" hubs form a row on the city side of the
 * campus (away from the default camera): lane 0 directly behind it, lanes -1/+1 either side along the
 * same arc. "side" hubs stand beside the campus at a world angle (sin -> x, cos -> z). Placed in order.
 */
const COMMUNITY_SLOTS: ({ kind: CommunityHubKind, place: 'back', lane: number } | { kind: CommunityHubKind, place: 'side', angle: number })[] = [
  { kind: 'hall', place: 'back', lane: 0 },
  { kind: 'commons', place: 'back', lane: -1 },
  { kind: 'uplink', place: 'back', lane: 1 },
  { kind: 'lab', place: 'side', angle: Math.PI / 2 },
];
/** Angle between neighbouring hubs in the back row (radians, around the city centre). */
const COMMUNITY_BACK_SPACING = 0.32;
/** Minimum open ground between two community hubs. */
const COMMUNITY_HUB_GAP = 4;


/** Fallback distance from a station on the line to the centre of its company block. */
const COMPANY_TRACK_OFFSET = 8;

function educationAngle(index: number, count: number) {
  return (index / (count || 1)) * Math.PI * 2 + Math.PI / 4;
}

interface CampusPlacement {
  x: number;
  z: number;
  angle: number;
}

/**
 * Places each campus as close as possible to its preferred spot (evenly spread around the city at
 * EDUCATION_RADIUS) while keeping its whole footprint clear of every obstacle and of earlier campuses.
 */
function placeCampuses(
  count: number,
  obstacles: Obstacle[],
  preferenceFor: (index: number) => { angle: number, radius: number } = (index) => ({ angle: educationAngle(index, count), radius: EDUCATION_RADIUS }),
): CampusPlacement[] {
  const placed: CampusPlacement[] = [];
  const blockers = [...obstacles];
  for (let i = 0; i < count; i++) {
    const { angle: preferred, radius: preferredRadius } = preferenceFor(i);
    const candidates: { angle: number, radius: number, cost: number }[] = [];
    for (let radius = 26; radius + CAMPUS_FOOTPRINT <= INSTITUTION_MAX_RADIUS; radius += 1) {
      for (let step = 0; step < 72; step++) {
        const angle = preferred + (step % 2 === 0 ? 1 : -1) * Math.ceil(step / 2) * (Math.PI / 36);
        let delta = Math.abs(angle - preferred) % (Math.PI * 2);
        if (delta > Math.PI) delta = Math.PI * 2 - delta;
        candidates.push({ angle, radius, cost: delta * radius + Math.abs(radius - preferredRadius) * 1.5 });
      }
    }
    candidates.sort((a, b) => a.cost - b.cost);
    const fits = ({ angle, radius }: { angle: number, radius: number }) => {
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      return blockers.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + CAMPUS_FOOTPRINT + 1.5);
    };
    const choice = candidates.find(fits) ?? { angle: preferred, radius: preferredRadius };
    const x = Math.sin(choice.angle) * choice.radius;
    const z = Math.cos(choice.angle) * choice.radius;
    placed.push({ x, z, angle: choice.angle });
    blockers.push({ x, z, r: CAMPUS_FOOTPRINT });
  }
  return placed;
}

function normalizeTechnology(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

// ==========================================
// HERO SCENE ELEMENTS
// ==========================================

// Deterministic PRNG so the skyline is identical on every visit (no layout jumps).
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKYLINE_WEEKS = 52;

interface SkylineBuilding {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotationY: number;
  /** 0..1 - drives how many windows are lit */
  activity: number;
  /** 1 for the GitHub ring, 0 for filler towers */
  kind: number;
  seed: number;
}

/** Builds the full city skyline: 52 GitHub weeks in a ring plus filler towers. */
function buildSkyline(weeks: number[] | null, avoid: Obstacle[] = [], clusters: { x: number, z: number }[] = []): SkylineBuilding[] {
  const random = mulberry32(1337);
  const buildings: SkylineBuilding[] = [];
  const max = weeks ? Math.max(1, ...weeks) : 1;

  for (let i = 0; i < SKYLINE_WEEKS; i++) {
    // Newest week sits at the back-centre of the city, facing the default camera.
    const angle = Math.PI - ((SKYLINE_WEEKS - 1 - i) / SKYLINE_WEEKS) * Math.PI * 2;
    const value = weeks ? weeks[i] ?? 0 : 0;
    const normalized = weeks ? Math.sqrt(value / max) : 0.25 + random() * 0.45;
    if (!weeks) random();
    buildings.push({
      x: Math.sin(angle) * SKYLINE_RADIUS,
      z: Math.cos(angle) * SKYLINE_RADIUS,
      width: 3,
      depth: 3,
      height: 4 + normalized * 22,
      rotationY: angle,
      activity: weeks ? (value === 0 ? 0.05 : 0.25 + normalized * 0.75) : normalized,
      kind: 1,
      seed: random(),
    });
  }

  // Inner district towers, kept clear of the project landmarks, companies and the railway.
  const fillerFits = (x: number, z: number, size: number) => {
    const r = Math.hypot(x, z);
    if (r < 9.5 || Math.abs(r - SERVICE_LANE_RADIUS) < 1.2 + size) return false;
    return avoid.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + size + 0.8)
      && buildings.every((b) => b.kind === 1 || Math.hypot(b.x - x, b.z - z) >= Math.max(b.width, b.depth) / 2 + size + 0.4);
  };
  const pushFiller = (x: number, z: number, width: number, depth: number, height: number) => buildings.push({
    x, z, width, depth, height,
    rotationY: 0,
    activity: 0.2 + random() * 0.4,
    kind: 0,
    seed: random(),
  });
  for (let i = 0; i < 7; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 11 + random() * 7;
    const width = 1.5 + random();
    const depth = 1.5 + random();
    const height = 3 + random() * 9;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    if (fillerFits(x, z, Math.max(width, depth) / 2)) pushFiller(x, z, width, depth, height);
  }

  // Financial district: a dense cluster of towers around each finance landmark.
  for (const cluster of clusters) {
    for (let i = 0; i < 6; i++) {
      // Spread around the back half of the landmark (away from the centre) so its front stays visible.
      const outward = Math.atan2(cluster.x, cluster.z);
      const angle = outward + (random() - 0.5) * Math.PI * 1.3;
      const distance = 4.8 + random() * 3;
      const width = 1.1 + random() * 0.8;
      const height = 4 + random() * 6;
      const x = cluster.x + Math.sin(angle) * distance;
      const z = cluster.z + Math.cos(angle) * distance;
      if (fillerFits(x, z, width / 2 + 0.1)) pushFiller(x, z, width, width, height);
    }
  }

  // Low outer belt behind the GitHub ring for depth.
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + random() * 0.15;
    const radius = SKYLINE_RADIUS + 8 + random() * 8;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    const width = 2.5 + random() * 2;
    const depth = 2.5 + random() * 2;
    const height = 6 + random() * 12;
    const activity = 0.1 + random() * 0.3;
    const seed = random();
    // Leave the corner power yards open.
    if (!avoid.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + Math.max(width, depth) / 2 + 0.8)) continue;
    buildings.push({ x, z, width, depth, height, rotationY: angle, activity, kind: 0, seed });
  }

  return buildings;
}

const buildingVertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute float aActivity;
  attribute float aKind;
  attribute float aSeed;
  varying vec3 vScaled;
  varying vec3 vObjNormal;
  varying vec3 vWorldNormal;
  varying float vActivity;
  varying float vKind;
  varying float vSeed;
  varying float vHalfHeight;

  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 scale = vec3(1.0);
    vec3 worldNormal = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      scale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      worldNormal = mat3(instanceMatrix) * normal;
    #endif
    vScaled = position * scale;          // object space, in world units
    vObjNormal = normal;
    vWorldNormal = normalize(mat3(modelMatrix) * worldNormal);
    vActivity = aActivity;
    vKind = aKind;
    vSeed = aSeed;
    vHalfHeight = scale.y * 0.5;

    vec4 mvPosition = viewMatrix * modelMatrix * local;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const buildingFragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uTime;
  varying vec3 vScaled;
  varying vec3 vObjNormal;
  varying vec3 vWorldNormal;
  varying float vActivity;
  varying float vKind;
  varying float vSeed;
  varying float vHalfHeight;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    // Cheap fake lighting - no scene lights needed.
    float shade = 0.55 + 0.45 * max(dot(vWorldNormal, normalize(vec3(0.35, 0.8, 0.45))), 0.0);
    vec3 color = vec3(0.003, 0.004, 0.011) * shade;

    // GitHub ring gets contribution-green roof trims; fillers get faint cyan.
    vec3 trim = mix(vec3(0.0, 0.55, 0.65), mix(vec3(0.05, 0.27, 0.16), vec3(0.22, 0.83, 0.33), vActivity), vKind);

    if (vObjNormal.y > 0.5) {
      // Snow-covered roof with soft drift variation.
      float drift = hash21(floor(vScaled.xz * 2.5) + vSeed * 13.0);
      color = vec3(0.26, 0.29, 0.35) * (0.85 + 0.25 * drift) + trim * 0.04;
    } else if (vObjNormal.y > -0.5) {
      float u = abs(vObjNormal.z) > 0.5 ? vScaled.x : vScaled.z;
      float v = vScaled.y + vHalfHeight;           // 0 at street level
      vec2 grid = vec2(u, v) / vec2(0.62, 0.95);
      vec2 cell = floor(grid);
      vec2 f = fract(grid);
      float window = step(0.22, f.x) * step(f.x, 0.78) * step(0.28, f.y) * step(f.y, 0.72);
      window *= step(1.0, v) * step(v, vHalfHeight * 2.0 - 0.6);   // keep lobby + roof clear

      float faceId = vObjNormal.x * 3.0 + vObjNormal.z * 7.0;
      float r = hash21(cell + vec2(vSeed * 97.0 + faceId, vSeed * 31.0));
      float lit = step(1.0 - (0.08 + vActivity * 0.55), r);

      // A few windows switch on/off every couple of seconds.
      float flicker = hash21(cell + floor(uTime * 0.35 + r * 17.0));
      lit *= step(0.05, flicker);

      float tint = hash21(cell * 1.7 + vSeed);
      vec3 windowColor = tint < 0.62 ? vec3(1.0, 0.78, 0.5)
                       : tint < 0.84 ? vec3(0.0, 0.85, 1.0)
                       : vec3(1.0, 0.1, 0.45);
      // When windows shrink below ~1px, blend to their average glow instead of shimmering noise.
      float detail = clamp(1.6 - max(fwidth(grid.x), fwidth(grid.y)) * 2.2, 0.0, 1.0);
      float facade = step(1.0, v) * step(v, vHalfHeight * 2.0 - 0.6);
      vec3 sharp = windowColor * window * lit * (0.35 + 0.45 * r);
      vec3 averaged = vec3(0.55, 0.5, 0.5) * facade * (0.08 + vActivity * 0.55) * 0.18;
      color += mix(averaged, sharp, detail);

      // Snow on the window ledges.
      float ledge = step(0.22, f.x) * step(f.x, 0.78) * step(0.18, f.y) * step(f.y, 0.28) * step(1.0, v) * step(v, vHalfHeight * 2.0 - 0.6);
      color = mix(color, vec3(0.2, 0.22, 0.27), ledge * detail * 0.85);

      // Neon trim line along the roof edge, under a lip of snow.
      float top = vHalfHeight * 2.0;
      float rim = smoothstep(top - 0.18, top - 0.04, v);
      color += trim * rim * (0.35 + 0.35 * vKind);
      float snowLip = smoothstep(top - 0.12 - 0.08 * hash21(vec2(floor(u * 3.0), vSeed)), top - 0.04, v);
      color = mix(color, vec3(0.28, 0.31, 0.37), snowLip);

      // Christmas string lights draped just below the roof.
      float spacing = 0.45;
      float bulbIndex = floor(u / spacing);
      float sag = sin(fract(u / 2.7) * 3.14159) * 0.25;
      vec2 bulbOffset = vec2((fract(u / spacing) - 0.5) * spacing, v - (top - 0.4 - sag));
      float bulb = smoothstep(0.1, 0.04, length(bulbOffset));
      float wire = (1.0 - smoothstep(0.0, 0.012, abs(bulbOffset.y))) * 0.25;
      float pick = mod(bulbIndex + floor(vSeed * 7.0), 4.0);
      vec3 bulbColor = pick < 1.0 ? vec3(1.0, 0.12, 0.18)
                     : pick < 2.0 ? vec3(0.1, 1.0, 0.35)
                     : pick < 3.0 ? vec3(1.0, 0.78, 0.2)
                     : vec3(0.3, 0.6, 1.0);
      float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + bulbIndex * 1.9 + vSeed * 40.0);
      float lightsOn = step(0.0, top - 2.5); // skip tiny huts
      // Far away the bulbs merge into a soft festive glow band instead of shimmering.
      float bulbDetail = clamp(1.4 - fwidth(u / spacing) * 1.5, 0.0, 1.0);
      float band = 1.0 - smoothstep(0.08, 0.22, abs(bulbOffset.y));
      vec3 farGlow = mix(vec3(1.0, 0.2, 0.25), vec3(0.2, 1.0, 0.4), step(0.5, fract(u / 1.8))) * band * 0.9;
      color += mix(farGlow, bulbColor * bulb * twinkle * 1.6 + vec3(0.05) * wire, bulbDetail) * lightsOn;
    }

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function CityGrid({ buildings, reducedMotion }: { buildings: SkylineBuilding[], reducedMotion: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
    vertexShader: buildingVertexShader,
    fragmentShader: buildingFragmentShader,
    fog: true,
  }), []);

  const attributes = useMemo(() => ({
    activity: new Float32Array(buildings.map((b) => b.activity)),
    kind: new Float32Array(buildings.map((b) => b.kind)),
    seed: new Float32Array(buildings.map((b) => b.seed)),
  }), [buildings]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    buildings.forEach((b, i) => {
      dummy.position.set(b.x, b.height / 2, b.z);
      dummy.rotation.set(0, b.rotationY, 0);
      dummy.scale.set(b.width, b.height, b.depth);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [buildings]);

  useEffect(() => () => material.dispose(), [material]);

  useFrame((state) => {
    if (!reducedMotion) material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <instancedMesh key={buildings.length} ref={meshRef} args={[undefined, undefined, buildings.length]} material={material}>
      <boxGeometry args={[1, 1, 1]}>
        <instancedBufferAttribute attach="attributes-aActivity" args={[attributes.activity, 1]} />
        <instancedBufferAttribute attach="attributes-aKind" args={[attributes.kind, 1]} />
        <instancedBufferAttribute attach="attributes-aSeed" args={[attributes.seed, 1]} />
      </boxGeometry>
    </instancedMesh>
  );
}

// ==========================================
// HOLOGRAPHIC BILLBOARDS
// ==========================================

const billboardVertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const billboardFragmentShader = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uScale;
  uniform float uSpeed;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    vec2 uv = vec2(vUv.x * uScale + uTime * uSpeed, vUv.y);
    float text = texture2D(uMap, uv).a;
    float scan = 0.78 + 0.22 * sin(vUv.y * 140.0 - uTime * 6.0);
    // Occasional glitch dropout, like a cheap hologram.
    float glitch = step(0.985, fract(sin(floor(uTime * 8.0) + uSeed) * 43758.5453));
    float flicker = 1.0 - glitch * 0.6;
    float border = 1.0 - step(0.012, vUv.x) * step(vUv.x, 0.988) * step(0.05, vUv.y) * step(vUv.y, 0.95);

    vec3 color = uColor * (text * 1.25 + 0.06 + border * 0.9) * scan * flicker;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function createMarqueeTexture(text: string) {
  const height = 128;
  const font = '700 76px "JetBrains Mono", "Fira Code", Consolas, monospace';
  const segment = `${text}   ///   `;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(segment).width);
  canvas.height = height;
  context.font = font; // resizing a canvas resets its state
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(segment, 0, height / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return { texture, aspect: canvas.width / height };
}

function HoloBillboard({ text, color, position, rotationY, width = 15, height = 3, speed = 0.06, seed = 0, reducedMotion }: {
  text: string; color: string; position: [number, number, number]; rotationY: number;
  width?: number; height?: number; speed?: number; seed?: number; reducedMotion: boolean;
}) {
  const { material, texture } = useMemo(() => {
    const { texture, aspect } = createMarqueeTexture(text);
    const material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uMap: { value: null },
        uColor: { value: new THREE.Color(color) },
        uTime: { value: 0 },
        uScale: { value: (width / height) / aspect },
        uSpeed: { value: speed },
        uSeed: { value: seed },
      }]),
      vertexShader: billboardVertexShader,
      fragmentShader: billboardFragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
    });
    material.uniforms.uMap.value = texture;
    return { material, texture };
  }, [text, color, width, height, speed, seed]);

  useEffect(() => () => { material.dispose(); texture.dispose(); }, [material, texture]);

  useFrame((state) => {
    if (!reducedMotion) material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Support struts down to the roof */}
      <mesh position={[-width * 0.3, -height * 0.5 - 0.6, -0.15]}>
        <boxGeometry args={[0.15, 1.4, 0.15]} />
        <meshBasicMaterial color="#111118" />
      </mesh>
      <mesh position={[width * 0.3, -height * 0.5 - 0.6, -0.15]}>
        <boxGeometry args={[0.15, 1.4, 0.15]} />
        <meshBasicMaterial color="#111118" />
      </mesh>
      {/* Dark backing so the sign reads as a solid panel from behind */}
      <mesh position={[0, 0, -0.12]}>
        <boxGeometry args={[width + 0.3, height + 0.3, 0.15]} />
        <meshBasicMaterial color="#05050a" />
      </mesh>
      <mesh material={material}>
        <planeGeometry args={[width, height]} />
      </mesh>
    </group>
  );
}

// ==========================================
// DATA FLOW (skill -> project packets)
// ==========================================

interface DataRoute {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
}

const PACKETS_PER_ROUTE = 6;

function DataFlowRoutes({ routes, reducedMotion }: { routes: DataRoute[], reducedMotion: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const curves = useMemo(() => routes.map((route) => {
    const start = new THREE.Vector3(route.from[0], 1.4, route.from[2]);
    const end = new THREE.Vector3(route.to[0], 4.2, route.to[2]);
    const mid = start.clone().lerp(end, 0.5);
    mid.y = 9 + start.distanceTo(end) * 0.18;
    return new THREE.QuadraticBezierCurve3(start, mid, end);
  }), [routes]);

  const linePoints = useMemo(() => curves.map((curve) => curve.getPoints(40)), [curves]);
  const count = curves.length * PACKETS_PER_ROUTE;

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const color = new THREE.Color();
    routes.forEach((route, r) => {
      color.set(route.color);
      for (let k = 0; k < PACKETS_PER_ROUTE; k++) mesh.setColorAt(r * PACKETS_PER_ROUTE + k, color);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [routes]);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const time = reducedMotion ? 0 : state.clock.elapsedTime;
    curves.forEach((curve, r) => {
      for (let k = 0; k < PACKETS_PER_ROUTE; k++) {
        const t = (time * 0.32 + k / PACKETS_PER_ROUTE) % 1;
        curve.getPoint(t, dummy.position);
        dummy.scale.setScalar(0.35 + Math.sin(t * Math.PI) * 0.75);
        dummy.updateMatrix();
        mesh.setMatrixAt(r * PACKETS_PER_ROUTE + k, dummy.matrix);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  if (routes.length === 0) return null;

  return (
    <group>
      {linePoints.map((points, i) => (
        <Line key={i} points={points} color={routes[i].color} lineWidth={1.5} transparent opacity={0.45} />
      ))}
      <instancedMesh key={count} ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <sphereGeometry args={[0.22, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function GroundGrid() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
      <planeGeometry args={[180, 180, 180, 180]} />
      <meshBasicMaterial color="#00f3ff" wireframe transparent opacity={0.08} />
    </mesh>
  );
}

interface CareerStop {
  x: number;
  z: number;
  stopX: number;
  stopZ: number;
}

interface CompanyTownStop extends CareerStop {
  exp: ExperienceEntry;
}

function routeSidePoints(route: THREE.CatmullRomCurve3, offset: number) {
  return Array.from({ length: 161 }, (_, index) => {
    const progress = index / 160;
    const point = route.getPointAt(progress);
    const tangent = route.getTangentAt(progress);
    return [point.x + tangent.z * offset, 0.12, point.z - tangent.x * offset] as [number, number, number];
  });
}

function CareerRailway({ route, stops, stopProgresses }: { route: THREE.CatmullRomCurve3; stops: CareerStop[]; stopProgresses: number[] }) {
  const centerLine = useMemo(
    () => route.getPoints(160).map((point) => [point.x, 0.065, point.z] as [number, number, number]),
    [route],
  );
  const rails = useMemo(() => [-0.7, 0.7].map((offset) => routeSidePoints(route, offset)), [route]);

  return (
    <group>
      {/* One closed loop through town, calling at every company. */}
      <Line points={centerLine} color="#070912" lineWidth={10} />
      {rails.map((points, index) => (
        <Line key={index} points={points} color="#00f3ff" lineWidth={1.6} transparent opacity={0.78} />
      ))}

      {/* Each company has a stop beside the through-road and a short access path. */}
      {stops.map((stop, index) => {
        const color = COLORS[index % COLORS.length];
        const progress = stopProgresses[index] ?? 0;
        const trackPoint = route.getPointAt(progress);
        const tangent = route.getTangentAt(progress);
        const towardCompany = new THREE.Vector3(stop.x - trackPoint.x, 0, stop.z - trackPoint.z).normalize();
        const platformX = trackPoint.x + towardCompany.x * 1.75;
        const platformZ = trackPoint.z + towardCompany.z * 1.75;
        const rotationY = Math.atan2(tangent.x, tangent.z) - Math.PI / 2;
        return (
          <group key={index}>
            <Line
              points={[[stop.x, 0.055, stop.z], [platformX, 0.055, platformZ]]}
              color={color}
              lineWidth={1.2}
              transparent
              opacity={0.42}
            />
            <mesh position={[platformX, 0.16, platformZ]} rotation={[0, rotationY, 0]}>
              <boxGeometry args={[4.2, 0.24, 1.55]} />
              <meshStandardMaterial color="#0b0d16" emissive={color} emissiveIntensity={0.16} metalness={0.8} roughness={0.3} />
              <ThinEdges color={color} opacity={0.8} transparent />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function TrainWheel({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0.28, z]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.34, 0.34, 0.18, 16]} />
        <meshStandardMaterial color="#050509" metalness={0.95} roughness={0.2} />
      </mesh>
      <mesh position={[x > 0 ? 0.1 : -0.1, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.23, 0.045, 6, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

function CyberTrain({ route, progressRef, directionRef, activeColor }: {
  route: THREE.CatmullRomCurve3;
  progressRef: MutableRefObject<number>;
  directionRef: MutableRefObject<number>;
  activeColor: string;
}) {
  const trainRef = useRef<THREE.Group>(null);
  const carSpacing = 3.65;
  const routeLength = Math.max(1, route.getLength());
  const position = useMemo(() => new THREE.Vector3(), []);
  const tangent = useMemo(() => new THREE.Vector3(), []);

  // Every carriage samples the same loop, trailing behind in the travel direction.
  useFrame(() => {
    if (trainRef.current) {
      trainRef.current.children.forEach((car, index) => {
        const progress = wrapProgress(progressRef.current - directionRef.current * (index * carSpacing) / routeLength);
        route.getPointAt(progress, position);
        route.getTangentAt(progress, tangent).multiplyScalar(directionRef.current);
        car.position.set(position.x, 0.22, position.z);
        car.lookAt(position.x + tangent.x, 0.22, position.z + tangent.z);
      });
    }
  });

  return (
    <group ref={trainRef}>
      {/* Locomotive (Index 0) */}
      <group>
        <mesh position={[0, 0.78, 0]}>
          <boxGeometry args={[1.95, 1.55, 3.35]} />
          <meshStandardMaterial color="#1a1a24" metalness={0.9} roughness={0.1} />
          <ThinEdges color={activeColor} opacity={0.5} transparent />
        </mesh>
        <mesh position={[0, 1.72, -0.35]}>
          <boxGeometry args={[1.68, 0.55, 1.8]} />
          <meshStandardMaterial color="#0a0b12" emissive={activeColor} emissiveIntensity={0.12} metalness={0.85} roughness={0.16} />
        </mesh>
        <mesh position={[0, 0.82, 1.685]}>
          <planeGeometry args={[1.25, 0.58]} />
          <meshBasicMaterial color={activeColor} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.66, 0.58]}>
          <boxGeometry args={[1.45, 0.46, 0.72]} />
          <meshStandardMaterial color="#03050a" emissive="#10283a" emissiveIntensity={0.5} roughness={0.05} />
        </mesh>
        <mesh position={[0, 1.12, -1.7]}>
          <boxGeometry args={[1.55, 0.12, 0.55]} />
          <meshBasicMaterial color={activeColor} transparent opacity={0.85} toneMapped={false} />
        </mesh>
        {[-0.86, 0.86].flatMap((x) => [-1.05, 1.05].map((z) => <TrainWheel key={`${x}-${z}`} x={x} z={z} color={activeColor} />))}
        <pointLight position={[0, 1.05, 2.15]} color={activeColor} intensity={3} distance={18} />
      </group>

      {/* Trailing Cars (Indices 1 to 5) */}
      {[1, 2, 3, 4, 5].map((i) => (
        <group key={i}>
          <mesh position={[0, 0.76, 0]}>
            <boxGeometry args={[1.9, 1.5, 3.1]} />
            <meshStandardMaterial color="#111115" metalness={0.8} roughness={0.2} />
            <ThinEdges color={activeColor} opacity={0.36} transparent />
          </mesh>
          <mesh position={[0, 1.56, 0]}>
            <boxGeometry args={[1.72, 0.12, 2.75]} />
            <meshBasicMaterial color={activeColor} transparent opacity={0.58} toneMapped={false} />
          </mesh>
          {[-0.956, 0.956].map((x) => (
            <group key={x} position={[x, 0.95, 0]} rotation={[0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
              <mesh>
                <planeGeometry args={[2.45, 0.58]} />
                <meshStandardMaterial color="#071725" emissive={activeColor} emissiveIntensity={0.28} />
              </mesh>
              {[-0.82, 0, 0.82].map((windowX) => (
                <mesh key={windowX} position={[windowX, 0, 0.012]}>
                  <planeGeometry args={[0.56, 0.38]} />
                  <meshBasicMaterial color={activeColor} transparent opacity={0.5} toneMapped={false} />
                </mesh>
              ))}
            </group>
          ))}
          {[-0.84, 0.84].flatMap((x) => [-1.02, 1.02].map((z) => <TrainWheel key={`${x}-${z}`} x={x} z={z} color={activeColor} />))}
        </group>
      ))}
    </group>
  );
}

// ==========================================
// PROJECTS & OTHERS
// ==========================================

function ProjectLabel({ project, color, labelY = 6 }: any) {
  return (
    <Billboard position={[0, labelY, 0]}>
      <Text
        fontSize={0.5}
        maxWidth={9}
        textAlign="center"
        color="#ffffff"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.05}
        outlineColor={color}
      >
        {project.title}
      </Text>
    </Billboard>
  );
}

// ==========================================
// POWER GRID (SKILLS)
// ==========================================

function SkillHUD({ skill, color, onSelect }: any) {
  return (
    <Html distanceFactor={12} position={[1, 2, 0]} center zIndexRange={[100, 0]}>
      <div className="bg-black/90 border shadow-lg p-4 rounded-lg w-64 font-mono backdrop-blur-md pointer-events-auto" style={{ borderColor: color, boxShadow: `0 0 20px ${color}66` }}>
        <button onClick={(e) => { e.stopPropagation(); onSelect(null); }} className="absolute top-2 right-2 text-gray-400 hover:text-white"><X size={16} /></button>
        <div className="text-[9px] text-white/50 tracking-[0.2em] uppercase mb-1">MODULE // {skill.category}</div>
        <h3 className="text-lg font-bold text-white tracking-widest uppercase mb-3">{skill.name}</h3>
        <div className="bg-white/5 p-2 rounded flex justify-between items-center border border-white/5">
          <div>
            <div className="text-[8px] text-white/40 mb-1">PROFICIENCY</div>
            <div className="text-white text-xs font-bold uppercase">{skill.level || 'Intermediate'}</div>
          </div>
          <div className="flex gap-1">
            {[...Array(4)].map((_, i) => {
              const levels = ['poor', 'intermediate', 'excellent', 'expert'];
              const currentLevelIndex = levels.indexOf((skill.level || 'intermediate').toLowerCase());
              const isActive = i <= currentLevelIndex;
              return <div key={i} className={`w-3 h-1 rounded-sm ${isActive ? '' : 'opacity-20'}`} style={{ backgroundColor: isActive ? color : '#ffffff' }} />;
            })}
          </div>
        </div>
      </div>
    </Html>
  );
}

function SubStation({ position, color, skill, onSelect, isSelected }: any) {
  const [hovered, setHovered] = useState(false);
  const handleClick = (e: any) => {
    e.stopPropagation();
    onSelect(isSelected ? null : skill);
  };
  return (
    <group position={position}>
      <mesh onClick={handleClick} onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }} position={[0, 0.5, 0]}>
        <boxGeometry args={[1.5, 1, 1.5]} />
        <meshStandardMaterial color="#111" metalness={0.8} roughness={0.3} />
        <ThinEdges color={hovered || isSelected ? '#ffffff' : color} transparent opacity={0.6} />
      </mesh>
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshBasicMaterial color={color} transparent opacity={hovered || isSelected ? 1 : 0.4} />
      </mesh>
      {!isSelected && (
        <Text position={[0, 2, 0]} fontSize={0.4} color={hovered ? '#ffffff' : '#aaaaaa'} anchorX="center" anchorY="bottom">
          {skill.name}
        </Text>
      )}
      {isSelected && <SkillHUD skill={skill} color={color} onSelect={onSelect} />}
    </group>
  );
}

function PowerStation({ position, color, category, robotsCount = 3, subStations = [], onSelect, onSelectSkill, isSelected }: any) {
  const coreRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);
  useFrame((state) => {
    if (coreRef.current) {
      coreRef.current.rotation.y = state.clock.elapsedTime * 0.5;
    }
  });
  return (
    <group 
      position={position}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
      onClick={(e) => { e.stopPropagation(); onSelect(isSelected ? null : category); }}
    >
      <mesh position={[0, 1.5, 0]}>
        <cylinderGeometry args={[2.5, 3.5, 3, 8]} />
        <meshStandardMaterial color="#0a0a0f" metalness={0.9} roughness={0.2} wireframe={isSelected} />
        <ThinEdges color={hovered || isSelected ? '#ffffff' : color} opacity={0.5} transparent />
      </mesh>
      <mesh ref={coreRef} position={[0, 4, 0]}>
        <cylinderGeometry args={[1, 1, 2, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 4, 0]}>
        <cylinderGeometry args={[1.5, 1.5, 2.5, 8]} />
        <meshStandardMaterial color="#222" wireframe transparent opacity={0.5} />
      </mesh>
      {!isSelected && (
        <Text position={[0, 6.5, 0]} fontSize={0.8} color={hovered ? '#ffffff' : color} anchorX="center" anchorY="bottom" outlineWidth={0.04} outlineColor="#000">
          {category.toUpperCase()}
        </Text>
      )}
      {Array.from({ length: robotsCount }).map((_, i) => (
        <WorkerRobot key={i} color={color} phase={(Math.PI * 2 / robotsCount) * i} walking patrolRadius={4.5} />
      ))}
      
      {isSelected && (
        <Html distanceFactor={15} position={[0, 8, 0]} center zIndexRange={[100, 0]}>
          <div className="bg-black/90 border shadow-lg p-5 rounded-lg w-72 font-mono backdrop-blur-md pointer-events-auto relative" style={{ borderColor: color, boxShadow: `0 0 20px ${color}66` }}>
            <button onClick={(e) => { e.stopPropagation(); onSelect(null); }} className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors">
              <X size={20} />
            </button>
            <div className="text-[10px] text-white/50 tracking-[0.2em] uppercase mb-1">MAIN POWERSTATION</div>
            <h3 className="text-xl font-bold text-white tracking-widest uppercase mb-4 pr-6">{category}</h3>
            
            {subStations.length > 0 && (
              <div className="mb-2">
                <div className="text-[10px] text-gray-500 mb-1">CONNECTED PLANTS</div>
                <div className="flex flex-wrap gap-1.5">
                  {subStations.map((sub: any) => (
                    <button 
                      key={sub.skill.id} 
                      onClick={(e) => { e.stopPropagation(); if(onSelectSkill) onSelectSkill(sub.skill); }}
                      className="text-[10px] bg-white/5 border px-1.5 py-0.5 rounded text-gray-300 hover:bg-white/20 transition-colors cursor-pointer" 
                      style={{ borderColor: `${color}33` }}
                    >
                      {sub.skill.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

function PowerGridLine({ start, end, color, isActive = false }: { start: [number, number, number], end: [number, number, number], color: string, isActive?: boolean }) {
  const points = useMemo(() => [
    new THREE.Vector3(...start),
    new THREE.Vector3(start[0], start[1], end[2]),
    new THREE.Vector3(end[0], start[1], end[2]),
    new THREE.Vector3(...end)
  ], [start, end]);
  const lineRef = useRef<any>(null);
  useFrame((_, delta) => {
    if (lineRef.current?.material) {
      lineRef.current.material.dashOffset -= delta;
    }
  });
  return <Line ref={lineRef} points={points} color={isActive ? '#ffffff' : color} lineWidth={isActive ? 4 : 2} opacity={isActive ? 1 : 0.3} transparent dashed dashSize={0.5} gapSize={0.5} />;
}

function HoverCar({ speed = 0.4, color = "#00f3ff", radiusX = 16, radiusZ = 12, yOffset = 4, reverse = false, phase = 0 }) {
  const carRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (carRef.current) {
      let t = state.clock.elapsedTime * speed + phase;
      if (reverse) t = -t;
      const x = Math.sin(t) * radiusX;
      const z = Math.sin(t * 2) * radiusZ;
      const y = yOffset + Math.sin(state.clock.elapsedTime * 5 + phase) * 0.5;
      const nextT = t + (reverse ? -0.05 : 0.05);
      const nextX = Math.sin(nextT) * radiusX;
      const nextZ = Math.sin(nextT * 2) * radiusZ;
      const nextY = yOffset + Math.sin((state.clock.elapsedTime + 0.05) * 5 + phase) * 0.5;
      carRef.current.position.set(x, y, z);
      carRef.current.lookAt(nextX, nextY, nextZ);
    }
  });
  return (
    <group ref={carRef}>
      <mesh position={[0, 0, 0]}><boxGeometry args={[0.8, 0.3, 1.8]} /><meshStandardMaterial color="#111111" metalness={0.9} roughness={0.1} /></mesh>
      <mesh position={[0, 0.25, 0.2]}><boxGeometry args={[0.6, 0.2, 0.8]} /><meshStandardMaterial color="#000000" metalness={1} roughness={0} /></mesh>
      <mesh position={[-0.3, 0, 0.91]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color="#ffffff" /></mesh>
      <mesh position={[0.3, 0, 0.91]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color="#ffffff" /></mesh>
      <mesh position={[-0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0, 0, -1.1]}><sphereGeometry args={[0.25, 16, 16]} /><meshBasicMaterial color={color} transparent opacity={0.8} /></mesh>
    </group>
  );
}

const CLOCK_TEXTURE_SIZE = 512; // drawing units; the canvas itself is rendered at 2x for close-ups
const CLOCK_TEXTURE_SCALE = 2;
const HOME_TIME_ZONE = 'Asia/Colombo';

function drawClockFace(context: CanvasRenderingContext2D, accent: string) {
  const size = CLOCK_TEXTURE_SIZE;
  const center = size / 2;
  context.setTransform(CLOCK_TEXTURE_SCALE, 0, 0, CLOCK_TEXTURE_SCALE, 0, 0);
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  context.clearRect(0, 0, size, size);

  // Face
  const gradient = context.createRadialGradient(center, center, 20, center, center, center);
  gradient.addColorStop(0, '#0b1020');
  gradient.addColorStop(1, '#03040a');
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(center, center, center - 14, 0, Math.PI * 2);
  context.fill();

  // Neon ring
  context.shadowColor = accent;
  context.shadowBlur = 24;
  context.strokeStyle = accent;
  context.lineWidth = 10;
  context.beginPath();
  context.arc(center, center, center - 20, 0, Math.PI * 2);
  context.stroke();

  // Ticks
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2;
    const isHour = i % 5 === 0;
    const outer = center - 36;
    const inner = outer - (isHour ? 30 : 12);
    context.lineWidth = isHour ? 7 : 2;
    context.strokeStyle = isHour ? '#ffffff' : `${accent}aa`;
    context.shadowBlur = isHour ? 12 : 0;
    context.beginPath();
    context.moveTo(center + Math.sin(angle) * inner, center - Math.cos(angle) * inner);
    context.lineTo(center + Math.sin(angle) * outer, center - Math.cos(angle) * outer);
    context.stroke();
  }

  // Digital readouts
  context.shadowBlur = 10;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = `${accent}cc`;
  context.font = '600 22px "JetBrains Mono", Consolas, monospace';
  context.fillText('YOUR LOCAL TIME', center, center - 112);
  context.fillStyle = '#ffffff';
  context.font = '700 46px "JetBrains Mono", Consolas, monospace';
  const pad = (value: number) => String(value).padStart(2, '0');
  context.fillText(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`, center, center + 92);
  const colombo = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: HOME_TIME_ZONE }).format(now);
  context.fillStyle = `${accent}cc`;
  context.font = '600 22px "JetBrains Mono", Consolas, monospace';
  context.fillText(`COLOMBO, LK  ${colombo}`, center, center + 138);

  // Hands
  const drawHand = (angle: number, length: number, width: number, color: string) => {
    context.strokeStyle = color;
    context.shadowColor = color;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(center - Math.sin(angle) * 18, center + Math.cos(angle) * 18);
    context.lineTo(center + Math.sin(angle) * length, center - Math.cos(angle) * length);
    context.stroke();
  };
  drawHand(((hours % 12) + minutes / 60) / 12 * Math.PI * 2, 120, 13, '#ffffff');
  drawHand((minutes + seconds / 60) / 60 * Math.PI * 2, 175, 8, accent);
  drawHand(seconds / 60 * Math.PI * 2, 190, 3, '#ff0055');

  context.shadowBlur = 0;
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(center, center, 10, 0, Math.PI * 2);
  context.fill();
}

function ClockTower({ color = '#00f3ff', reducedMotion = false, isFocused = false, onSelect }: { color?: string, reducedMotion?: boolean, isFocused?: boolean, onSelect?: () => void }) {
  const [hovered, setHovered] = useState(false);
  const invalidate = useThree((state) => state.invalidate);
  const beaconRef = useRef<THREE.Mesh>(null);

  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CLOCK_TEXTURE_SIZE * CLOCK_TEXTURE_SCALE;
    canvas.height = CLOCK_TEXTURE_SIZE * CLOCK_TEXTURE_SCALE;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { canvas, texture };
  }, []);

  // Redraw the shared face texture once per second - 4 faces, one 2D draw.
  useEffect(() => {
    const context = canvas.getContext('2d');
    if (!context) return;
    const tick = () => {
      drawClockFace(context, color);
      texture.needsUpdate = true;
      invalidate();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [canvas, color, invalidate, texture]);

  useEffect(() => () => texture.dispose(), [texture]);

  useFrame((state) => {
    if (beaconRef.current && !reducedMotion) {
      beaconRef.current.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 3) * 0.25);
    }
  });

  const housingY = 13.3;
  const housingSize = 4.6;
  const faceOffset = housingSize / 2 + 0.02;
  const faces: { position: [number, number, number], rotation: [number, number, number] }[] = [
    { position: [0, housingY, faceOffset], rotation: [0, 0, 0] },
    { position: [faceOffset, housingY, 0], rotation: [0, Math.PI / 2, 0] },
    { position: [0, housingY, -faceOffset], rotation: [0, Math.PI, 0] },
    { position: [-faceOffset, housingY, 0], rotation: [0, -Math.PI / 2, 0] },
  ];

  const highlight = hovered || isFocused;
  return (
    <group
      onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(); } : undefined}
      onPointerOver={onSelect ? (event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onSelect ? () => { setHovered(false); document.body.style.cursor = ''; } : undefined}
    >
      {/* Plinth */}
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[4, 5, 2, 8]} />
        <meshStandardMaterial color="#0a0a0f" metalness={0.9} roughness={0.2} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[3, 4, 1, 8]} />
        <meshStandardMaterial color="#0a0a0f" metalness={0.9} roughness={0.2} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>

      {/* Shaft with neon corner strips */}
      <mesh position={[0, 7, 0]}>
        <boxGeometry args={[2.8, 8, 2.8]} />
        <meshStandardMaterial color="#0b0b14" metalness={0.8} roughness={0.3} />
        <ThinEdges color={color} opacity={0.35} transparent />
      </mesh>
      {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[sx * 1.42, 7, sz * 1.42]}>
          <boxGeometry args={[0.08, 8, 0.08]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}

      {/* Clock housing */}
      <mesh position={[0, housingY, 0]}>
        <boxGeometry args={[housingSize, housingSize, housingSize]} />
        <meshStandardMaterial color="#07070d" emissive={color} emissiveIntensity={highlight ? 0.06 : 0} metalness={0.9} roughness={0.2} />
        <ThinEdges color={highlight ? '#ffffff' : color} opacity={0.9} transparent />
      </mesh>
      {faces.map((face, i) => (
        <mesh key={i} position={face.position} rotation={face.rotation}>
          <planeGeometry args={[4.2, 4.2]} />
          <meshBasicMaterial map={texture} transparent toneMapped={false} />
        </mesh>
      ))}

      {/* Roof, spire and beacon */}
      <mesh position={[0, housingY + housingSize / 2 + 1.75, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[3.5, 3.5, 4]} />
        <meshStandardMaterial color="#0a0a12" metalness={0.9} roughness={0.2} />
        <ThinEdges color={color} opacity={0.8} transparent />
      </mesh>
      <mesh position={[0, housingY + housingSize / 2 + 4.6, 0]}>
        <cylinderGeometry args={[0.06, 0.06, 3, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh ref={beaconRef} position={[0, housingY + housingSize / 2 + 6.2, 0]}>
        <sphereGeometry args={[0.35, 12, 12]} />
        <meshBasicMaterial color="#ff0055" />
      </mesh>
      <pointLight position={[0, housingY, 0]} intensity={5} color={color} distance={40} decay={2} />
    </group>
  );
}

// ==========================================
// UNIFIED SCENE CONTROLLER
// ==========================================

function SceneController({ projects, experiences, skills, education, volunteer = [], focusedVolunteerId = null, communityFocused = false, onFocusVolunteer, selectedProjectId, onSelectProject, selectedSkillId, onSelectSkill, selectedStationCategory, onSelectStation, onActiveExpChange, focusedEducationIndex, focusedExperienceIndex, onFocusExperience, clockFocused = false, onFocusClock, quality, reducedMotion, skyline, profileName, courierPaused = false, courierSkip = 0, onCourierEvent }: any) {
  const controlsRef = useRef<CameraControls>(null);
  const lite = quality !== 'high';

  // Landmarks are memoised; hand them a select callback whose identity never changes.
  const selectProjectRef = useRef(onSelectProject);
  useEffect(() => { selectProjectRef.current = onSelectProject; }, [onSelectProject]);
  const selectProject = useCallback((project: unknown) => selectProjectRef.current(project), []);

  // Courier robot: which landmark it is parked at (lights it up), forwarded to the page.
  const [courierParkedId, setCourierParkedId] = useState<string | null>(null);
  // The camera only follows explicit selections; the courier lights up the landmark it scans but never moves the view.
  const focusedProjectId = selectedProjectId;
  const courierEventRef = useRef(onCourierEvent);
  useEffect(() => { courierEventRef.current = onCourierEvent; }, [onCourierEvent]);
  const handleCourierEvent = useCallback((event: CourierEvent) => {
    setCourierParkedId(event.phase === 'arrived' ? event.id : null);
    courierEventRef.current?.(event);
  }, []);
  
  const [currentIndex, setCurrentIndex] = useState(experiences.length > 0 ? 0 : -1);

  const activeColorIndex = Math.max(0, currentIndex) % COLORS.length;
  const activeColor = COLORS[activeColorIndex];

  // One open, wave-shaped line crossing the whole city from the south-west to the east.
  // It closes into a loop, so the train keeps going round.
  const careerLine = useMemo(() => new THREE.CatmullRomCurve3(
    CAREER_LINE_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0.08, z)),
    true,
    'centripetal',
    0.5,
  ), []);

  // Group skills by category for Power Stations. Each plant claims a corner of the town, in front
  // of the skyline ring, on the nearest spot clear of the railway, the workplaces and the university.
  const powerGrid = useMemo(() => {
    if (!skills || skills.length === 0) return [];
    const categories = ['Frontend', 'Backend', 'Database', 'Languages', 'DevOps', 'Tools'];
    const present = categories
      .map((cat, index) => ({ cat, index, catSkills: skills.filter((s: any) => s.category === cat) }))
      .filter((entry) => entry.catSkills.length > 0);

    const blockers: Obstacle[] = [
      { x: 0, z: 0, r: 9.5 },
      ...careerLine.getSpacedPoints(160).map((point) => ({ x: point.x, z: point.z, r: 1.6 })),
      ...COMPANY_LOTS.map((lot) => ({ x: lot.x, z: lot.z, r: COMPANY_FOOTPRINT })),
      { x: Math.sin(UNIVERSITY_ANGLE) * UNIVERSITY_RADIUS, z: Math.cos(UNIVERSITY_ANGLE) * UNIVERSITY_RADIUS, r: CAMPUS_FOOTPRINT },
    ];
    const fits = (x: number, z: number) => blockers.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + POWER_YARD_FOOTPRINT + 1);

    return present.map(({ cat, index, catSkills }, i) => {
      // The first four plants take one corner each; any extra plant sits beside whichever corner has room.
      const preferredAngles = i < POWER_CORNER_ANGLES.length
        ? [POWER_CORNER_ANGLES[i]]
        : POWER_CORNER_ANGLES.flatMap((angle) => [angle + 0.32, angle - 0.32]);
      let best: { x: number, z: number, cost: number } | null = null;
      for (const preferred of preferredAngles) {
        const px = Math.sin(preferred) * POWER_CORNER_RADIUS;
        const pz = Math.cos(preferred) * POWER_CORNER_RADIUS;
        for (let radius = POWER_MAX_RADIUS; radius >= 36; radius -= 1) {
          for (let offset = -0.7; offset <= 0.7; offset += 0.02) {
            const x = Math.sin(preferred + offset) * radius;
            const z = Math.cos(preferred + offset) * radius;
            const cost = Math.hypot(x - px, z - pz);
            if ((!best || cost < best.cost) && fits(x, z)) best = { x, z, cost };
          }
        }
      }
      const { x: psX, z: psZ } = best ?? { x: Math.sin(preferredAngles[0]) * POWER_CORNER_RADIUS, z: Math.cos(preferredAngles[0]) * POWER_CORNER_RADIUS };
      blockers.push({ x: psX, z: psZ, r: POWER_YARD_FOOTPRINT });

      // Skill sub-stations fan out on the plant's city side, facing the clock tower.
      const inward = Math.atan2(-psX, -psZ);
      const spread = Math.min(Math.PI * 1.1, 0.55 * Math.max(1, catSkills.length - 1));
      const subStations = catSkills.map((skill: any, sIdx: number) => {
        const t = catSkills.length === 1 ? 0 : sIdx / (catSkills.length - 1) - 0.5;
        const subAngle = inward + t * spread;
        return {
          skill,
          position: [psX + Math.sin(subAngle) * POWER_YARD_RADIUS, 0, psZ + Math.cos(subAngle) * POWER_YARD_RADIUS],
        };
      });

      return { category: cat, color: COLORS[index % COLORS.length], position: [psX, 0, psZ], subStations };
    });
  }, [careerLine, skills]);

  // Arc-length progress of the point on the line nearest to (x, z) — the train moves in arc length too.
  const progressOnLine = useCallback((x: number, z: number) => {
    let closestProgress = 0;
    let closestDistance = Infinity;
    for (let sample = 0; sample <= 600; sample++) {
      const point = careerLine.getPointAt(sample / 600);
      const distance = Math.hypot(point.x - x, point.z - z);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestProgress = sample / 600;
      }
    }
    return closestProgress;
  }, [careerLine]);

  // Workplaces get widely separated hand-picked lots; if there are more jobs than lots, they are
  // spread evenly along the line instead, beside it on whichever side has more room.
  const companyPositions = useMemo<CompanyTownStop[]>(() => {
    const count = experiences.length;
    if (count <= COMPANY_LOTS.length) {
      return experiences.map((exp: any, i: number) => {
        // With fewer jobs than lots, skip lots evenly so they stay as far apart as possible.
        const lot = COMPANY_LOTS[count === 1 ? 2 : Math.round((i * (COMPANY_LOTS.length - 1)) / (count - 1))];
        const station = careerLine.getPointAt(progressOnLine(lot.stopX, lot.stopZ));
        return { x: lot.x, z: lot.z, stopX: station.x, stopZ: station.z, exp };
      });
    }

    const blockers: Obstacle[] = [{ x: 0, z: 0, r: 9.5 }]; // clock tower plaza
    for (const station of powerGrid as any[]) {
      blockers.push({ x: station.position[0], z: station.position[2], r: POWER_YARD_FOOTPRINT });
      for (const sub of station.subStations) blockers.push({ x: sub.position[0], z: sub.position[2], r: 1.2 });
    }
    const trackSamples = careerLine.getSpacedPoints(160);

    const placed: CompanyTownStop[] = [];
    experiences.forEach((exp: any, i: number) => {
      const progress = (i + 0.5) / count;
      const point = careerLine.getPointAt(progress);
      const tangent = careerLine.getTangentAt(progress);
      let best: { x: number, z: number, clearance: number } | null = null;
      for (const side of [i % 2 === 0 ? 1 : -1, i % 2 === 0 ? -1 : 1]) {
        const x = point.x + tangent.z * side * COMPANY_TRACK_OFFSET;
        const z = point.z - tangent.x * side * COMPANY_TRACK_OFFSET;
        let clearance = Infinity;
        for (const o of blockers) clearance = Math.min(clearance, Math.hypot(o.x - x, o.z - z) - o.r - COMPANY_FOOTPRINT);
        for (const q of trackSamples) clearance = Math.min(clearance, Math.hypot(q.x - x, q.z - z) - COMPANY_FOOTPRINT - 0.9);
        for (const c of placed) clearance = Math.min(clearance, Math.hypot(c.x - x, c.z - z) - COMPANY_FOOTPRINT * 2);
        if (!best || clearance > best.clearance + 0.5) best = { x, z, clearance };
      }
      placed.push({ x: best!.x, z: best!.z, stopX: point.x, stopZ: point.z, exp });
    });
    return placed;
  }, [careerLine, experiences, powerGrid, progressOnLine]);

  const careerRoute = useMemo(() => ({
    route: careerLine,
    stopProgresses: companyPositions.map((company) => progressOnLine(company.stopX, company.stopZ)),
  }), [careerLine, companyPositions, progressOnLine]);

  const initialTrainProgress = careerRoute.stopProgresses[0] ?? 0;
  const trainProgressRef = useRef(initialTrainProgress);
  const trainDirectionRef = useRef(1);
  const stateRef = useRef({ targetIndex: 0, isMoving: false, waitTimer: 5, currentProgress: initialTrainProgress, direction: 1 });

  useEffect(() => {
    const progress = careerRoute.stopProgresses[0] ?? 0;
    trainProgressRef.current = progress;
    trainDirectionRef.current = 1;
    stateRef.current = { targetIndex: 0, isMoving: false, waitTimer: 5, currentProgress: progress, direction: 1 };
    setCurrentIndex(experiences.length > 0 ? 0 : -1);
  }, [careerRoute, experiences.length]);

  // Project landmarks: resolve each project's kit spec, then place it in its district.
  const landmarkSpecs = useMemo(() => {
    const specs: Record<string, LandmarkSpec> = {};
    projects.forEach((project: any) => { specs[project.id] = resolveLandmark(project); });
    return specs;
  }, [projects]);

  // Densely sampled footprint of the railway (and each station platform) that nothing may sit on.
  const railwayObstacles = useMemo<Obstacle[]>(() => {
    const samples = Math.ceil(careerRoute.route.getLength() / 1.5);
    const obstacles: Obstacle[] = careerRoute.route.getSpacedPoints(samples).map((point) => ({ x: point.x, z: point.z, r: 1.6 }));
    companyPositions.forEach((company) => {
      const length = Math.hypot(company.x - company.stopX, company.z - company.stopZ) || 1;
      obstacles.push({
        x: company.stopX + ((company.x - company.stopX) / length) * 1.75,
        z: company.stopZ + ((company.z - company.stopZ) / length) * 1.75,
        r: 2.2,
      });
    });
    return obstacles;
  }, [careerRoute, companyPositions]);

  // Shared ground obstacles for campuses and community hubs.
  const groundObstacles = useMemo<Obstacle[]>(() => {
    const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 9.5 }, ...railwayObstacles];
    for (const station of powerGrid as any[]) {
      obstacles.push({ x: station.position[0], z: station.position[2], r: POWER_YARD_FOOTPRINT });
      for (const sub of station.subStations) obstacles.push({ x: sub.position[0], z: sub.position[2], r: 1.2 });
    }
    for (const company of companyPositions) obstacles.push({ x: company.x, z: company.z, r: COMPANY_FOOTPRINT });
    return obstacles;
  }, [companyPositions, powerGrid, railwayObstacles]);

  // The university campus anchors the community hubs (they are university communities).
  const universityIndex = useMemo(
    () => Math.max(0, (education ?? []).findIndex((edu: any) => /univ|degree|bsc|bachelor/i.test(`${edu.type ?? ''} ${edu.institution ?? ''}`))),
    [education],
  );

  // Campuses fill clear ground: away from power stations, skill plants, companies and the railway.
  const campusPlacements = useMemo(
    () => placeCampuses(
      education?.length || 0,
      groundObstacles,
      (index) => (index === universityIndex
        ? { angle: UNIVERSITY_ANGLE, radius: UNIVERSITY_RADIUS }
        : { angle: educationAngle(index, education.length), radius: EDUCATION_RADIUS }),
    ),
    [education, groundObstacles, universityIndex],
  );

  // Community hubs stand around the university campus (the volunteer organisations are university
  // communities), each on its own clear plot: nothing overlaps and the hubs stand apart.
  const communityHubs = useMemo(() => {
    const entries = volunteer as VolunteerEntry[];
    if (entries.length === 0) return [];
    const university = campusPlacements[universityIndex] ?? { x: 20, z: 34 };
    const universityAngle = Math.atan2(university.x, university.z);
    const universityRadius = Math.hypot(university.x, university.z);
    const obstacles: Obstacle[] = [...groundObstacles, ...campusPlacements.map((campus) => ({ x: campus.x, z: campus.z, r: CAMPUS_FOOTPRINT }))];

    // Each kind has its own slot; a second hub of the same kind (or an unknown kind) goes beside the campus.
    const slotIndex = (kind: CommunityHubKind) => {
      const index = COMMUNITY_SLOTS.findIndex((slot) => slot.kind === kind);
      return index < 0 ? COMMUNITY_SLOTS.length : index;
    };
    const order = entries.map((entry, i) => ({ entry, i, kind: hubKind(entry) })).sort((p, q) => slotIndex(p.kind) - slotIndex(q.kind));
    const usedKinds = new Set<CommunityHubKind>();
    const placed: { entry: VolunteerEntry, i: number, kind: CommunityHubKind, x: number, z: number }[] = [];
    const fits = (x: number, z: number) => {
      const r = Math.hypot(x, z);
      if (r + HUB_FOOTPRINT > INSTITUTION_MAX_RADIUS || Math.abs(r - SERVICE_LANE_RADIUS) < 1.2 + HUB_FOOTPRINT) return false;
      return obstacles.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + HUB_FOOTPRINT + 1.5)
        && placed.every((other) => Math.hypot(other.x - x, other.z - z) >= HUB_FOOTPRINT * 2 + COMMUNITY_HUB_GAP);
    };

    order.forEach(({ entry, i, kind }, rank) => {
      const slot = usedKinds.has(kind) ? undefined : COMMUNITY_SLOTS.find((item) => item.kind === kind);
      usedKinds.add(kind);
      let px: number;
      let pz: number;
      if (slot?.place === 'back') {
        const angle = universityAngle + slot.lane * COMMUNITY_BACK_SPACING;
        const radius = universityRadius - COMMUNITY_BACK_DISTANCE;
        px = Math.sin(angle) * radius;
        pz = Math.cos(angle) * radius;
      } else {
        const angle = slot?.place === 'side' ? slot.angle : universityAngle + (rank * Math.PI * 2) / entries.length;
        px = university.x + Math.sin(angle) * (CAMPUS_FOOTPRINT + 5);
        pz = university.z + Math.cos(angle) * (CAMPUS_FOOTPRINT + 5);
      }
      // Spiral out from the preferred plot until the hub fits.
      let spot = { x: px, z: pz };
      search: for (let ring = 0; ring <= 50; ring++) {
        const steps = Math.max(1, ring * 8);
        for (let k = 0; k < steps; k++) {
          const angle = (k / steps) * Math.PI * 2;
          const x = px + Math.sin(angle) * ring * 0.5;
          const z = pz + Math.cos(angle) * ring * 0.5;
          if (fits(x, z)) {
            spot = { x, z };
            break search;
          }
        }
      }
      placed.push({ entry, i, kind, ...spot });
      obstacles.push({ x: spot.x, z: spot.z, r: HUB_FOOTPRINT });
    });

    return placed.map(({ entry, i, kind, x, z }) => ({
      entry,
      kind,
      color: entry.color || COMMUNITY_COLORS[i % COMMUNITY_COLORS.length],
      x,
      z,
      // Front faces the default overview camera.
      rotationY: Math.atan2(0 - x, 45 - z),
    }));
  }, [campusPlacements, groundObstacles, universityIndex, volunteer]);

  const hubObstacles = useMemo<Obstacle[]>(() => communityHubs.map((hub) => ({ x: hub.x, z: hub.z, r: HUB_FOOTPRINT })), [communityHubs]);

  const landmarkLayout = useMemo(() => {
    const plantPositions = new Map<string, [number, number, number]>();
    const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 5.2 }]; // clock tower plinth
    for (const station of powerGrid as any[]) {
      obstacles.push({ x: station.position[0], z: station.position[2], r: POWER_YARD_FOOTPRINT });
      for (const sub of station.subStations) {
        obstacles.push({ x: sub.position[0], z: sub.position[2], r: 1.2 });
        plantPositions.set(normalizeTechnology(sub.skill.name), sub.position);
      }
    }
    for (const company of companyPositions) obstacles.push({ x: company.x, z: company.z, r: COMPANY_FOOTPRINT });
    // Keep project landmarks off the career railway and its station platforms.
    obstacles.push(...railwayObstacles);
    for (const campus of campusPlacements) obstacles.push({ x: campus.x, z: campus.z, r: CAMPUS_FOOTPRINT });
    obstacles.push(...hubObstacles);

    // Campus projects cluster around the university, inside the university district.
    const university = campusPlacements[universityIndex];
    const campusAnchor: Anchor = university
      ? { angle: Math.atan2(university.x, university.z), radius: Math.hypot(university.x, university.z) }
      : { angle: Math.PI / 4, radius: 30 };
    const devops = (powerGrid as any[]).find((station) => station.category === 'DevOps');
    const infrastructureAngle = devops ? Math.atan2(devops.position[0], devops.position[2]) : -2.1;

    const anchorFor = ({ id, spec }: { id: string, spec: LandmarkSpec }): Anchor => {
      switch (spec.district) {
        case 'plaza': return { angle: 0, radius: 14 };
        case 'finance': return { angle: -0.95, radius: 14 };
        case 'commerce': return { angle: 0.95, radius: 14 };
        case 'campus': return campusAnchor;
        case 'infrastructure': return { angle: infrastructureAngle, radius: 31 };
        case 'innovation': return { angle: Math.PI + 0.5, radius: 50 };
        default: {
          // Tech corridor: sit between the skill plants that power the project.
          const project = projects.find((item: any) => item.id === id);
          const points = (project?.techStack ?? [])
            .map((tech: string) => plantPositions.get(normalizeTechnology(tech)))
            .filter((point: unknown): point is [number, number, number] => Boolean(point));
          return centroidAnchor(points, 12, 32) ?? { angle: landmarkSeedAngle(spec), radius: 15 };
        }
      }
    };

    const placed = layoutLandmarks(
      projects.map((project: any) => ({ id: project.id, spec: landmarkSpecs[project.id] })),
      anchorFor,
      obstacles,
    );
    return Object.fromEntries(placed.map((placement) => [placement.id, placement])) as Record<string, PlacedLandmark>;
  }, [campusPlacements, companyPositions, hubObstacles, landmarkSpecs, powerGrid, projects, railwayObstacles, universityIndex]);

  const projectPositions = useMemo(() => {
    const positions: Record<string, [number, number, number]> = {};
    for (const placement of Object.values(landmarkLayout)) positions[placement.id] = [placement.x, 0, placement.z];
    return positions;
  }, [landmarkLayout]);

  // Ground signs naming each district, laid flat in front of its landmarks.
  const districtSigns = useMemo(() => {
    const groups = new Map<DistrictId, { placements: PlacedLandmark[], color: string }>();
    projects.forEach((project: any, i: number) => {
      const placement = landmarkLayout[project.id];
      const spec = landmarkSpecs[project.id];
      if (!placement || !spec || spec.district === 'tech' || spec.archetype === 'bridge') return;
      const group = groups.get(spec.district) ?? { placements: [], color: COLORS[i % COLORS.length] };
      group.placements.push(placement);
      groups.set(spec.district, group);
    });
    return Array.from(groups, ([district, { placements, color }]) => {
      const x = placements.reduce((sum, p) => sum + p.x, 0) / placements.length;
      const z = placements.reduce((sum, p) => sum + p.z, 0) / placements.length;
      const angle = Math.atan2(x, z);
      const facesOutward = placements[0].radius < TRACK_RADIUS;
      const footprint = Math.max(...placements.map((p) => ARCHETYPES[landmarkSpecs[p.id].archetype].footprint));
      const radius = Math.hypot(x, z) + (facesOutward ? 1 : -1) * (footprint + 1.9);
      return {
        district,
        color,
        // Text reads upright for someone standing in front of the district, looking at it.
        rotationY: facesOutward ? angle : angle + Math.PI,
        position: [Math.sin(angle) * radius, 0.05, Math.cos(angle) * radius] as [number, number, number],
      };
    });
  }, [landmarkLayout, landmarkSpecs, projects]);

  // Footprints the filler towers must avoid; financial landmarks get a dense tower cluster.
  const { landmarkObstacles, financeClusters } = useMemo(() => {
    const landmarkObstacles: Obstacle[] = [];
    const financeClusters: { x: number, z: number }[] = [];
    for (const placement of Object.values(landmarkLayout)) {
      const spec = landmarkSpecs[placement.id];
      const footprint = ARCHETYPES[spec.archetype].footprint;
      if (spec.archetype === 'bridge') {
        for (const offset of [-3.6, 3.6]) {
          const r = placement.radius + offset;
          landmarkObstacles.push({ x: Math.sin(placement.angle) * r, z: Math.cos(placement.angle) * r, r: footprint });
        }
      } else {
        landmarkObstacles.push({ x: placement.x, z: placement.z, r: footprint });
      }
      if (spec.district === 'finance') financeClusters.push({ x: placement.x, z: placement.z });
    }
    return { landmarkObstacles, financeClusters };
  }, [landmarkLayout, landmarkSpecs]);

  // Courier route: park in front of each landmark, visiting them in order around the city.
  const courierStops = useMemo<CourierStop[]>(() => {
    return Object.values(landmarkLayout)
      .map((placement) => {
        const spec = landmarkSpecs[placement.id];
        if (spec.archetype === 'bridge') {
          // Park under the skybridge, scanning the inner tower.
          const inner = placement.radius - 3.6;
          return { id: placement.id, x: placement.x, z: placement.z, lookX: Math.sin(placement.angle) * inner, lookZ: Math.cos(placement.angle) * inner, order: placement.angle };
        }
        const reach = ARCHETYPES[spec.archetype].footprint + 1.7;
        const fx = Math.sin(placement.rotationY);
        const fz = Math.cos(placement.rotationY);
        return { id: placement.id, x: placement.x + fx * reach, z: placement.z + fz * reach, lookX: placement.x, lookZ: placement.z, order: placement.angle };
      })
      .sort((a, b) => ((a.order + Math.PI * 2) % (Math.PI * 2)) - ((b.order + Math.PI * 2) % (Math.PI * 2)))
      .map(({ id, x, z, lookX, lookZ }) => ({ id, x, z, lookX, lookZ }));
  }, [landmarkLayout, landmarkSpecs]);

  // All centre-to-landmark roads in one thin line object (one draw call).
  const roads = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();
    projects.forEach((project: any, i: number) => {
      const placement = landmarkLayout[project.id];
      if (!placement) return;
      color.set(COLORS[i % COLORS.length]).multiplyScalar(0.45);
      positions.push(0, 0.04, 0, placement.x, 0.04, placement.z);
      colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }, [landmarkLayout, projects]);
  useEffect(() => () => roads.dispose(), [roads]);

  const relatedProjectIds = useMemo(() => {
    if (!selectedSkillId) return new Set<string>();
    const selectedSkill = skills.find((skill: any) => skill.id === selectedSkillId);
    if (!selectedSkill) return new Set<string>();

    const skillKey = normalizeTechnology(selectedSkill.name);
    return new Set<string>(
      projects
        .filter((project: any) => project.techStack?.some((technology: string) => normalizeTechnology(technology) === skillKey))
        .map((project: any) => project.id),
    );
  }, [projects, selectedSkillId, skills]);

  const skylineAvoid = useMemo<Obstacle[]>(() => [
    ...landmarkObstacles,
    ...railwayObstacles,
    ...companyPositions.map((company) => ({ x: company.x, z: company.z, r: COMPANY_FOOTPRINT })),
    ...campusPlacements.map((campus) => ({ x: campus.x, z: campus.z, r: CAMPUS_FOOTPRINT })),
    ...hubObstacles,
    ...(powerGrid as any[]).flatMap((station) => [
      { x: station.position[0], z: station.position[2], r: POWER_YARD_FOOTPRINT },
      ...station.subStations.map((sub: any) => ({ x: sub.position[0], z: sub.position[2], r: 1.2 })),
    ]),
  ], [campusPlacements, companyPositions, hubObstacles, landmarkObstacles, powerGrid, railwayObstacles]);

  const skylineBuildings = useMemo(
    () => buildSkyline(skyline?.weeks ?? null, skylineAvoid, financeClusters),
    [financeClusters, skyline, skylineAvoid],
  );

  // Open ground for the Christmas tree and snowmen: clear of every footprint and skyline tower.
  const winterObstacles = useMemo<Obstacle[]>(() => [
    { x: 0, z: 0, r: 5.6 },
    ...skylineAvoid,
    ...skylineBuildings.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.width, b.depth) / 2 })),
  ], [skylineAvoid, skylineBuildings]);

  // Rooftop holograms sit on GitHub-ring towers in the half of the city facing the default camera.
  const billboards = useMemo(() => {
    const projectTitles = projects.map((project: any) => project.title.trim().toUpperCase()).join('  ◆  ');
    const topSkills = skills.slice(0, 8).map((skill: any) => skill.name.toUpperCase()).join('  ◆  ');
    const messages = [
      { text: `${(profileName || 'FULL-STACK DEVELOPER').toUpperCase()}  //  FULL-STACK DEVELOPER`, color: '#00f3ff', week: 48 },
      { text: `PROJECTS ONLINE:  ${projectTitles}`, color: '#ff0055', week: 42 },
      {
        text: skyline
          ? `THIS SKYLINE = ${skyline.total} GITHUB CONTRIBUTIONS IN 52 WEEKS  //  @${skyline.username.toUpperCase()}`
          : 'THIS SKYLINE GROWS WITH EVERY COMMIT  //  GITHUB SYNC PENDING',
        color: '#39d353', week: 3,
      },
      { text: `POWERED BY  ${topSkills}`, color: '#ffb300', week: 36 },
      { text: 'OPEN TO NEW MISSIONS  >>  PING_ENDPOINT BELOW', color: '#b829ff', week: 9 },
      ...(volunteer.length > 0
        ? [{ text: `COMMUNITY_NODES ONLINE  //  ${(volunteer as VolunteerEntry[]).map((entry) => (entry.shortName || entry.organization).toUpperCase()).join('  ◆  ')}`, color: '#3d8bff', week: 14 }]
        : []),
    ];
    return messages
      .slice(0, quality === 'high' ? messages.length : 3)
      .map((message, i) => {
        const building = skylineBuildings[message.week];
        return {
          ...message,
          seed: i * 7.3,
          rotationY: building.rotationY + Math.PI, // face the city centre
          position: [building.x, building.height + 2.3, building.z] as [number, number, number],
        };
      });
  }, [profileName, projects, quality, skills, skyline, skylineBuildings, volunteer]);

  // Skill -> project data routes: packets fly from a skill plant to every project using it,
  // or from every skill a selected project uses into that project.
  const dataRoutes = useMemo<DataRoute[]>(() => {
    const plants = new Map<string, { position: [number, number, number], color: string, key: string }>();
    for (const station of powerGrid as any[]) {
      for (const sub of station.subStations) {
        plants.set(sub.skill.id, { position: sub.position, color: station.color, key: normalizeTechnology(sub.skill.name) });
      }
    }

    if (selectedSkillId) {
      const plant = plants.get(selectedSkillId);
      if (!plant) return [];
      return Array.from(relatedProjectIds).map((id) => ({ from: plant.position, to: projectPositions[id], color: plant.color }));
    }

    if (selectedProjectId) {
      const project = projects.find((item: any) => item.id === selectedProjectId);
      const techKeys = new Set<string>((project?.techStack ?? []).map(normalizeTechnology));
      return Array.from(plants.values())
        .filter((plant) => techKeys.has(plant.key))
        .map((plant) => ({ from: plant.position, to: projectPositions[selectedProjectId], color: plant.color }));
    }

    return [];
  }, [powerGrid, projectPositions, projects, relatedProjectIds, selectedProjectId, selectedSkillId]);

  // Focus the camera on manually selected city elements.
  useEffect(() => {
    if (controlsRef.current) {
      if (clockFocused) {
        // Face-on to the clock housing (y 13.3), slightly to the side so the tower reads as 3D.
        controlsRef.current.setLookAt(5.5, 14, 15.5, 0, 13, 0, !reducedMotion);
      } else if (focusedProjectId && landmarkLayout[focusedProjectId]) {
        // Frame the landmark from the side its front faces, slightly off-axis.
        const placement = landmarkLayout[focusedProjectId];
        const spec = landmarkSpecs[focusedProjectId];
        const top = landmarkTop(spec);
        // A bridge's span runs along its facing axis, so look at it side-on.
        const viewY = placement.rotationY + (spec.archetype === 'bridge' ? Math.PI / 2 : 0);
        const fx = Math.sin(viewY);
        const fz = Math.cos(viewY);
        const back = 11 + top * 0.9;
        controlsRef.current.setLookAt(
          placement.x + fx * back + fz * 5, 5 + top * 0.75, placement.z + fz * back - fx * 5,
          placement.x, top * 0.45, placement.z,
          !reducedMotion,
        );
      } else if (selectedSkillId) {
        let foundPos: [number, number, number] | null = null;
        let plantPos: [number, number, number] | null = null;
        for (const station of powerGrid as any[]) {
          for (const sub of station.subStations) {
            if (sub.skill.id === selectedSkillId) {
              foundPos = sub.position as [number, number, number];
              plantPos = station.position as [number, number, number];
              break;
            }
          }
          if (foundPos) break;
        }
        if (foundPos && plantPos) {
          const [x, , z] = foundPos;
          // Stand just beyond the sub-station, looking back at it with its plant behind.
          const dx = x - plantPos[0];
          const dz = z - plantPos[2];
          const d = Math.hypot(dx, dz) || 1;
          controlsRef.current.setLookAt(x + (dx / d) * 7, 6, z + (dz / d) * 7, x, 1, z, !reducedMotion);
        }
      } else if (selectedStationCategory) {
        let foundPos: [number, number, number] | null = null;
        for (const station of powerGrid as any[]) {
          if (station.category === selectedStationCategory) {
            foundPos = station.position as [number, number, number];
            break;
          }
        }
        if (foundPos) {
          const [x, , z] = foundPos;
          // View the corner plant from the city side so its outer sub-station yard is in frame.
          const r = Math.hypot(x, z) || 1;
          controlsRef.current.setLookAt(x - (x / r) * 16, 14, z - (z / r) * 16, x, 2, z, !reducedMotion);
        }
      } else if (focusedVolunteerId && communityHubs.some((hub) => hub.entry.id === focusedVolunteerId)) {
        const hub = communityHubs.find((item) => item.entry.id === focusedVolunteerId)!;
        const top = HUB_TOP[hub.kind];
        controlsRef.current.setLookAt(hub.x + Math.sin(hub.rotationY) * (10 + top * 0.6), 4 + top * 0.7, hub.z + Math.cos(hub.rotationY) * (10 + top * 0.6), hub.x, top * 0.45, hub.z, !reducedMotion);
      } else if (communityFocused && communityHubs.length > 0) {
        const cx = communityHubs.reduce((sum, hub) => sum + hub.x, 0) / communityHubs.length;
        const cz = communityHubs.reduce((sum, hub) => sum + hub.z, 0) / communityHubs.length;
        controlsRef.current.setLookAt(cx - 6, 36, cz + 20, cx, 0, cz - 2, !reducedMotion);
      } else if (focusedEducationIndex !== null && campusPlacements[focusedEducationIndex]) {
        const { x, z, angle } = campusPlacements[focusedEducationIndex];
        controlsRef.current.setLookAt(x - 22 * Math.sin(angle), 13, z - 22 * Math.cos(angle), x, 5, z, !reducedMotion);
      } else if (focusedExperienceIndex !== null && companyPositions[focusedExperienceIndex]) {
        const company = companyPositions[focusedExperienceIndex];
        controlsRef.current.setLookAt(company.x - 9, 9, company.z + 12, company.x, 4, company.z, !reducedMotion);
      } else {
        controlsRef.current.setLookAt(0, 20, 45, 0, 0, 0, !reducedMotion);
      }
    }
  }, [clockFocused, focusedProjectId, selectedSkillId, selectedStationCategory, landmarkLayout, landmarkSpecs, powerGrid, focusedEducationIndex, campusPlacements, focusedExperienceIndex, companyPositions, focusedVolunteerId, communityFocused, communityHubs, reducedMotion]);

  // Sync state to UI
  useEffect(() => {
    if (currentIndex >= 0 && currentIndex < experiences.length) {
      onActiveExpChange(experiences[currentIndex], COLORS[currentIndex % COLORS.length]);
    } else {
      onActiveExpChange(null, activeColor);
    }
  }, [currentIndex, experiences, activeColor, onActiveExpChange]);

  useFrame((_, delta) => {
    if (experiences.length === 0) return;
    const state = stateRef.current;

    if (!state.isMoving) {
      if (state.waitTimer > 0) {
        state.waitTimer -= delta;
      } else {
        if (experiences.length === 1) {
          state.waitTimer = 8;
          return;
        }

        // The line is a loop: always run forward to the next company, wrapping from the last to the first.
        const nextIndex = (state.targetIndex + 1) % experiences.length;
        const targetProgress = careerRoute.stopProgresses[nextIndex] ?? state.currentProgress;
        trainDirectionRef.current = 1;
        state.targetIndex = nextIndex;
        setCurrentIndex(-1);
        state.isMoving = true;
        const distance = wrapProgress(targetProgress - state.currentProgress) * careerRoute.route.getLength();
        citySound.playTrainRun(Math.max(0.8, distance / 4.5));
      }
    } else {
      const targetProgress = careerRoute.stopProgresses[state.targetIndex] ?? state.currentProgress;
      const progressStep = (4.5 * delta) / Math.max(1, careerRoute.route.getLength());
      const remaining = wrapProgress(targetProgress - state.currentProgress);

      if (remaining <= progressStep) {
        state.currentProgress = targetProgress;
        trainProgressRef.current = targetProgress;
        setCurrentIndex(state.targetIndex);
        state.isMoving = false;
        state.waitTimer = 8;
      } else {
        state.currentProgress = wrapProgress(state.currentProgress + progressStep);
        trainProgressRef.current = state.currentProgress;
      }
    }
  });

  return (
    <>
      <CameraControls ref={controlsRef} maxDistance={110} minDistance={2} maxPolarAngle={Math.PI / 2 + 0.1} makeDefault />
      <ambientLight intensity={0.3} color="#00f3ff" />
      <directionalLight position={[20, 30, 10]} intensity={1.5} color="#ff0055" />
      
      <CityGrid buildings={skylineBuildings} reducedMotion={reducedMotion} />
      <SnowGround />
      <GroundGrid />
      <WinterDecorations obstacles={winterObstacles} reducedMotion={reducedMotion} />
      <ClockTower color={activeColor} reducedMotion={reducedMotion} isFocused={clockFocused} onSelect={onFocusClock} />

      {billboards.map((billboard) => (
        <HoloBillboard key={billboard.week} text={billboard.text} color={billboard.color} position={billboard.position} rotationY={billboard.rotationY} seed={billboard.seed} reducedMotion={reducedMotion} />
      ))}

      <DataFlowRoutes routes={dataRoutes} reducedMotion={reducedMotion} />

      {/* Open career route: a winding road between workplaces, never a circular loop. */}
      <CareerRailway route={careerRoute.route} stops={companyPositions} stopProgresses={careerRoute.stopProgresses} />
      <CyberTrain route={careerRoute.route} progressRef={trainProgressRef} directionRef={trainDirectionRef} activeColor={activeColor} />

      {/* Project landmarks, spread across their districts */}
      {projects.map((proj: any, i: number) => {
        const placement = landmarkLayout[proj.id];
        const spec = landmarkSpecs[proj.id];
        if (!placement || !spec) return null;
        return (
          <Landmark
            key={proj.id}
            project={proj}
            spec={spec}
            placement={placement}
            color={COLORS[i % COLORS.length]}
            isSelected={selectedProjectId === proj.id}
            isRelated={relatedProjectIds.has(proj.id)}
            isVisited={courierParkedId === proj.id}
            onSelect={selectProject}
            reducedMotion={reducedMotion}
            lite={lite}
            Hud={ProjectLabel}
          />
        );
      })}
      <lineSegments geometry={roads}>
        <lineBasicMaterial vertexColors toneMapped={false} />
      </lineSegments>
      {/* The selected landmark's road lights up */}
      {selectedProjectId && landmarkLayout[selectedProjectId] && (
        <Line
          points={[[0, 0.06, 0], [landmarkLayout[selectedProjectId].x, 0.06, landmarkLayout[selectedProjectId].z]]}
          color="#ffffff"
          lineWidth={2}
          transparent
          opacity={0.7}
        />
      )}
      <Courier stops={courierStops} paused={courierPaused} skipSignal={courierSkip} reducedMotion={reducedMotion} onEvent={handleCourierEvent} />
      {districtSigns.map((sign) => (
        <group key={sign.district} position={sign.position} rotation={[0, sign.rotationY, 0]}>
          <Text rotation={[-Math.PI / 2, 0, 0]} fontSize={0.75} letterSpacing={0.18} color={sign.color} anchorX="center" anchorY="middle" fillOpacity={0.75} outlineWidth={0.02} outlineColor="#000">
            {`◆ ${DISTRICTS[sign.district].sign} ◆`}
          </Text>
        </group>
      ))}

      {/* Work-experience neighbourhoods distributed across separate town blocks */}
      {companyPositions.map((cPos: any, i: number) => {
        const rotationY = Math.atan2(cPos.stopX - cPos.x, cPos.stopZ - cPos.z); // Face the nearby stop
        return (
          <CompanyBuilding
            key={cPos.exp.id ?? i}
            position={[cPos.x, 0, cPos.z]}
            rotation={[0, rotationY, 0]}
            themeColor={COLORS[i % COLORS.length]}
            isCurrent={currentIndex === i || focusedExperienceIndex === i}
            exp={cPos.exp}
            reducedMotion={reducedMotion}
            onSelect={() => onFocusExperience(i)}
          />
        );
      })}

      {/* Additional Landmarks */}
      {education?.map((edu: any, index: number) => {
        const campus = campusPlacements[index];
        if (!campus) return null;
        const { x, z } = campus;
        const rotationY = campus.angle + Math.PI; // face the city centre
        return (
          <EducationBuilding
            key={edu.id || index}
            position={[x, 0, z]}
            rotation={[0, rotationY, 0]}
            edu={edu}
            reducedMotion={reducedMotion}
          />
        );
      })}
      {/* Tech Community Quarter: volunteer organisations around the university */}
      {communityHubs.map((hub) => (
        <CommunityHub
          key={hub.entry.id}
          entry={hub.entry}
          kind={hub.kind}
          color={hub.color}
          position={[hub.x, 0, hub.z]}
          rotationY={hub.rotationY}
          active={focusedVolunteerId === hub.entry.id || communityFocused}
          reducedMotion={reducedMotion}
          onSelect={() => onFocusVolunteer?.(hub.entry.id)}
        />
      ))}

      {/* Flying Traffic */}
      <HoverCar speed={0.4} color="#00f3ff" radiusX={16} radiusZ={12} yOffset={4} phase={0} />
      <HoverCar speed={0.5} color="#ff0055" radiusX={12} radiusZ={16} yOffset={6} phase={Math.PI / 2} reverse={true} />
      {quality === 'high' && (
        <>
          <HoverCar speed={0.3} color="#00ff9d" radiusX={40} radiusZ={30} yOffset={8} phase={Math.PI} />
          <HoverCar speed={0.45} color="#ffb300" radiusX={35} radiusZ={45} yOffset={10} phase={Math.PI * 1.5} reverse={true} />
          <HoverCar speed={0.35} color="#b829ff" radiusX={50} radiusZ={50} yOffset={12} phase={Math.PI / 4} />
        </>
      )}

      {/* Power Grid (Skills) */}
      {powerGrid.map((station: any, i: number) => (
        <group key={`ps-${i}`}>
          <PowerStation 
            position={station.position} 
            color={station.color} 
            category={station.category} 
            robotsCount={3} 
            subStations={station.subStations}
            isSelected={selectedStationCategory === station.category}
            onSelect={onSelectStation}
            onSelectSkill={onSelectSkill}
          />
          <PowerGridLine start={[station.position[0], 0.1, station.position[2]]} end={[0, 12, 0]} color={station.color} isActive={selectedStationCategory === station.category || station.subStations.some((sub: any) => sub.skill.id === selectedSkillId)} />
          
          {station.subStations.map((sub: any) => (
            <group key={`sub-${sub.skill.id}`}>
              <SubStation 
                position={sub.position} 
                color={station.color} 
                skill={sub.skill} 
                isSelected={selectedSkillId === sub.skill.id}
                onSelect={onSelectSkill}
              />
              <PowerGridLine start={[sub.position[0], 0.1, sub.position[2]]} end={[station.position[0], 0.1, station.position[2]]} color={station.color} isActive={selectedSkillId === sub.skill.id} />
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

// ==========================================
// CELESTIAL BODIES & SPACESHIP
// ==========================================

// Both hang in the sky above the far skyline and ignore the fog, so they stay bright at that distance.
const MOON_POSITION: [number, number, number] = [-60, 42, -135];
const SATURN_POSITION: [number, number, number] = [78, 36, -145];

function makeCanvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft radial glow drawn as a camera-facing sprite. */
function useGlowTexture(color: string) {
  const texture = useMemo(() => makeCanvasTexture(128, (ctx, size) => {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.35, color + '66');
    gradient.addColorStop(1, color + '00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }), [color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function Moon() {
  // A pale cratered surface: dark maria patches and small rimmed craters, the same on every visit.
  const surface = useMemo(() => makeCanvasTexture(512, (ctx, size) => {
    const random = mulberry32(7);
    ctx.fillStyle = '#f2efe4';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = 'rgba(150, 150, 160, 0.35)';
      ctx.beginPath();
      ctx.ellipse(random() * size, size * 0.2 + random() * size * 0.6, 30 + random() * 60, 20 + random() * 40, random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 70; i++) {
      const x = random() * size;
      const y = random() * size;
      const r = 3 + random() * 14;
      ctx.fillStyle = 'rgba(120, 120, 130, 0.45)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x - r * 0.15, y - r * 0.15, r, Math.PI * 0.9, Math.PI * 1.9);
      ctx.stroke();
    }
  }), []);
  useEffect(() => () => surface.dispose(), [surface]);
  const glow = useGlowTexture('#fff6d8');

  return (
    <group position={MOON_POSITION}>
      <sprite scale={[62, 62, 1]}>
        <spriteMaterial map={glow} transparent opacity={0.55} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <mesh rotation={[0.2, -0.6, 0]}>
        <sphereGeometry args={[14, 48, 48]} />
        <meshBasicMaterial map={surface} fog={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Saturn() {
  const groupRef = useRef<THREE.Group>(null);
  // Cream-and-tan cloud bands across the planet.
  const bands = useMemo(() => makeCanvasTexture(256, (ctx, size) => {
    const colors = ['#e9d3a6', '#d8b77f', '#f1e0bb', '#c9a56d', '#e4c995', '#b8935e', '#efdcb2'];
    const random = mulberry32(11);
    let y = 0;
    while (y < size) {
      const height = 6 + random() * 22;
      ctx.fillStyle = colors[Math.floor(random() * colors.length)];
      ctx.fillRect(0, y, size, height);
      y += height;
    }
  }), []);
  // Ring bands with the dark Cassini gap; ringGeometry uses planar UVs, so draw them radially.
  const rings = useMemo(() => makeCanvasTexture(512, (ctx, size) => {
    const c = size / 2;
    const inner = 0.56; // ring inner radius / outer radius
    const gradient = ctx.createRadialGradient(c, c, c * inner, c, c, c);
    gradient.addColorStop(0, 'rgba(200, 175, 130, 0.15)');
    gradient.addColorStop(0.25, 'rgba(225, 200, 150, 0.75)');
    gradient.addColorStop(0.55, 'rgba(240, 220, 175, 0.9)');
    gradient.addColorStop(0.62, 'rgba(20, 15, 10, 0.1)');
    gradient.addColorStop(0.68, 'rgba(215, 190, 145, 0.7)');
    gradient.addColorStop(0.95, 'rgba(190, 165, 120, 0.45)');
    gradient.addColorStop(1, 'rgba(190, 165, 120, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(c, c, c, 0, Math.PI * 2);
    ctx.arc(c, c, c * inner, 0, Math.PI * 2, true);
    ctx.fill();
  }), []);
  useEffect(() => () => { bands.dispose(); rings.dispose(); }, [bands, rings]);
  const glow = useGlowTexture('#ffd9a0');

  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.05;
  });

  return (
    <group position={SATURN_POSITION}>
      <sprite scale={[46, 46, 1]}>
        <spriteMaterial map={glow} transparent opacity={0.35} depthWrite={false} fog={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {/* Tilted so the rings read as an ellipse from the city */}
      <group rotation={[0.42, 0, -0.32]}>
        <group ref={groupRef}>
          <mesh>
            <sphereGeometry args={[8, 48, 48]} />
            <meshBasicMaterial map={bands} fog={false} toneMapped={false} />
          </mesh>
        </group>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[11, 19.5, 128]} />
          <meshBasicMaterial map={rings} side={THREE.DoubleSide} transparent depthWrite={false} fog={false} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Spaceship() {
  const shipRef = useRef<THREE.Group>(null);
  
  useFrame((state) => {
    if (shipRef.current) {
      const time = state.clock.getElapsedTime();
      // Orbit around the city
      const radius = 65;
      const speed = 0.15;
      shipRef.current.position.x = Math.sin(time * speed) * radius;
      shipRef.current.position.z = Math.cos(time * speed) * radius;
      // Hover up and down
      shipRef.current.position.y = 40 + Math.sin(time * 1.5) * 5;
      
      // Rotate to face travel direction
      shipRef.current.rotation.y = (time * speed) + Math.PI / 2;
      
      // Tilt slightly based on movement
      shipRef.current.rotation.z = Math.sin(time * speed * 2) * 0.15;
    }
  });

  return (
    <group ref={shipRef}>
      {/* Main saucer */}
      <mesh scale={[1, 0.25, 1]}>
        <sphereGeometry args={[3.5, 32, 32]} />
        <meshStandardMaterial color="#111" metalness={0.9} roughness={0.2} />
        <ThinEdges color="#00f3ff" opacity={0.6} transparent />
      </mesh>
      
      {/* Dome */}
      <mesh position={[0, 0.6, 0]}>
        <sphereGeometry args={[1.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color="#00f3ff" transparent opacity={0.6} />
      </mesh>

      {/* Core light */}
      <mesh position={[0, -0.9, 0]}>
        <cylinderGeometry args={[1, 1, 0.2, 16]} />
        <meshBasicMaterial color="#ff0055" />
      </mesh>
      
    </group>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

/** Side panel shown while the clock tower is focused: live local vs. home time. */
function ClockPanel({ color }: { color: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const format = (timeZone?: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone }).format(now);
  const day = (timeZone?: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(now);
  const visitorZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <div className="absolute right-4 top-40 z-[110] hidden w-72 rounded-lg border bg-black/80 p-4 font-mono backdrop-blur-md lg:block" style={{ borderColor: `${color}55`, boxShadow: `0 0 25px ${color}22` }}>
      <p className="mb-3 text-xs tracking-[0.16em]" style={{ color }}>CITY CLOCK TOWER</p>
      <div className="space-y-3">
        <div>
          <p className="text-[11px] text-white/40">YOUR TIME · {visitorZone.replace(/_/g, ' ')}</p>
          <p className="text-2xl font-bold text-white">{format()}</p>
          <p className="text-xs text-white/50">{day()}</p>
        </div>
        <div className="border-t border-white/10 pt-3">
          <p className="text-[11px] text-white/40">HOME BASE · COLOMBO, SRI LANKA</p>
          <p className="text-2xl font-bold" style={{ color }}>{format(HOME_TIME_ZONE)}</p>
          <p className="text-xs text-white/50">{day(HOME_TIME_ZONE)}</p>
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-gray-400">The tower sits at the heart of the city. Its neon follows the career train&apos;s current stop.</p>
    </div>
  );
}

/** Side panel for the Tech Community Quarter: every organisation, with the focused one expanded. */
function CommunityPanel({ volunteer, focusedId, onSelect }: { volunteer: VolunteerEntry[]; focusedId: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="absolute right-4 top-40 z-[110] hidden max-h-[calc(100%-12rem)] w-80 overflow-y-auto rounded-lg border border-[#3d8bff]/40 bg-black/80 p-4 font-mono shadow-[0_0_25px_rgba(61,139,255,0.15)] backdrop-blur-md lg:block">
      <p className="mb-1 text-xs tracking-[0.16em] text-[#3d8bff]">TECH COMMUNITY QUARTER</p>
      <p className="mb-3 text-xs leading-relaxed text-gray-400">Volunteer roles in tech communities, around the university campus.</p>
      <div className="space-y-2">
        {volunteer.map((entry, i) => {
          const color = entry.color || COMMUNITY_COLORS[i % COMMUNITY_COLORS.length];
          const open = focusedId === entry.id || !focusedId;
          return (
            <button
              key={entry.id}
              onClick={() => onSelect(entry.id)}
              className="block w-full rounded border bg-white/[0.03] px-3 py-2.5 text-left transition hover:bg-white/[0.07]"
              style={{ borderColor: focusedId === entry.id ? color : 'rgba(255,255,255,0.1)', boxShadow: focusedId === entry.id ? `0 0 14px ${color}33` : undefined }}
            >
              <p className="text-sm font-bold text-white">{entry.organization}</p>
              {open && (
                <ul className="mt-1.5 space-y-1.5">
                  {entry.roles?.map((role, r) => (
                    <li key={r} className="text-xs leading-snug">
                      <span style={{ color }}>▶ {role.title}</span>
                      {role.period && <span className="block pl-3.5 text-white/40">{role.period}</span>}
                    </li>
                  ))}
                  {entry.highlights?.filter(Boolean).map((item, h) => (
                    <li key={`h${h}`} className="pl-3.5 text-xs leading-snug text-gray-300">{item}</li>
                  ))}
                </ul>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const WEBGL_RESTORE_WAIT_MS = 1500;
const MAX_WEBGL_RECOVERIES = 3;

export default function UnifiedCity({
  projects = [],
  experiences = [],
  skills = [],
  education = [],
  volunteer = [],
  isActive = true,
  quality: requestedQuality = 'high',
  reducedMotion = false,
  skyline = null,
  profileName,
  courierPaused = false,
  courierSkip = 0,
  onCourierEvent,
}: {
  projects?: any[],
  experiences?: any[],
  skills?: any[],
  education?: any[],
  volunteer?: VolunteerEntry[],
  isActive?: boolean,
  quality?: 'low' | 'high',
  reducedMotion?: boolean,
  skyline?: ContributionSkyline | null,
  profileName?: string,
  courierPaused?: boolean,
  courierSkip?: number,
  onCourierEvent?: (event: CourierEvent) => void,
}) {
  const [activeExp, setActiveExp] = useState<any | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);
  // This scene mounts client-side after the homepage city enters the viewport.
  const [destination] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('building');
    const category = params.get('category');
    function find(group: string, entries: { id?: string }[]) {
      const index = group === category && id ? entries.findIndex(entry => entry.id === id) : -1;
      return index < 0 ? null : index;
    }
    return {
      project: find('projects', projects) !== null ? id : null,
      company: find('experience', experiences),
      education: find('education', education),
      volunteer: find('volunteering', volunteer) !== null ? id : null,
    };
  });
  const [focusedEducationIndex, setFocusedEducationIndex] = useState(destination.education);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(destination.project);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedStationCategory, setSelectedStationCategory] = useState<string | null>(null);
  const [focusedExperienceIndex, setFocusedExperienceIndex] = useState<number | null>(destination.company);
  const [clockFocused, setClockFocused] = useState(false);
  const [communityFocused, setCommunityFocused] = useState(!!destination.volunteer);
  const [focusedVolunteerId, setFocusedVolunteerId] = useState<string | null>(destination.volunteer);
  // Adaptive resolution: drop to 1x pixel ratio when the frame rate cannot keep up.
  const [lowDpr, setLowDpr] = useState(false);
  // The browser can drop the city's WebGL context (seen on integrated GPUs while the scene and its text
  // atlases are first built). A lost canvas paints white, so if the browser doesn't restore it on its own,
  // remount the Canvas to get a fresh context, and give up with a message after a few tries.
  const [canvasAttempt, setCanvasAttempt] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [safeGraphics, setSafeGraphics] = useState(false);
  const quality = safeGraphics ? 'low' : requestedQuality;
  const canvasAttemptRef = useRef(0);
  const recoveryTimerRef = useRef<number | undefined>(undefined);
  const unmountedRef = useRef(false);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      window.clearTimeout(recoveryTimerRef.current);
    };
  }, []);
  const handleCanvasCreated = useCallback(({ gl }: { gl: THREE.WebGLRenderer }) => {
    const canvas = gl.domElement;
    const attempt = canvasAttemptRef.current;
    const recover = () => {
      // Ignore losses from a canvas being torn down (R3F force-loses the context on unmount).
      if (unmountedRef.current || attempt !== canvasAttemptRef.current) return;
      setSafeGraphics(true);
      window.clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = window.setTimeout(() => {
        if (unmountedRef.current || attempt !== canvasAttemptRef.current) return;
        if (attempt >= MAX_WEBGL_RECOVERIES) {
          setWebglFailed(true);
          return;
        }
        canvasAttemptRef.current = attempt + 1;
        setCanvasAttempt(attempt + 1);
      }, WEBGL_RESTORE_WAIT_MS);
    };
    canvas.addEventListener('webglcontextlost', recover);
    canvas.addEventListener('webglcontextrestored', () => {
      if (attempt === canvasAttemptRef.current) window.clearTimeout(recoveryTimerRef.current);
    });
    if (gl.getContext().isContextLost() || !gl.getContextAttributes()) recover();
  }, []);
  const retryWebgl = useCallback(() => {
    canvasAttemptRef.current = 0;
    setCanvasAttempt(0);
    setWebglFailed(false);
  }, []);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  // Sound: synthesized ambience + effects, off until the visitor turns it on (remembered per browser).
  const [soundOn, setSoundOn] = useState(false);
  useEffect(() => citySound.subscribe(setSoundOn), []);
  useEffect(() => { citySound.setActive(isActive); }, [isActive]);
  useEffect(() => {
    citySound.setClockTicking(clockFocused);
    return () => citySound.setClockTicking(false);
  }, [clockFocused]);
  useEffect(() => {
    // Browsers need a gesture before audio can start, so a saved "on" resumes on the first interaction.
    if (!citySound.storedPreference() || citySound.isEnabled) return;
    const resume = () => { void citySound.enable(); };
    window.addEventListener('pointerdown', resume, { once: true });
    window.addEventListener('keydown', resume, { once: true });
    return () => {
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
    };
  }, []);

  const handleActiveChange = useCallback((exp: any | null, color: string) => {
    setActiveExp(exp);
    setActiveColor(color);
    if (exp) citySound.play('arrive');
  }, []);

  const handleCourierEvent = useCallback((event: CourierEvent) => {
    if (event.phase === 'arrived') citySound.play('scan');
    onCourierEvent?.(event);
  }, [onCourierEvent]);

  const handleSelectProject = (project: any | null) => {
    setClockFocused(false);
    setCommunityFocused(false);
    setFocusedVolunteerId(null);
    setFocusedEducationIndex(null);
    setFocusedExperienceIndex(null);
    setSelectedProjectId(project?.id || null);
    if (project) { setSelectedSkillId(null); setSelectedStationCategory(null); citySound.play('select'); }
  };

  const handleSelectSkill = (skill: any | null) => {
    setClockFocused(false);
    setCommunityFocused(false);
    setFocusedVolunteerId(null);
    setFocusedEducationIndex(null);
    setFocusedExperienceIndex(null);
    setSelectedSkillId(skill?.id || null);
    if (skill) { setSelectedProjectId(null); setSelectedStationCategory(null); citySound.play('select'); }
  };

  const handleSelectStation = (category: string | null) => {
    setClockFocused(false);
    setCommunityFocused(false);
    setFocusedVolunteerId(null);
    setFocusedEducationIndex(null);
    setFocusedExperienceIndex(null);
    setSelectedStationCategory(category);
    if (category) { setSelectedProjectId(null); setSelectedSkillId(null); citySound.play('select'); }
  };

  const clearFocus = useCallback(() => {
    setSelectedProjectId(null);
    setSelectedSkillId(null);
    setSelectedStationCategory(null);
    setFocusedEducationIndex(null);
    setFocusedExperienceIndex(null);
    setClockFocused(false);
    setCommunityFocused(false);
    setFocusedVolunteerId(null);
  }, []);

  const focusClock = useCallback(() => {
    clearFocus();
    setClockFocused(true);
    citySound.play('clock');
  }, [clearFocus]);

  const focusExperience = useCallback((index: number) => {
    clearFocus();
    setFocusedExperienceIndex(index);
    citySound.play('focus');
  }, [clearFocus]);

  const focusCommunity = useCallback((id: string | null = null) => {
    clearFocus();
    setCommunityFocused(true);
    setFocusedVolunteerId(id);
    citySound.play(id ? 'select' : 'focus');
  }, [clearFocus]);

  const returnToOverview = useCallback(() => {
    clearFocus();
    citySound.play('focus');
  }, [clearFocus]);

  const scrollToSection = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [reducedMotion]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;

      if (event.key === '/' && !isTyping) {
        event.preventDefault();
        setCommandOpen(true);
      }

      if (event.key === 'Escape') {
        setCommandOpen(false);
        setCommandQuery('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const selectedSkill = skills.find((skill: any) => skill.id === selectedSkillId);
  const relatedProjects = useMemo(() => {
    if (!selectedSkill) return [];
    const skillKey = normalizeTechnology(selectedSkill.name);
    return projects.filter((project: any) => project.techStack?.some((technology: string) => normalizeTechnology(technology) === skillKey));
  }, [projects, selectedSkill]);

  const runCommand = (action: () => void) => {
    action();
    setCommandOpen(false);
    setCommandQuery('');
  };

  const commands = [
    { label: 'Return to city overview', meta: 'overview map', icon: <MapIcon size={16} />, action: returnToOverview },
    { label: 'Inspect project core', meta: 'projects', icon: <Cpu size={16} />, action: () => handleSelectProject(projects[0] || null) },
    { label: 'Follow career transit', meta: 'experience timeline', icon: <Briefcase size={16} />, action: () => focusExperience(0) },
    { label: 'Focus the clock tower', meta: 'clock time landmark', icon: <Clock size={16} />, action: focusClock },
    ...(volunteer.length > 0 ? [{ label: 'Visit the tech community quarter', meta: 'community volunteer ieee foss rotaract', icon: <Users size={16} />, action: () => focusCommunity() }] : []),
    ...volunteer.map((entry) => ({
      label: `Community: ${entry.organization}`,
      meta: `community volunteer ${entry.roles?.map((role) => role.title).join(' ') || ''}`,
      icon: <Users key={`vol-icon-${entry.id}`} size={16} />,
      action: () => focusCommunity(entry.id),
    })),
    { label: 'Open skill power grid', meta: 'skills technologies', icon: <Zap size={16} />, action: () => handleSelectSkill(skills[0] || null) },
    { label: 'Open communication channel', meta: 'contact message', icon: <MessageSquare size={16} />, action: () => scrollToSection('ping') },
    ...projects.map((project: any) => ({
      label: `Project: ${project.title}`,
      meta: `project ${project.techStack?.join(' ') || ''}`,
      icon: <Cpu key={`project-icon-${project.id}`} size={16} />,
      action: () => handleSelectProject(project),
    })),
    ...skills.map((skill: any) => ({
      label: `Skill: ${skill.name}`,
      meta: `skill ${skill.category}`,
      icon: <Zap key={`skill-icon-${skill.id}`} size={16} />,
      action: () => handleSelectSkill(skill),
    })),
  ];

  const normalizedQuery = commandQuery.trim().toLowerCase();
  const filteredCommands = commands
    .filter((command) => `${command.label} ${command.meta}`.toLowerCase().includes(normalizedQuery))
    .slice(0, 8);

  return (
    <div className="relative h-full min-h-[600px] w-full overflow-hidden bg-[#020205]">
      <nav aria-label="Cyber city districts" className="absolute left-1/2 top-4 z-[120] hidden -translate-x-1/2 items-center gap-1 rounded-lg border border-white/10 bg-black/70 p-1.5 font-mono text-sm shadow-xl backdrop-blur-md md:flex">
        <button onClick={returnToOverview} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-white/10 hover:text-white">
          <MapIcon size={15} /> MAP
        </button>
        <button onClick={() => handleSelectProject(projects[0] || null)} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-neon-cyan/10 hover:text-neon-cyan">
          <Cpu size={15} /> CORE
        </button>
        <button onClick={() => focusExperience(0)} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-pink-500/10 hover:text-pink-400">
          <Briefcase size={15} /> CAREER
        </button>
        {volunteer.length > 0 && (
          <button onClick={() => focusCommunity()} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-blue-500/10 hover:text-[#3d8bff]">
            <Users size={15} /> COMMUNITY
          </button>
        )}
        <button onClick={() => handleSelectSkill(skills[0] || null)} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-emerald-500/10 hover:text-emerald-400">
          <Zap size={15} /> GRID
        </button>
        <button onClick={focusClock} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-sky-500/10 hover:text-sky-300">
          <Clock size={15} /> CLOCK
        </button>
        <button onClick={() => scrollToSection('ping')} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-amber-500/10 hover:text-amber-300">
          <MessageSquare size={15} /> PING
        </button>
      </nav>

      <div className="absolute right-4 top-4 z-[130] flex items-center gap-2">
        <button
          onClick={() => { void citySound.toggle(); }}
          className={`flex items-center gap-2 rounded-lg border bg-black/70 px-3 py-2 font-mono text-sm backdrop-blur-md transition ${soundOn ? 'border-neon-cyan/50 text-neon-cyan' : 'border-white/10 text-white/70 hover:border-neon-cyan/40 hover:text-neon-cyan'}`}
          aria-label={soundOn ? 'Mute city sound' : 'Turn on city sound'}
          aria-pressed={soundOn}
        >
          {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />} <span className="hidden sm:inline">{soundOn ? 'SOUND ON' : 'SOUND'}</span>
        </button>
        <button
          onClick={() => setCommandOpen(true)}
          className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-2 font-mono text-sm text-white/70 backdrop-blur-md transition hover:border-neon-cyan/40 hover:text-neon-cyan"
          aria-label="Open command navigation"
        >
          <Search size={15} /> <span className="hidden sm:inline">COMMAND</span> <kbd className="rounded border border-white/15 px-1.5 py-0.5 text-xs">/</kbd>
        </button>
      </div>

      {commandOpen && (
        <div className="absolute inset-0 z-[500] flex items-start justify-center bg-black/70 p-4 pt-[12vh] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="City command navigation">
          <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-neon-cyan/30 bg-[#07070d] shadow-[0_0_50px_rgba(0,243,255,0.12)]">
            <div className="flex items-center gap-3 border-b border-white/10 px-4">
              <Search size={18} className="text-neon-cyan" />
              <input
                autoFocus
                value={commandQuery}
                onChange={(event) => setCommandQuery(event.target.value)}
                placeholder="Search projects, skills, or city sectors..."
                className="min-w-0 flex-1 bg-transparent py-4 font-mono text-base text-white outline-none placeholder:text-white/30"
              />
              <button onClick={() => setCommandOpen(false)} className="rounded p-2 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Close command navigation">
                <X size={18} />
              </button>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {filteredCommands.length > 0 ? filteredCommands.map((command) => (
                <button
                  key={command.label}
                  onClick={() => runCommand(command.action)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left font-mono text-sm text-gray-300 transition hover:bg-neon-cyan/10 hover:text-white"
                >
                  <span className="text-neon-cyan">{command.icon}</span>
                  <span className="flex-1">{command.label}</span>
                  <span className="hidden text-xs uppercase text-white/30 sm:block">{command.meta.split(' ')[0]}</span>
                </button>
              )) : (
                <p className="px-3 py-8 text-center font-mono text-sm text-white/40">NO MATCHING CITY COMMAND</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2D HUD Overlay for Experience (Left) */}
      <div className="pointer-events-none absolute left-0 top-0 z-10 hidden h-full w-[340px] flex-col justify-between p-6 lg:flex">
        <div>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: activeColor }} />
            <span className="text-xs font-mono tracking-widest uppercase" style={{ color: activeColor }}>CITY_TIMELINE</span>
          </div>

          {activeExp ? (
            <div className="rounded-lg border p-5 font-mono backdrop-blur-md transition-all duration-500" style={{ borderColor: activeColor, backgroundColor: '#020208dd', boxShadow: `0 0 25px ${activeColor}33` }}>
              <h3 className="text-lg font-bold text-white mb-1 leading-tight">{activeExp.organization}</h3>
              <div className="text-xs px-2 py-0.5 rounded inline-block border mb-3" style={{ backgroundColor: `${activeColor}22`, color: activeColor, borderColor: `${activeColor}66` }}>
                {activeExp.timestamp}
              </div>
              <p className="text-sm font-semibold mb-4" style={{ color: activeColor }}>{activeExp.role}</p>
              <ul className="space-y-2 text-xs text-gray-300">
                {activeExp.breakdown?.filter(Boolean).map((item: string, i: number) => (
                  <li key={i} className="flex gap-2 items-start">
                    <span className="shrink-0 mt-0.5" style={{ color: activeColor }}>▶</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-lg border border-white/5 p-4 font-mono text-gray-600 text-xs backdrop-blur-md bg-black/30">
              Train in transit...
            </div>
          )}
        </div>
      </div>

      {/* Cyber City Overlay (Right) */}
      <div className="pointer-events-none absolute right-4 top-16 z-20 hidden text-right font-mono text-xs text-neon-emerald opacity-70 sm:block">
        <p className="animate-pulse flex items-center justify-end gap-2">
          CYBER_METROPOLIS v4.0
          <span className="w-2 h-2 rounded-full bg-neon-emerald inline-block shadow-[0_0_8px_#00ff9d]"></span>
        </p>
        <p className="mt-1">PROJECT_SECTORS: <span className="text-neon-cyan font-bold">{projects.length} ONLINE</span></p>
        <p className="mt-1">SKYLINE_SOURCE: {skyline
          ? <span className="font-bold text-[#39d353]">GITHUB · {skyline.total} CONTRIBUTIONS / 52 WKS</span>
          : <span className="text-gray-500">GITHUB OFFLINE · GENERATED</span>}</p>
        <p className="mt-4 text-gray-400">CLICK BUILDINGS FOR PROJECT DATA</p>
        <p className="text-gray-400">DRAG TO PAN · SCROLL TO ZOOM</p>
      </div>

      {clockFocused && <ClockPanel color={activeColor} />}
      {communityFocused && volunteer.length > 0 && (
        <CommunityPanel volunteer={volunteer} focusedId={focusedVolunteerId} onSelect={(id) => focusCommunity(id)} />
      )}

      {selectedSkill && (
        <div className="absolute right-4 top-40 z-[110] hidden w-72 rounded-lg border border-neon-emerald/30 bg-black/80 p-4 font-mono shadow-[0_0_25px_rgba(0,255,157,0.12)] backdrop-blur-md lg:block">
          <p className="mb-1 text-xs tracking-[0.16em] text-neon-emerald">POWER ROUTE ACTIVE</p>
          <h3 className="text-base font-bold text-white">{selectedSkill.name}</h3>
          <p className="mt-2 text-sm leading-relaxed text-gray-400">
            {relatedProjects.length > 0
              ? `${relatedProjects.length} connected project${relatedProjects.length === 1 ? '' : 's'} illuminated.`
              : 'No direct project connection is tagged yet.'}
          </p>
          {relatedProjects.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {relatedProjects.map((project: any) => (
                <button key={project.id} onClick={() => handleSelectProject(project)} className="block w-full rounded border border-white/10 bg-white/5 px-2.5 py-2 text-left text-sm text-white/70 transition hover:border-neon-cyan/40 hover:text-neon-cyan">
                  {project.title}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Return Button Overlay */}
      <div className={`absolute bottom-8 left-1/2 z-[200] -translate-x-1/2 transition-all duration-500 ${selectedProjectId || selectedSkillId || selectedStationCategory || focusedExperienceIndex !== null || focusedEducationIndex !== null || clockFocused || communityFocused ? 'opacity-100 translate-y-0' : 'pointer-events-none translate-y-10 opacity-0'}`}>
        <button
          onClick={returnToOverview}
          className="flex items-center gap-2 bg-black/80 border border-neon-cyan text-neon-cyan px-6 py-3 rounded font-mono hover:bg-neon-cyan/20 hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,243,255,0.2)]"
        >
          <ChevronLeft size={16} /> RETURN TO OVERVIEW
        </button>
      </div>

      {webglFailed && (
        <div className="absolute inset-0 z-[150] flex flex-col items-center justify-center gap-4 bg-[#020205] p-6 text-center font-mono text-sm text-white/70">
          <p>The 3D city lost its graphics context and could not recover on this device.</p>
          <button onClick={retryWebgl} className="rounded border border-neon-cyan/50 bg-neon-cyan/10 px-4 py-2 text-neon-cyan transition hover:bg-neon-cyan/20">
            RETRY
          </button>
        </div>
      )}

      {!webglFailed && <Canvas
        key={canvasAttempt}
        onCreated={handleCanvasCreated}
        camera={{ position: [0, 20, 45], fov: 50 }}
        // Limit render-target memory on large displays and after a device reset.
        dpr={safeGraphics ? 1 : quality === 'high' && !lowDpr ? [1, 1.5] : [1, 1.25]}
        frameloop={!isActive ? 'never' : reducedMotion ? 'demand' : 'always'}
        gl={{ antialias: canvasAttempt === 0 && !safeGraphics, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#020205']} />
        <PerformanceMonitor onDecline={() => setLowDpr(true)} onIncline={() => setLowDpr(false)} flipflops={3} onFallback={() => setLowDpr(true)} />
        <fog attach="fog" args={['#020205', 30, 200]} />
        <Stars radius={100} depth={50} count={quality === 'high' ? 3000 : 900} factor={4} saturation={1} fade speed={reducedMotion ? 0 : 0.35} />
        
        {/* Sky Elements */}
        <Moon />
        <Saturn />
        {quality === 'high' && !reducedMotion && <Spaceship />}
        <SkyClouds count={quality === 'high' ? 7 : 5} reducedMotion={reducedMotion} />
        <Snowfall count={quality === 'high' ? 2600 : 1000} reducedMotion={reducedMotion} />
        
        <SceneController 
          projects={projects} 
          experiences={experiences} 
          skills={skills}
          education={education}
          volunteer={volunteer}
          focusedVolunteerId={focusedVolunteerId}
          communityFocused={communityFocused}
          onFocusVolunteer={focusCommunity}
          onActiveExpChange={handleActiveChange}
          selectedProjectId={selectedProjectId}
          onSelectProject={handleSelectProject}
          selectedSkillId={selectedSkillId}
          onSelectSkill={handleSelectSkill}
          selectedStationCategory={selectedStationCategory}
          onSelectStation={handleSelectStation}
          focusedEducationIndex={focusedEducationIndex}
          focusedExperienceIndex={focusedExperienceIndex}
          onFocusExperience={focusExperience}
          clockFocused={clockFocused}
          onFocusClock={focusClock}
          quality={quality}
          reducedMotion={reducedMotion}
          skyline={skyline}
          profileName={profileName}
          courierPaused={courierPaused}
          courierSkip={courierSkip}
          onCourierEvent={handleCourierEvent}
        />
      </Canvas>}
      {/* Keep the vignette independent of WebGL so a device reset cannot interrupt it. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 48%, rgba(2,2,5,0.46) 100%)' }}
      />
    </div>
  );
}
