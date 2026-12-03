'use client';

import { useRef, useState, useMemo, useEffect, useLayoutEffect, useCallback } from 'react';
import type { MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Billboard, Html, Stars, Text, CameraControls, Line, PerformanceMonitor } from '@react-three/drei';
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { ContributionSkyline } from '@/lib/github';
import { ARCHETYPES, DISTRICTS, TRACK_RADIUS, centroidAnchor, landmarkSeedAngle, layoutLandmarks, resolveLandmark } from '@/lib/landmarks';
import type { Anchor, DistrictId, LandmarkSpec, Obstacle, PlacedLandmark } from '@/lib/landmarks';
import { Landmark, ThinEdges, WorkerRobot, landmarkTop } from './city/Landmark';
import { Courier } from './city/Courier';
import type { CourierEvent, CourierStop } from './city/Courier';
import {
  Briefcase,
  ChevronLeft,
  Cpu,
  ExternalLink,
  GitBranch,
  Map as MapIcon,
  MessageSquare,
  Pause,
  Play,
  Radio,
  Search,
  SkipForward,
  X,
  Zap,
} from 'lucide-react';

const COLORS = ['#00f3ff', '#ff0055', '#00ff9d', '#ffb300', '#b829ff'];

const TOUR_STEPS = [
  {
    eyebrow: 'CITY BOOT SEQUENCE',
    title: 'Cyber Metropolis',
    description: 'A living map of projects, experience, education, and technical systems.',
  },
  {
    eyebrow: 'MISSION 01 // PROJECT DISTRICTS',
    title: 'Every project is a landmark',
    description: 'Each build gets its own landmark in the district that fits it. Follow the light beams to find them all.',
  },
  {
    eyebrow: 'MISSION 02 // CAREER TRANSIT',
    title: 'Experience moves around the city',
    description: 'The transit ring connects each organization and follows the career timeline.',
  },
  {
    eyebrow: 'MISSION 03 // POWER GRID',
    title: 'Skills power real projects',
    description: 'Selecting a technology energizes every project that uses it.',
  },
  {
    eyebrow: 'MISSION COMPLETE',
    title: 'Open a communication channel',
    description: 'Continue exploring freely or transmit a message from the contact terminal.',
  },
] as const;

const EDUCATION_RADIUS = 35;

function educationAngle(index: number, count: number) {
  return (index / (count || 1)) * Math.PI * 2 + Math.PI / 4;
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

const SKYLINE_RADIUS = 58;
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

  // Inner district towers (inside the train ring), kept clear of the project landmarks.
  const fillerFits = (x: number, z: number, size: number) => {
    const r = Math.hypot(x, z);
    if (r < 9.5 || Math.abs(r - 22) < 2.2 + size) return false;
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
    const radius = 66 + random() * 8;
    buildings.push({
      x: Math.sin(angle) * radius,
      z: Math.cos(angle) * radius,
      width: 2.5 + random() * 2,
      depth: 2.5 + random() * 2,
      height: 6 + random() * 12,
      rotationY: angle,
      activity: 0.1 + random() * 0.3,
      kind: 0,
      seed: random(),
    });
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
      color += trim * 0.12;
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

      // Neon trim line along the roof edge.
      float rim = smoothstep(vHalfHeight * 2.0 - 0.18, vHalfHeight * 2.0 - 0.04, v);
      color += trim * rim * (0.6 + 0.6 * vKind);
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
  texture.anisotropy = 4;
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
      <planeGeometry args={[100, 100, 100, 100]} />
      <meshBasicMaterial color="#00f3ff" wireframe transparent opacity={0.08} />
    </mesh>
  );
}

function TrainTrack({ radius = 22 }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <ringGeometry args={[radius - 0.8, radius + 0.8, 64]} />
      <meshBasicMaterial color="#00f3ff" transparent opacity={0.15} side={THREE.DoubleSide} />
    </mesh>
  );
}

function CyberTrain({ angleRef, activeColor, radius = 22 }: { angleRef: MutableRefObject<number>, activeColor: string, radius?: number }) {
  const trainRef = useRef<THREE.Group>(null);
  const carSpacing = 2.6;

  // Reads the angle from a ref every frame, so moving the train never re-renders React.
  useFrame(() => {
    const angle = angleRef.current;
    if (trainRef.current) {
      trainRef.current.children.forEach((car, index) => {
        const angleOffset = (index * carSpacing) / radius;
        const carAngle = angle - angleOffset;

        const x = Math.sin(carAngle) * radius;
        const z = Math.cos(carAngle) * radius;

        const nextAngle = carAngle + 0.05;
        const nextX = Math.sin(nextAngle) * radius;
        const nextZ = Math.cos(nextAngle) * radius;

        car.position.set(x, 0.5, z);
        car.lookAt(nextX, 0.5, nextZ);
      });
    }
  });

  return (
    <group ref={trainRef}>
      {/* Locomotive (Index 0) */}
      <group>
        <mesh position={[0, 0.6, 0]}>
          <boxGeometry args={[1.2, 1.2, 2.5]} />
          <meshStandardMaterial color="#1a1a24" metalness={0.9} roughness={0.1} />
        </mesh>
        <mesh position={[0, 0.6, 1.26]}>
          <planeGeometry args={[0.8, 0.4]} />
          <meshBasicMaterial color={activeColor} />
        </mesh>
        <mesh position={[0, 1.0, 1.0]}>
          <boxGeometry args={[1.0, 0.4, 0.5]} />
          <meshStandardMaterial color="#000000" roughness={0} />
        </mesh>
        <pointLight position={[0, 1.0, 2.0]} color={activeColor} intensity={2} distance={15} />
      </group>

      {/* Trailing Cars (Indices 1 to 5) */}
      {[1, 2, 3, 4, 5].map((i) => (
        <group key={i}>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[1.2, 1.0, 2.3]} />
            <meshStandardMaterial color="#111115" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0.61, 0.3, 0]}>
            <planeGeometry args={[2.0, 0.1]} />
            <meshBasicMaterial color={activeColor} />
          </mesh>
          <mesh position={[-0.61, 0.3, 0]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[2.0, 0.1]} />
            <meshBasicMaterial color={activeColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ==========================================
// EXPERIENCE COMPANIES (Around City)
// ==========================================

function CompanyBuilding({ position, rotation, themeColor, isCurrent, name }: any) {
  const groupRef = useRef<THREE.Group>(null);
  const h = 8;
  const w = 4;
  const d = 4;

  useFrame((state) => {
    if (groupRef.current && isCurrent) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.015;
      groupRef.current.scale.setScalar(pulse);
    } else if (groupRef.current) {
      groupRef.current.scale.setScalar(1);
    }
  });

  return (
    <group position={position} rotation={rotation} ref={groupRef}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#08080f" emissive={themeColor} emissiveIntensity={isCurrent ? 0.35 : 0} metalness={0.9} roughness={0.15} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.05, h + 0.05, d + 0.05]} />
        <meshBasicMaterial color={themeColor} wireframe transparent opacity={isCurrent ? 0.9 : 0.12} />
      </mesh>
      
      {/* Name label */}
      <Text
        position={[0, h + 1.2, 0]}
        fontSize={0.7}
        color={isCurrent ? '#ffffff' : '#666666'}
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.04}
        outlineColor={isCurrent ? themeColor : '#222'}
      >
        {name}
      </Text>
    </group>
  );
}

function EducationBuilding({ position, rotation, color, name, type }: any) {
  const h = 10;
  const w = 4;
  const d = 4;
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#06060c" metalness={0.9} roughness={0.15} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.08, h + 0.08, d + 0.08]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.25} />
      </mesh>
      <mesh position={[0, h + 2.5, 0]}>
        <coneGeometry args={[1.2, 5, 4]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.8} />
      </mesh>
      <Text
        position={[0, h + 6.8, 0]}
        fontSize={0.4}
        color={color}
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.03}
        outlineColor="#000"
      >
        [{type}]
      </Text>
      <Text
        position={[0, h + 7.5, 0]}
        fontSize={0.6}
        color="#ffffff"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.04}
        outlineColor={color}
      >
        {name}
      </Text>
    </group>
  );
}


// ==========================================
// PROJECTS & OTHERS
// ==========================================

function ProjectHUD({ project, color, onSelect, isSelected, labelY = 6 }: any) {
  return (
    <>
      {!isSelected && (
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
      )}
      {isSelected && (
        <Html distanceFactor={12} position={[2, 3, 0]} center zIndexRange={[100, 0]}>
          <div
            className="bg-black/90 border shadow-lg p-5 rounded-lg w-96 font-mono backdrop-blur-md pointer-events-auto relative"
            style={{ borderColor: color, boxShadow: `0 0 20px ${color}66` }}
          >
            <button
              onClick={(e) => { e.stopPropagation(); onSelect(null); }}
              className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-white mb-2 pr-6">{project.title}</h3>
            {project.endpoint && (
              <div
                className="mb-3 text-xs px-2 py-1 rounded inline-block border"
                style={{ backgroundColor: `${color}22`, color: color, borderColor: `${color}55` }}
              >
                {project.endpoint}
              </div>
            )}
            <p className="text-xs text-gray-300 mb-4 h-20 overflow-y-auto custom-scrollbar">{project.description}</p>
            {project.techStack && (
              <div className="mb-4">
                <div className="text-[10px] text-gray-500 mb-1">TECH STACK</div>
                <div className="flex flex-wrap gap-1">
                  {project.techStack.map((tech: string) => (
                    <span key={tech} className="text-[10px] bg-white/5 border border-white/10 px-1.5 py-0.5 rounded text-gray-300">
                      {tech}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-2 mt-4 pt-4 border-t border-white/10 font-sans">
              {project.githubUrl && (
                <a href={project.githubUrl} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-2 py-1.5 bg-white/10 hover:bg-white/20 rounded text-white text-xs transition-colors">
                  <GitBranch size={12} /> Source
                </a>
              )}
              {project.demoUrl && (
                <a href={project.demoUrl} target="_blank" rel="noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 py-1.5 border rounded text-xs transition-colors"
                  style={{ backgroundColor: `${color}22`, borderColor: `${color}66`, color: color }}>
                  <ExternalLink size={12} /> Live Demo
                </a>
              )}
            </div>
          </div>
        </Html>
      )}
    </>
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

const CLOCK_TEXTURE_SIZE = 512;
const HOME_TIME_ZONE = 'Asia/Colombo';

function drawClockFace(context: CanvasRenderingContext2D, accent: string) {
  const size = CLOCK_TEXTURE_SIZE;
  const center = size / 2;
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

function ClockTower({ color = '#00f3ff', reducedMotion = false }: { color?: string, reducedMotion?: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  const beaconRef = useRef<THREE.Mesh>(null);

  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = CLOCK_TEXTURE_SIZE;
    canvas.height = CLOCK_TEXTURE_SIZE;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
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

  return (
    <group>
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
        <meshStandardMaterial color="#07070d" metalness={0.9} roughness={0.2} />
        <ThinEdges color={color} opacity={0.9} transparent />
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

function SceneController({ projects, experiences, skills, education, selectedProjectId, onSelectProject, selectedSkillId, onSelectSkill, selectedStationCategory, onSelectStation, onActiveExpChange, tourExperienceIndex, quality, reducedMotion, skyline, profileName, courierPaused = false, courierSkip = 0, onCourierEvent }: any) {
  const controlsRef = useRef<CameraControls>(null);
  const lite = quality !== 'high';

  // Landmarks are memoised; hand them a select callback whose identity never changes.
  const selectProjectRef = useRef(onSelectProject);
  useEffect(() => { selectProjectRef.current = onSelectProject; }, [onSelectProject]);
  const selectProject = useCallback((project: unknown) => selectProjectRef.current(project), []);

  // Courier robot: which landmark it is parked at (lights it up), forwarded to the page.
  const [courierParkedId, setCourierParkedId] = useState<string | null>(null);
  const courierEventRef = useRef(onCourierEvent);
  useEffect(() => { courierEventRef.current = onCourierEvent; }, [onCourierEvent]);
  const handleCourierEvent = useCallback((event: CourierEvent) => {
    setCourierParkedId(event.phase === 'arrived' ? event.id : null);
    courierEventRef.current?.(event);
  }, []);
  
  const [currentIndex, setCurrentIndex] = useState(-1);
  const trainAngleRef = useRef(0);

  const stateRef = useRef({ targetIndex: 0, isMoving: true, waitTimer: 0, currentAngle: 0, totalRotations: 0 });

  const activeColorIndex = Math.max(0, currentIndex) % COLORS.length;
  const activeColor = COLORS[activeColorIndex];

  // Companies layout around the track (Track radius = 22, companies at radius = 26)
  const companyPositions = useMemo(() => {
    return experiences.map((exp: any, i: number) => {
      const angle = (i / experiences.length) * Math.PI * 2;
      const radius = 26;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      return { x, z, angle, exp };
    });
  }, [experiences]);

  // Group skills by category for Power Stations
  const powerGrid = useMemo(() => {
    if (!skills || skills.length === 0) return [];
    const categories = ['Frontend', 'Backend', 'Database', 'Languages', 'DevOps', 'Tools'];
    const grid: any[] = [];
    
    categories.forEach((cat, index) => {
      const catSkills = skills.filter((s: any) => s.category === cat || (s.category === 'Tools' && cat === 'Tools'));
      if (catSkills.length > 0) {
        const color = COLORS[index % COLORS.length];
        const angle = (index / categories.length) * Math.PI * 2;
        const radius = 45; // Outer rim placement
        const psX = Math.sin(angle) * radius;
        const psZ = Math.cos(angle) * radius;
        
        const subStations = catSkills.map((skill: any, sIdx: number) => {
          const subAngle = angle + ((sIdx - (catSkills.length - 1) / 2) * 0.12);
          const subRadius = radius - 10 + ((sIdx * 37 + index * 13) % 3);
          return {
            skill,
            position: [Math.sin(subAngle) * subRadius, 0, Math.cos(subAngle) * subRadius]
          };
        });
        
        grid.push({ category: cat, color, position: [psX, 0, psZ], subStations });
      }
    });
    return grid;
  }, [skills]);

  // Project landmarks: resolve each project's kit spec, then place it in its district.
  const landmarkSpecs = useMemo(() => {
    const specs: Record<string, LandmarkSpec> = {};
    projects.forEach((project: any) => { specs[project.id] = resolveLandmark(project); });
    return specs;
  }, [projects]);

  const landmarkLayout = useMemo(() => {
    const plantPositions = new Map<string, [number, number, number]>();
    const obstacles: Obstacle[] = [{ x: 0, z: 0, r: 5.2 }]; // clock tower plinth
    for (const station of powerGrid as any[]) {
      obstacles.push({ x: station.position[0], z: station.position[2], r: 5.5 });
      for (const sub of station.subStations) {
        obstacles.push({ x: sub.position[0], z: sub.position[2], r: 1.2 });
        plantPositions.set(normalizeTechnology(sub.skill.name), sub.position);
      }
    }
    for (const company of companyPositions) obstacles.push({ x: company.x, z: company.z, r: 3 });
    const educationCount = education?.length || 0;
    for (let i = 0; i < educationCount; i++) {
      const angle = educationAngle(i, educationCount);
      obstacles.push({ x: Math.sin(angle) * EDUCATION_RADIUS, z: Math.cos(angle) * EDUCATION_RADIUS, r: 3 });
    }

    const campusAngle = educationCount > 0 ? educationAngle(0, educationCount) : Math.PI / 4;
    const devops = (powerGrid as any[]).find((station) => station.category === 'DevOps');
    const infrastructureAngle = devops ? Math.atan2(devops.position[0], devops.position[2]) : -2.1;

    const anchorFor = ({ id, spec }: { id: string, spec: LandmarkSpec }): Anchor => {
      switch (spec.district) {
        case 'plaza': return { angle: 0, radius: 14 };
        case 'finance': return { angle: -0.95, radius: 14 };
        case 'commerce': return { angle: 0.95, radius: 14 };
        case 'campus': return { angle: campusAngle, radius: 30 };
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
  }, [companyPositions, education, landmarkSpecs, powerGrid, projects]);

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
      let radius = Math.hypot(x, z) + (facesOutward ? 1 : -1) * (footprint + 1.9);
      if (Math.abs(radius - TRACK_RADIUS) < 1.3) radius = TRACK_RADIUS + (facesOutward ? -1.3 : 1.3);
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

  const skylineBuildings = useMemo(
    () => buildSkyline(skyline?.weeks ?? null, landmarkObstacles, financeClusters),
    [financeClusters, landmarkObstacles, skyline],
  );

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
  }, [profileName, projects, quality, skills, skyline, skylineBuildings]);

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

  // Handle free camera focusing on projects or skills when clicked
  useEffect(() => {
    if (controlsRef.current) {
      if (selectedProjectId && landmarkLayout[selectedProjectId]) {
        // Frame the landmark from the side its front faces, slightly off-axis.
        const placement = landmarkLayout[selectedProjectId];
        const spec = landmarkSpecs[selectedProjectId];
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
        for (const station of powerGrid as any[]) {
          for (const sub of station.subStations) {
            if (sub.skill.id === selectedSkillId) {
              foundPos = sub.position as [number, number, number];
              break;
            }
          }
          if (foundPos) break;
        }
        if (foundPos) {
          const [x, y, z] = foundPos;
          controlsRef.current.setLookAt(x - 5, 6, z + 6, x, 1, z, !reducedMotion);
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
          const [x, y, z] = foundPos;
          controlsRef.current.setLookAt(x - 10, 12, z + 15, x, 4, z, !reducedMotion);
        }
      } else if (tourExperienceIndex !== null && companyPositions[tourExperienceIndex]) {
        const company = companyPositions[tourExperienceIndex];
        controlsRef.current.setLookAt(company.x - 9, 9, company.z + 12, company.x, 4, company.z, !reducedMotion);
      } else {
        controlsRef.current.setLookAt(0, 20, 45, 0, 0, 0, !reducedMotion);
      }
    }
  }, [selectedProjectId, selectedSkillId, selectedStationCategory, landmarkLayout, landmarkSpecs, powerGrid, tourExperienceIndex, companyPositions, reducedMotion]);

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
    const { targetIndex, isMoving, waitTimer, currentAngle, totalRotations } = stateRef.current;
    
    // Target angle calculation
    const baseTargetAngle = (targetIndex / experiences.length) * Math.PI * 2;
    const actualTargetAngle = baseTargetAngle + (totalRotations * Math.PI * 2);

    if (!isMoving) {
      if (waitTimer > 0) {
        stateRef.current.waitTimer -= delta;
      } else {
        const nextIndex = targetIndex + 1;
        if (nextIndex >= experiences.length) {
          stateRef.current.totalRotations += 1;
          stateRef.current.targetIndex = 0;
        } else {
          stateRef.current.targetIndex = nextIndex;
        }
        setCurrentIndex(-1);
        stateRef.current.isMoving = true;
      }
    } else {
      const moveSpeed = 0.5;
      const newAngle = currentAngle + moveSpeed * delta;

      if (newAngle >= actualTargetAngle) {
        stateRef.current.currentAngle = actualTargetAngle;
        trainAngleRef.current = actualTargetAngle;
        setCurrentIndex(stateRef.current.targetIndex);
        stateRef.current.isMoving = false;
        stateRef.current.waitTimer = 8;
      } else {
        stateRef.current.currentAngle = newAngle;
        trainAngleRef.current = newAngle;
      }
    }
  });

  return (
    <>
      <CameraControls ref={controlsRef} maxDistance={60} minDistance={2} maxPolarAngle={Math.PI / 2 + 0.1} makeDefault />
      <ambientLight intensity={0.3} color="#00f3ff" />
      <directionalLight position={[20, 30, 10]} intensity={1.5} color="#ff0055" />
      
      <CityGrid buildings={skylineBuildings} reducedMotion={reducedMotion} />
      <GroundGrid />
      <ClockTower color={activeColor} reducedMotion={reducedMotion} />

      {billboards.map((billboard) => (
        <HoloBillboard key={billboard.week} text={billboard.text} color={billboard.color} position={billboard.position} rotationY={billboard.rotationY} seed={billboard.seed} reducedMotion={reducedMotion} />
      ))}

      <DataFlowRoutes routes={dataRoutes} reducedMotion={reducedMotion} />

      {/* Train and Track */}
      <TrainTrack radius={22} />
      <CyberTrain angleRef={trainAngleRef} activeColor={activeColor} radius={22} />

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
            Hud={ProjectHUD}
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

      {/* Perimeter Companies */}
      {companyPositions.map((cPos: any, i: number) => {
        const rotationY = cPos.angle + Math.PI; // Face the center
        return (
          <CompanyBuilding
            key={cPos.exp.id}
            position={[cPos.x, 0, cPos.z]}
            rotation={[0, rotationY, 0]}
            themeColor={COLORS[i % COLORS.length]}
            isCurrent={currentIndex === i}
            name={cPos.exp.organization}
          />
        );
      })}

      {/* Additional Landmarks */}
      {education?.map((edu: any, index: number) => {
        const angle = educationAngle(index, education.length);
        const x = Math.sin(angle) * EDUCATION_RADIUS;
        const z = Math.cos(angle) * EDUCATION_RADIUS;
        const rotationY = angle + Math.PI;
        return (
          <EducationBuilding 
            key={edu.id || index} 
            position={[x, 0, z]} 
            rotation={[0, rotationY, 0]} 
            color={edu.color || "#ff8c00"} 
            name={edu.institution || "Institution"} 
            type={edu.type || "SCHOOL"} 
          />
        );
      })}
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

function Moon() {
  return (
    <group position={[-70, 50, -100]}>
      <mesh>
        <sphereGeometry args={[12, 32, 32]} />
        <meshStandardMaterial color="#fffbe6" emissive="#fffbe6" emissiveIntensity={0.1} roughness={0.8} />
      </mesh>
      {/* Glow */}
      <mesh>
        <sphereGeometry args={[12.8, 32, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.05} />
      </mesh>
    </group>
  );
}

function Saturn() {
  const ringRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (ringRef.current) {
      ringRef.current.rotation.z += 0.002;
    }
  });

  return (
    <group position={[90, 60, -80]} rotation={[0.4, -0.2, 0.3]}>
      <mesh>
        <sphereGeometry args={[10, 32, 32]} />
        <meshStandardMaterial color="#f0d5a3" roughness={0.6} />
      </mesh>
      {/* Rings */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2.2, 0, 0]}>
        <ringGeometry args={[14, 22, 64]} />
        <meshStandardMaterial color="#d4b48c" side={THREE.DoubleSide} transparent opacity={0.8} />
      </mesh>
      <mesh rotation={[-Math.PI / 2.2, 0, 0]}>
        <ringGeometry args={[23, 24, 64]} />
        <meshStandardMaterial color="#f0d5a3" side={THREE.DoubleSide} transparent opacity={0.5} />
      </mesh>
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

export default function UnifiedCity({
  projects = [],
  experiences = [],
  skills = [],
  education = [],
  isActive = true,
  quality = 'high',
  reducedMotion = false,
  initialExperienceMode = 'free',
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
  isActive?: boolean,
  quality?: 'low' | 'high',
  reducedMotion?: boolean,
  initialExperienceMode?: 'tour' | 'free',
  skyline?: ContributionSkyline | null,
  profileName?: string,
  courierPaused?: boolean,
  courierSkip?: number,
  onCourierEvent?: (event: CourierEvent) => void,
}) {
  const [activeExp, setActiveExp] = useState<any | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedStationCategory, setSelectedStationCategory] = useState<string | null>(null);
  const [tourExperienceIndex, setTourExperienceIndex] = useState<number | null>(null);
  const [experienceMode, setExperienceMode] = useState<'tour' | 'free'>(initialExperienceMode);
  const [tourStep, setTourStep] = useState(0);
  const [tourPaused, setTourPaused] = useState(false);
  // Adaptive resolution: drop to 1x pixel ratio when the frame rate cannot keep up.
  const [lowDpr, setLowDpr] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  const handleActiveChange = useCallback((exp: any | null, color: string) => {
    setActiveExp(exp);
    setActiveColor(color);
  }, []);

  const handleSelectProject = (project: any | null) => {
    setExperienceMode('free');
    setTourExperienceIndex(null);
    setSelectedProjectId(project?.id || null);
    if (project) { setSelectedSkillId(null); setSelectedStationCategory(null); }
  };

  const handleSelectSkill = (skill: any | null) => {
    setExperienceMode('free');
    setTourExperienceIndex(null);
    setSelectedSkillId(skill?.id || null);
    if (skill) { setSelectedProjectId(null); setSelectedStationCategory(null); }
  };

  const handleSelectStation = (category: string | null) => {
    setExperienceMode('free');
    setTourExperienceIndex(null);
    setSelectedStationCategory(category);
    if (category) { setSelectedProjectId(null); setSelectedSkillId(null); }
  };

  const clearFocus = useCallback(() => {
    setSelectedProjectId(null);
    setSelectedSkillId(null);
    setSelectedStationCategory(null);
    setTourExperienceIndex(null);
  }, []);

  const applyTourStep = useCallback((step: number) => {
    const nextStep = Math.max(0, Math.min(step, TOUR_STEPS.length - 1));
    clearFocus();
    setTourStep(nextStep);

    if (nextStep === 1 && projects[0]) {
      setSelectedProjectId(projects[0].id);
    } else if (nextStep === 2 && experiences.length > 0) {
      setTourExperienceIndex(0);
    } else if (nextStep === 3 && skills[0]) {
      setSelectedSkillId(skills[0].id);
    }
  }, [clearFocus, experiences.length, projects, skills]);

  const startTour = useCallback(() => {
    applyTourStep(0);
    setTourPaused(false);
    setExperienceMode('tour');
  }, [applyTourStep]);

  const enterFreeExplore = useCallback(() => {
    clearFocus();
    setExperienceMode('free');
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

  useEffect(() => {
    if (experienceMode !== 'tour' || tourPaused || reducedMotion || tourStep >= TOUR_STEPS.length - 1) return;
    const timer = window.setTimeout(() => applyTourStep(tourStep + 1), 6500);
    return () => window.clearTimeout(timer);
  }, [applyTourStep, experienceMode, reducedMotion, tourPaused, tourStep]);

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
    { label: 'Start guided mission', meta: 'tour', icon: <Radio size={16} />, action: startTour },
    { label: 'Return to city overview', meta: 'overview map', icon: <MapIcon size={16} />, action: enterFreeExplore },
    { label: 'Inspect project core', meta: 'projects', icon: <Cpu size={16} />, action: () => handleSelectProject(projects[0] || null) },
    { label: 'Follow career transit', meta: 'experience timeline', icon: <Briefcase size={16} />, action: () => { clearFocus(); setTourExperienceIndex(0); setExperienceMode('free'); } },
    { label: 'Open skill power grid', meta: 'skills technologies', icon: <Zap size={16} />, action: () => handleSelectSkill(skills[0] || null) },
    { label: 'Open communication channel', meta: 'contact message', icon: <MessageSquare size={16} />, action: () => { setExperienceMode('free'); scrollToSection('ping'); } },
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
        <button onClick={enterFreeExplore} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-white/10 hover:text-white">
          <MapIcon size={15} /> MAP
        </button>
        <button onClick={() => handleSelectProject(projects[0] || null)} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-neon-cyan/10 hover:text-neon-cyan">
          <Cpu size={15} /> CORE
        </button>
        <button onClick={() => { clearFocus(); setTourExperienceIndex(0); setExperienceMode('free'); }} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-pink-500/10 hover:text-pink-400">
          <Briefcase size={15} /> CAREER
        </button>
        <button onClick={() => handleSelectSkill(skills[0] || null)} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-emerald-500/10 hover:text-emerald-400">
          <Zap size={15} /> GRID
        </button>
        <button onClick={() => scrollToSection('ping')} className="flex items-center gap-2 rounded-md px-3 py-2 text-white/70 transition hover:bg-amber-500/10 hover:text-amber-300">
          <MessageSquare size={15} /> PING
        </button>
      </nav>

      <button
        onClick={() => setCommandOpen(true)}
        className="absolute right-4 top-4 z-[130] flex items-center gap-2 rounded-lg border border-white/10 bg-black/70 px-3 py-2 font-mono text-sm text-white/70 backdrop-blur-md transition hover:border-neon-cyan/40 hover:text-neon-cyan"
        aria-label="Open command navigation"
      >
        <Search size={15} /> <span className="hidden sm:inline">COMMAND</span> <kbd className="rounded border border-white/15 px-1.5 py-0.5 text-xs">/</kbd>
      </button>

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

      {experienceMode === 'tour' && (
        <div className="absolute bottom-5 left-1/2 z-[180] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 rounded-xl border border-neon-cyan/30 bg-black/85 p-4 shadow-[0_0_40px_rgba(0,243,255,0.12)] backdrop-blur-md md:p-5">
          <div className="mb-3 flex items-start justify-between gap-4">
            <div>
              <p className="mb-1 font-mono text-xs tracking-[0.18em] text-neon-cyan">{TOUR_STEPS[tourStep].eyebrow}</p>
              <h3 className="text-lg font-bold text-white md:text-xl">{TOUR_STEPS[tourStep].title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-300">{TOUR_STEPS[tourStep].description}</p>
            </div>
            <button onClick={enterFreeExplore} className="rounded p-2 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Exit guided tour"><X size={18} /></button>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex flex-1 gap-1" aria-label={`Tour step ${tourStep + 1} of ${TOUR_STEPS.length}`}>
              {TOUR_STEPS.map((step, index) => (
                <button
                  key={step.eyebrow}
                  onClick={() => applyTourStep(index)}
                  className={`h-1.5 flex-1 rounded-full transition ${index <= tourStep ? 'bg-neon-cyan shadow-[0_0_8px_#00f3ff]' : 'bg-white/15'}`}
                  aria-label={`Go to tour step ${index + 1}`}
                />
              ))}
            </div>
            {tourStep === TOUR_STEPS.length - 1 ? (
              <button onClick={() => { setExperienceMode('free'); scrollToSection('ping'); }} className="rounded-md border border-neon-cyan/50 bg-neon-cyan/10 px-3 py-2 font-mono text-xs font-bold text-neon-cyan hover:bg-neon-cyan/20">
                OPEN CHANNEL
              </button>
            ) : (
              <>
                <button onClick={() => setTourPaused((paused) => !paused)} className="rounded-md border border-white/10 p-2 text-white/70 hover:bg-white/10 hover:text-white" aria-label={tourPaused ? 'Resume guided tour' : 'Pause guided tour'}>
                  {tourPaused ? <Play size={16} /> : <Pause size={16} />}
                </button>
                <button onClick={() => applyTourStep(tourStep + 1)} className="rounded-md border border-white/10 p-2 text-white/70 hover:bg-white/10 hover:text-white" aria-label="Next guided tour step">
                  <SkipForward size={16} />
                </button>
              </>
            )}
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
      <div className={`absolute bottom-8 left-1/2 z-[200] -translate-x-1/2 transition-all duration-500 ${experienceMode !== 'tour' && (selectedProjectId || selectedSkillId || selectedStationCategory || tourExperienceIndex !== null) ? 'opacity-100 translate-y-0' : 'pointer-events-none translate-y-10 opacity-0'}`}>
        <button
          onClick={enterFreeExplore}
          className="flex items-center gap-2 bg-black/80 border border-neon-cyan text-neon-cyan px-6 py-3 rounded font-mono hover:bg-neon-cyan/20 hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,243,255,0.2)]"
        >
          <ChevronLeft size={16} /> RETURN TO OVERVIEW
        </button>
      </div>

      <Canvas
        camera={{ position: [0, 20, 45], fov: 50 }}
        dpr={quality === 'high' && !lowDpr ? [1, 1.5] : 1}
        frameloop={!isActive ? 'never' : reducedMotion ? 'demand' : 'always'}
        gl={{ antialias: quality === 'high', powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#020205']} />
        <PerformanceMonitor onDecline={() => setLowDpr(true)} onIncline={() => setLowDpr(false)} flipflops={3} onFallback={() => setLowDpr(true)} />
        <fog attach="fog" args={['#020205', 30, 200]} />
        <Stars radius={100} depth={50} count={quality === 'high' ? 3000 : 900} factor={4} saturation={1} fade speed={reducedMotion ? 0 : 0.35} />
        
        {/* Sky Elements */}
        <Moon />
        {quality === 'high' && <Saturn />}
        {quality === 'high' && !reducedMotion && <Spaceship />}
        
        <SceneController 
          projects={projects} 
          experiences={experiences} 
          skills={skills}
          education={education}
          onActiveExpChange={handleActiveChange}
          selectedProjectId={selectedProjectId}
          onSelectProject={handleSelectProject}
          selectedSkillId={selectedSkillId}
          onSelectSkill={handleSelectSkill}
          selectedStationCategory={selectedStationCategory}
          onSelectStation={handleSelectStation}
          tourExperienceIndex={tourExperienceIndex}
          quality={quality}
          reducedMotion={reducedMotion}
          skyline={skyline}
          profileName={profileName}
          courierPaused={courierPaused}
          courierSkip={courierSkip}
          onCourierEvent={onCourierEvent}
        />

        {quality === 'high' && (
          <EffectComposer>
            <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} mipmapBlur intensity={1.35} />
            <Noise opacity={0.025} />
            <Vignette eskil={false} offset={0.1} darkness={1.2} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}
