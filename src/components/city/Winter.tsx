'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Obstacle } from '@/lib/landmarks';
import { SERVICE_LANE_RADIUS, TRACK_RADIUS } from '@/lib/landmarks';

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

// ==========================================
// Snowfall: one Points draw call, animated entirely on the GPU.
// ==========================================

const SNOW_AREA = 170;
const SNOW_HEIGHT = 70;

const snowVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSpeed;
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    // Fall and wrap back to the top of the snow volume.
    p.y = mod(p.y - uTime * aSpeed, ${SNOW_HEIGHT.toFixed(1)}) - 2.0;
    // Gentle wind sway.
    p.x += sin(uTime * 0.6 + aPhase) * 0.9 + uTime * 0.25;
    p.z += cos(uTime * 0.45 + aPhase * 1.3) * 0.7;
    p.x = mod(p.x + ${(SNOW_AREA / 2).toFixed(1)}, ${SNOW_AREA.toFixed(1)}) - ${(SNOW_AREA / 2).toFixed(1)};

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float depth = -mvPosition.z;
    gl_PointSize = aSize * uPixelRatio * (60.0 / max(depth, 1.0));
    // Fade near the ground and far away so flakes never pop.
    vAlpha = smoothstep(-2.0, 1.0, p.y) * (1.0 - smoothstep(90.0, 150.0, depth));
  }
`;

const snowFragmentShader = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float flake = smoothstep(0.5, 0.15, d);
    if (flake < 0.01) discard;
    gl_FragColor = vec4(vec3(0.85, 0.9, 1.0), flake * vAlpha * 0.85);
  }
`;

export function Snowfall({ count = 3000, reducedMotion = false }: { count?: number; reducedMotion?: boolean }) {
  const geometry = useMemo(() => {
    const random = seededRandom(2024 + count);
    const positions = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (random() - 0.5) * SNOW_AREA;
      positions[i * 3 + 1] = random() * SNOW_HEIGHT;
      positions[i * 3 + 2] = (random() - 0.5) * SNOW_AREA;
      speed[i] = 1.6 + random() * 2.2;
      size[i] = 2 + random() * 3.5;
      phase[i] = random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, SNOW_HEIGHT / 2, 0), SNOW_AREA);
    return g;
  }, [count]);

  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
    vertexShader: snowVertexShader,
    fragmentShader: snowFragmentShader,
    transparent: true,
    depthWrite: false,
  }), []);

  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  const pointsRef = useRef<THREE.Points>(null);
  useFrame((state) => {
    const uniforms = (pointsRef.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    if (!uniforms) return;
    uniforms.uPixelRatio.value = state.gl.getPixelRatio();
    if (!reducedMotion) uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />;
}

// ==========================================
// Snow-covered ground with soft drifts.
// ==========================================

function useSnowTexture() {
  const texture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#9aa6b8';
    ctx.fillRect(0, 0, size, size);
    // Drifts: soft light and shadow blobs.
    const rand = seededRandom(7);
    for (let i = 0; i < 260; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 10 + rand() * 50;
      const light = rand() > 0.5;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, light ? 'rgba(235,242,255,0.35)' : 'rgba(60,72,95,0.25)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Sparkles.
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.2 + rand() * 0.5})`;
      ctx.fillRect(rand() * size, rand() * size, 1, 1);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 8);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function SnowGround() {
  const texture = useSnowTexture();
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]} renderOrder={-1}>
      <circleGeometry args={[100, 96]} />
      {/* Dimmed so the moonlit snow stays below the bloom threshold and the neon still reads. */}
      <meshBasicMaterial map={texture} color="#56647a" />
    </mesh>
  );
}

// ==========================================
// Snowmen and a Christmas tree, merged into a handful of draw calls.
// ==========================================

type Part = { geometry: THREE.BufferGeometry; color: string; position?: [number, number, number]; rotation?: [number, number, number]; scale?: [number, number, number] };

const BAKE_LIGHT = new THREE.Vector3(0.35, 0.8, 0.45).normalize();

/**
 * Merges primitive parts into one unlit geometry with vertex colours.
 * Lighting is baked in once, so the result renders with a cheap MeshBasicMaterial.
 */
function mergeParts(parts: Part[]) {
  const color = new THREE.Color();
  const normal = new THREE.Vector3();
  const prepared = parts.map(({ geometry, color: hex, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] }) => {
    const g = geometry;
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(...scale),
    ));
    g.deleteAttribute('uv');
    const normals = g.getAttribute('normal');
    const colors = new Float32Array(normals.count * 3);
    color.set(hex);
    for (let i = 0; i < normals.count; i++) {
      normal.fromBufferAttribute(normals, i);
      const shade = 0.55 + 0.45 * Math.max(normal.dot(BAKE_LIGHT), 0);
      colors[i * 3] = color.r * shade;
      colors[i * 3 + 1] = color.g * shade;
      colors[i * 3 + 2] = color.b * shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const merged = mergeGeometries(prepared, false)!;
  prepared.forEach((g) => g.dispose());
  merged.computeBoundingSphere();
  return merged;
}

const SNOW_WHITE = '#c9d4e4';
const COAL = '#111116';

function snowmanBodyGeometry() {
  return mergeParts([
    { geometry: new THREE.SphereGeometry(0.62, 16, 12), color: SNOW_WHITE, position: [0, 0.55, 0] },
    { geometry: new THREE.SphereGeometry(0.45, 16, 12), color: SNOW_WHITE, position: [0, 1.38, 0] },
    { geometry: new THREE.SphereGeometry(0.32, 16, 12), color: SNOW_WHITE, position: [0, 2.0, 0] },
    ...[1.25, 1.42, 1.59].map((y): Part => ({ geometry: new THREE.SphereGeometry(0.045, 6, 4), color: COAL, position: [0, y, 0.43 - Math.abs(y - 1.38) * 0.35] })),
    ...[-0.11, 0.11].map((x): Part => ({ geometry: new THREE.SphereGeometry(0.04, 6, 4), color: COAL, position: [x, 2.08, 0.27] })),
    { geometry: new THREE.ConeGeometry(0.05, 0.28, 8), color: '#ff7a1a', position: [0, 2.0, 0.42], rotation: [Math.PI / 2, 0, 0] },
    { geometry: new THREE.CylinderGeometry(0.36, 0.36, 0.04, 16), color: COAL, position: [0, 2.29, 0] },
    { geometry: new THREE.CylinderGeometry(0.22, 0.24, 0.4, 16), color: COAL, position: [0, 2.5, 0] },
    ...[-1, 1].map((side): Part => ({ geometry: new THREE.CylinderGeometry(0.025, 0.035, 0.7, 5), color: '#4a2e1a', position: [side * 0.68, 1.5, 0], rotation: [0, 0, side * -1.0] })),
  ]);
}

/** Scarf and hat band: white here, tinted per snowman with instance colours. */
function snowmanScarfGeometry() {
  return mergeParts([
    { geometry: new THREE.TorusGeometry(0.3, 0.07, 6, 16), color: '#ffffff', position: [0, 1.74, 0], rotation: [Math.PI / 2, 0, 0] },
    { geometry: new THREE.BoxGeometry(0.12, 0.34, 0.04), color: '#ffffff', position: [0.16, 1.55, 0.26], rotation: [0.2, 0, 0.15] },
    { geometry: new THREE.CylinderGeometry(0.245, 0.245, 0.07, 16), color: '#ffffff', position: [0, 2.34, 0] },
  ]);
}

const TREE_TIERS = [
  { y: 1.9, r: 2.2, h: 2.2 },
  { y: 3.1, r: 1.7, h: 1.9 },
  { y: 4.2, r: 1.15, h: 1.6 },
  { y: 5.1, r: 0.65, h: 1.2 },
];

const GIFTS: { p: [number, number, number]; c: string; s: number }[] = [
  { p: [1.3, 0.25, 0.9], c: '#d8203f', s: 0.5 },
  { p: [-1.1, 0.2, 1.1], c: '#00a8d8', s: 0.4 },
  { p: [0.4, 0.18, 1.6], c: '#2bc86b', s: 0.36 },
  { p: [-1.4, 0.22, -0.6], c: '#e0b52f', s: 0.44 },
];

function treeGeometry() {
  return mergeParts([
    { geometry: new THREE.CylinderGeometry(0.25, 0.32, 0.9, 8), color: '#4a2e1a', position: [0, 0.45, 0] },
    ...TREE_TIERS.flatMap((tier): Part[] => [
      { geometry: new THREE.ConeGeometry(tier.r, tier.h, 14), color: '#12683a', position: [0, tier.y, 0] },
      // Snow dusting on each tier
      { geometry: new THREE.ConeGeometry(tier.r * 0.64, tier.h * 0.64, 14), color: '#9fb0c4', position: [0, tier.y + tier.h * 0.18, 0] },
    ]),
    ...GIFTS.flatMap((gift, i): Part[] => {
      const rotation: [number, number, number] = [0, i * 0.7, 0];
      return [
        { geometry: new THREE.BoxGeometry(gift.s, gift.s, gift.s), color: gift.c, position: gift.p, rotation },
        { geometry: new THREE.BoxGeometry(gift.s * 1.02, gift.s * 1.02, gift.s * 0.18), color: '#fff4d6', position: gift.p, rotation },
        { geometry: new THREE.BoxGeometry(gift.s * 0.18, gift.s * 1.02, gift.s * 1.02), color: '#fff4d6', position: gift.p, rotation },
      ];
    }),
  ]);
}

const ORNAMENT_COLORS = ['#ff2a4f', '#ffd23f', '#00f3ff', '#ff3dd2', '#3dff8b'];
const STAR_COLOR = new THREE.Color('#ffd23f').multiplyScalar(2.2);

function ChristmasTree({ x, z, reducedMotion }: { x: number; z: number; reducedMotion: boolean }) {
  const starRef = useRef<THREE.Mesh>(null);
  const lightsRef = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => treeGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const ornaments = useMemo(() => {
    const rand = seededRandom(11);
    const items: { position: [number, number, number]; color: THREE.Color }[] = [];
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const radius = (1 - t) * 1.9 + 0.2;
      const angle = i * 2.4 + rand() * 0.4;
      items.push({
        position: [Math.sin(angle) * radius, 1.0 + t * 4.2, Math.cos(angle) * radius],
        color: new THREE.Color(ORNAMENT_COLORS[i % ORNAMENT_COLORS.length]),
      });
    }
    return items;
  }, []);

  useEffect(() => {
    const mesh = lightsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    ornaments.forEach((o, i) => {
      dummy.position.set(...o.position);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.copy(o.color).multiplyScalar(1.6));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [ornaments]);

  const scratch = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    const star = starRef.current;
    if (star) {
      star.rotation.y = t * 0.8;
      star.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
    }
    const mesh = lightsRef.current;
    if (mesh?.instanceColor) {
      ornaments.forEach((o, i) => {
        mesh.setColorAt(i, scratch.copy(o.color).multiplyScalar(0.6 + 0.9 * (0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.7))));
      });
      mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group position={[x, 0, z]}>
      <mesh geometry={geometry}>
        <meshBasicMaterial vertexColors />
      </mesh>
      <instancedMesh ref={lightsRef} args={[undefined, undefined, ornaments.length]}>
        <sphereGeometry args={[0.1, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh ref={starRef} position={[0, 6.0, 0]}>
        <octahedronGeometry args={[0.38, 0]} />
        <meshBasicMaterial color={STAR_COLOR} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Snowmen({ snowmen }: { snowmen: { x: number; z: number; rotationY: number; scale: number; scarf: string }[] }) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const scarfRef = useRef<THREE.InstancedMesh>(null);
  const body = useMemo(() => snowmanBodyGeometry(), []);
  const scarf = useMemo(() => snowmanScarfGeometry(), []);
  useEffect(() => () => { body.dispose(); scarf.dispose(); }, [body, scarf]);

  useLayoutEffect(() => {
    const bodyMesh = bodyRef.current;
    const scarfMesh = scarfRef.current;
    if (!bodyMesh || !scarfMesh) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    snowmen.forEach((s, i) => {
      dummy.position.set(s.x, 0, s.z);
      dummy.rotation.set(0, s.rotationY, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      bodyMesh.setMatrixAt(i, dummy.matrix);
      scarfMesh.setMatrixAt(i, dummy.matrix);
      scarfMesh.setColorAt(i, color.set(s.scarf));
    });
    for (const mesh of [bodyMesh, scarfMesh]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (scarfMesh.instanceColor) scarfMesh.instanceColor.needsUpdate = true;
  }, [snowmen]);

  if (snowmen.length === 0) return null;
  return (
    <>
      <instancedMesh key={`body-${snowmen.length}`} ref={bodyRef} args={[body, undefined, snowmen.length]}>
        <meshBasicMaterial vertexColors />
      </instancedMesh>
      <instancedMesh key={`scarf-${snowmen.length}`} ref={scarfRef} args={[scarf, undefined, snowmen.length]}>
        <meshBasicMaterial vertexColors />
      </instancedMesh>
    </>
  );
}

const SCARF_COLORS = ['#ff2a4f', '#00f3ff', '#3dff8b', '#ffd23f', '#ff3dd2'];

/** Finds open ground for the snowmen and the plaza tree, clear of every footprint in the city. */
function placeDecorations(obstacles: Obstacle[], count: number) {
  const spots: { x: number; z: number }[] = [];
  const fits = (x: number, z: number, size: number) => {
    const r = Math.hypot(x, z);
    if (Math.abs(r - TRACK_RADIUS) < 1.8 + size || Math.abs(r - SERVICE_LANE_RADIUS) < 1.4 + size) return false;
    return obstacles.every((o) => Math.hypot(o.x - x, o.z - z) >= o.r + size + 0.6)
      && spots.every((s) => Math.hypot(s.x - x, s.z - z) >= 7);
  };

  // Christmas tree by the clock tower, angled toward the default camera.
  let tree: { x: number; z: number } | null = null;
  for (const angle of [0.55, -0.55, 0.9, -0.9, 1.4, -1.4, 2.2, -2.2]) {
    for (const radius of [7.6, 8.4, 11, 13]) {
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      if (fits(x, z, 2.3)) { tree = { x, z }; break; }
    }
    if (tree) break;
  }
  if (tree) spots.push(tree);

  const snowmen: { x: number; z: number; rotationY: number; scale: number; scarf: string }[] = [];
  const radii = [12, 27, 16, 36, 24, 44, 30, 14, 50, 40];
  for (let i = 0; i < 120 && snowmen.length < count; i++) {
    const angle = i * 2.39996 + 0.3; // golden angle spreads them around the city
    const radius = radii[i % radii.length] + (i % 3) * 1.5;
    const x = Math.sin(angle) * radius;
    const z = Math.cos(angle) * radius;
    if (!fits(x, z, 0.9)) continue;
    spots.push({ x, z });
    snowmen.push({
      x, z,
      // Face roughly toward the city centre, with a little personality.
      rotationY: Math.atan2(-x, -z) + Math.sin(i * 3.1) * 0.5,
      scale: 0.9 + ((i * 37) % 10) / 25,
      scarf: SCARF_COLORS[snowmen.length % SCARF_COLORS.length],
    });
  }
  return { tree, snowmen };
}

export function WinterDecorations({ obstacles, reducedMotion }: { obstacles: Obstacle[]; reducedMotion: boolean }) {
  const { tree, snowmen } = useMemo(() => placeDecorations(obstacles, 9), [obstacles]);
  return (
    <>
      {tree && <ChristmasTree x={tree.x} z={tree.z} reducedMotion={reducedMotion} />}
      <Snowmen snowmen={snowmen} />
    </>
  );
}

// ==========================================
// A few soft night clouds: one instanced, camera-facing draw call.
// ==========================================

const CLOUD_DRIFT_RANGE = 320;

const cloudVertexShader = /* glsl */ `
  uniform float uTime;
  attribute float aSpeed;
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;

  void main() {
    vUv = uv;
    vSeed = aSeed;
    vec3 center = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
    // Slow drift across the sky, wrapping around.
    center.x = mod(center.x + uTime * aSpeed + ${(CLOUD_DRIFT_RANGE / 2).toFixed(1)}, ${CLOUD_DRIFT_RANGE.toFixed(1)}) - ${(CLOUD_DRIFT_RANGE / 2).toFixed(1)};
    vec4 mvPosition = viewMatrix * modelMatrix * vec4(center, 1.0);
    mvPosition.xy += position.xy * size;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const cloudFragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  varying vec2 vUv;
  varying float vSeed;

  void main() {
    // Mirror some clouds so the shared texture doesn't repeat visibly.
    vec2 uv = vec2(vSeed > 0.5 ? 1.0 - vUv.x : vUv.x, vUv.y);
    float density = texture2D(uMap, uv).a;
    if (density < 0.01) discard;
    // Moonlit tops, dark undersides.
    vec3 color = mix(vec3(0.06, 0.07, 0.1), vec3(0.32, 0.36, 0.45), smoothstep(0.3, 0.8, vUv.y));
    // Density breathes very slowly.
    float alpha = min(density * 1.6, 1.0) * (0.6 + 0.06 * sin(uTime * 0.2 + vSeed * 20.0));
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

function useCloudTexture() {
  const texture = useMemo(() => {
    const width = 512;
    const height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    const rand = seededRandom(91);
    // A cluster of soft puffs, denser and taller in the middle.
    for (let i = 0; i < 46; i++) {
      const t = rand();
      const x = width * (0.15 + 0.7 * t);
      const bulge = Math.sin(t * Math.PI);
      const y = height * (0.62 - bulge * 0.18 + (rand() - 0.5) * 0.12);
      const r = height * (0.12 + bulge * 0.2 + rand() * 0.08);
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, 'rgba(255,255,255,0.32)');
      gradient.addColorStop(0.6, 'rgba(255,255,255,0.12)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function setShaderTime(mesh: THREE.Mesh | null, time: number) {
  const uniforms = (mesh?.material as THREE.ShaderMaterial | undefined)?.uniforms;
  if (uniforms) uniforms.uTime.value = time;
}

export function SkyClouds({ count = 7, reducedMotion = false }: { count?: number; reducedMotion?: boolean }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const texture = useCloudTexture();

  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMap: { value: null } },
    vertexShader: cloudVertexShader,
    fragmentShader: cloudFragmentShader,
    transparent: true,
    depthWrite: false,
  }), []);
  useEffect(() => () => material.dispose(), [material]);

  // Bind the texture before the first frame: a null sampler fails shader validation.
  useLayoutEffect(() => {
    const shader = meshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (shader) shader.uniforms.uMap.value = texture;
  }, [texture, material]);

  const attributes = useMemo(() => {
    const rand = seededRandom(404 + count);
    return {
      speed: new Float32Array(Array.from({ length: count }, () => 0.35 + rand() * 0.5)),
      seed: new Float32Array(Array.from({ length: count }, () => rand())),
    };
  }, [count]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const rand = seededRandom(17 + count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      // Spread around the city beyond the skyline, low enough to show above it from the default view.
      const angle = (i / count) * Math.PI * 2 + rand() * 0.6;
      const radius = 88 + rand() * 40;
      const width = 34 + rand() * 26;
      dummy.position.set(Math.sin(angle) * radius, 30 + rand() * 14, Math.cos(angle) * radius);
      dummy.scale.set(width, width * (0.4 + rand() * 0.12), 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [count]);

  useFrame((state) => {
    if (!reducedMotion) setShaderTime(meshRef.current, state.clock.elapsedTime);
  });

  return (
    <instancedMesh key={count} ref={meshRef} args={[undefined, undefined, count]} material={material} frustumCulled={false} renderOrder={-2}>
      <planeGeometry args={[1, 1]}>
        <instancedBufferAttribute attach="attributes-aSpeed" args={[attributes.speed, 1]} />
        <instancedBufferAttribute attach="attributes-aSeed" args={[attributes.seed, 1]} />
      </planeGeometry>
    </instancedMesh>
  );
}
