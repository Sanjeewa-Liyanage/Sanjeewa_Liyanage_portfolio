'use client';

// Renders any project as a landmark from its resolved LandmarkSpec:
// archetype silhouette + modules on the archetype's attachment slots + emblem + beacon.
// Adding a project never needs new code here; only a new *kind* of building would.

import { createContext, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { EMBLEM_ICONS } from '@/lib/emblem-icons';
import type { ArchetypeId, LandmarkSpec, ModuleId, PlacedLandmark } from '@/lib/landmarks';

type V3 = [number, number, number];

// ==========================================
// SHARED PIECES
// ==========================================

export function WorkerRobot({ position = [0, 0, 0], color, phase, walking = false, patrolRadius = 4 }: {
  position?: V3;
  color: string;
  phase: number;
  walking?: boolean;
  patrolRadius?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const robot = ref.current;
    if (!robot) return;
    const t = state.clock.elapsedTime;
    const hop = Math.abs(Math.sin(t * 5 + phase)) * 0.1;
    if (walking) {
      // Patrols a circle in the parent's local space and faces along the path.
      const angle = t * 0.5 + phase;
      robot.position.set(position[0] + Math.sin(angle) * patrolRadius, position[1] + hop, position[2] + Math.cos(angle) * patrolRadius);
      robot.rotation.y = angle + Math.PI / 2;
    } else {
      robot.rotation.y = t * 2 + phase;
      robot.position.y = position[1] + hop;
    }
  });
  return (
    <group position={position} ref={ref}>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[0.2, 0.4, 0.2]} />
        <meshStandardMaterial color="#444" />
      </mesh>
      <mesh position={[0, 0.5, 0]}>
        <sphereGeometry args={[0.12]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

// --- Shared GPU resources -------------------------------------------------
// One unit box (and its edge lines) is scaled for every block and neon strip, instead of
// allocating a geometry per mesh. Edge outlines are thin GL lines, not fat screen-space lines.
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_BOX_EDGES = new THREE.EdgesGeometry(UNIT_BOX);
const EDGE_CACHE = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
const noRaycast = () => null;

function edgesOf(geometry: THREE.BufferGeometry) {
  let edges = EDGE_CACHE.get(geometry);
  if (!edges) {
    edges = new THREE.EdgesGeometry(geometry, 15);
    EDGE_CACHE.set(geometry, edges);
  }
  return edges;
}

/** Per-landmark materials, shared by every block of that landmark. */
interface Skin {
  body: THREE.MeshStandardMaterial;
  edge: THREE.LineBasicMaterial;
  accentBody: THREE.MeshStandardMaterial;
  accentEdge: THREE.LineBasicMaterial;
}
const SkinContext = createContext<Skin | null>(null);

function useSkin() {
  const skin = useContext(SkinContext);
  if (!skin) throw new Error('Landmark parts must render inside <Landmark>');
  return skin;
}

function useSkinMaterials(color: string, accent: string, glow: number): Skin {
  const skin = useMemo(() => {
    const body = (tone: string) => new THREE.MeshStandardMaterial({ color: '#0b0b16', emissive: tone, emissiveIntensity: 0.05 + glow * 0.12, metalness: 0.85, roughness: 0.25 });
    const edge = (tone: string) => new THREE.LineBasicMaterial({ color: tone, transparent: true, opacity: 0.3 + glow * 0.6 });
    return { body: body(color), edge: edge(color), accentBody: body(accent), accentEdge: edge(accent) };
  }, [accent, color, glow]);
  useEffect(() => () => Object.values(skin).forEach((material) => material.dispose()), [skin]);
  return skin;
}

/** Landmark body material, as a JSX child of a mesh. */
function SkinMaterial() {
  return <primitive object={useSkin().body} attach="material" />;
}

/**
 * Thin outline of the parent mesh's geometry. Uses the landmark skin unless a colour is given.
 * Much cheaper than the drei Edges helper (LineSegments2), which is one fat-line mesh per outline.
 */
export function ThinEdges({ color, opacity = 1 }: { color?: THREE.ColorRepresentation; opacity?: number; transparent?: boolean }) {
  const skin = useContext(SkinContext);
  const ref = useRef<THREE.LineSegments>(null);
  const own = useMemo(
    () => (color === undefined ? null : new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity })),
    [color, opacity],
  );
  useEffect(() => () => own?.dispose(), [own]);
  useLayoutEffect(() => {
    const line = ref.current;
    const parent = line?.parent as THREE.Mesh | null;
    if (line && parent?.geometry) line.geometry = edgesOf(parent.geometry);
  }, []);
  const material = own ?? skin?.edge;
  if (!material) return null;
  return <lineSegments ref={ref} material={material} raycast={noRaycast} />;
}

function Block({ size, position, rotation, tone = 'main' }: { size: V3; position: V3; rotation?: V3; tone?: 'main' | 'accent' }) {
  const skin = useSkin();
  return (
    <group position={position} rotation={rotation} scale={size}>
      <mesh geometry={UNIT_BOX} material={tone === 'main' ? skin.body : skin.accentBody} />
      <lineSegments geometry={UNIT_BOX_EDGES} material={tone === 'main' ? skin.edge : skin.accentEdge} raycast={noRaycast} />
    </group>
  );
}

function Neon({ size, position, color, opacity = 1, rotation }: { size: V3; position: V3; color: string; opacity?: number; rotation?: V3 }) {
  return (
    <mesh geometry={UNIT_BOX} position={position} rotation={rotation} scale={size}>
      <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} toneMapped={false} />
    </mesh>
  );
}

interface CanvasTextureOptions { repeatX?: number; pixelated?: boolean }

/** Draws once into a canvas texture; redraws (new texture) whenever `deps` change. */
function useCanvasTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void, deps: unknown[], options: CanvasTextureOptions = {}) {
  const { repeatX, pixelated } = options;
  const depsKey = JSON.stringify(deps);
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (context) draw(context);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    if (repeatX) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, 1);
    }
    if (pixelated) {
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
    }
    return texture;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, repeatX, pixelated, depsKey]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function mulberry32(seed: number) {
  let state = Math.floor(seed * 4294967296) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shortTitle(title: string) {
  const head = title.split(/\s[-–—:]\s|\s\(/)[0].trim();
  return head.length > 16 ? head.split(/\s+/).map((word) => word[0]).join('').toUpperCase() : head.toUpperCase();
}

// ==========================================
// ARCHETYPE FRAMES (attachment slots)
// ==========================================

interface Facade { position: V3; rotationY: number; width: number }
interface Frame {
  /** Highest point of the silhouette. */
  top: number;
  roof: V3[];
  facade: Facade[];
  ground: V3[];
  band: { y: number; r: number; z: number };
  aura: number;
  /** Bounding box used by the construction scaffolding. */
  bounds: { w: number; d: number; z: number };
}

function towerHeights(spec: LandmarkSpec) {
  const h = 7 + spec.scale * 5 + spec.seed * 1.5;
  return { shaft: h * 0.6, mid: h * 0.28, crown: h * 0.12 };
}

export function frameFor(spec: LandmarkSpec): Frame {
  switch (spec.archetype) {
    case 'tower': {
      const { shaft, mid, crown } = towerHeights(spec);
      const roofY = 1 + shaft + mid + crown;
      return {
        top: roofY + 1.6,
        roof: [[0, roofY, 0], [0, 1 + shaft, 0.75], [0, 1 + shaft + mid, -0.4]],
        facade: [
          { position: [0, 1 + shaft * 0.42, 1.23], rotationY: 0, width: 1.9 },
          { position: [1.23, 1 + shaft * 0.42, 0], rotationY: Math.PI / 2, width: 1.9 },
        ],
        ground: [[-2.7, 0, 1], [2.7, 0, 1], [-2.6, 0, -1.6], [2.6, 0, -1.6]],
        band: { y: 1 + shaft * 0.82, r: 2.1, z: 0 },
        aura: 3.2,
        bounds: { w: 3.6, d: 3.6, z: 0 },
      };
    }
    case 'hall':
      return {
        top: 3.2,
        roof: [[0, 2.7, -3.9], [-2.8, 2.7, -2.8], [2.8, 2.7, -2.8]],
        facade: [
          { position: [-1.7, 1.75, -3.25], rotationY: 0.45, width: 1.6 },
          { position: [1.7, 1.75, -3.25], rotationY: -0.45, width: 1.6 },
        ],
        ground: [[-3.7, 0, 2.3], [3.7, 0, 2.3], [-4.6, 0, -0.6], [4.6, 0, -0.6]],
        band: { y: 3.6, r: 4.5, z: 0 },
        aura: 4.8,
        bounds: { w: 8.4, d: 8.4, z: 0 },
      };
    case 'campus':
      return {
        top: 4.1,
        roof: [[0, 3.95, -0.6], [2.9, 2.3, -0.4], [-2.9, 1.9, -0.4]],
        facade: [
          { position: [-2.9, 1.0, 0.82], rotationY: 0, width: 1.4 },
          { position: [0, 1.5, 0.98], rotationY: 0, width: 2.2 },
        ],
        ground: [[-4.1, 0, 1.9], [4.1, 0, 1.9], [-3.9, 0, -2.2], [3.9, 0, -2.2]],
        band: { y: 2.6, r: 3.9, z: 0 },
        aura: 4.4,
        bounds: { w: 7.8, d: 4, z: 0 },
      };
    case 'vault':
      return {
        top: 3.4,
        roof: [[0, 3.05, -0.3], [1.1, 3.05, -0.8], [-1.1, 3.05, -0.8]],
        facade: [
          { position: [1.47, 1.6, 1.47], rotationY: Math.PI / 4, width: 1.2 },
          { position: [-1.47, 1.6, 1.47], rotationY: -Math.PI / 4, width: 1.2 },
        ],
        ground: [[-3.3, 0, 0.6], [3.3, 0, 0.6], [-2.6, 0, -2.6], [2.6, 0, -2.6]],
        band: { y: 2.6, r: 2.9, z: 0 },
        aura: 3.6,
        bounds: { w: 5, d: 5, z: 0 },
      };
    case 'market':
      return {
        top: 3.5,
        roof: [[0, 2.4, -0.9], [1.6, 2.4, -1], [-1.6, 2.4, -1]],
        facade: [
          { position: [2.31, 1.3, -0.2], rotationY: Math.PI / 2, width: 1.9 },
          { position: [-2.31, 1.3, -0.2], rotationY: -Math.PI / 2, width: 1.9 },
        ],
        ground: [[-3.4, 0, 1.9], [3.4, 0, 1.9], [-3.4, 0, -1.6], [3.4, 0, -1.6]],
        band: { y: 3.1, r: 3.3, z: 0 },
        aura: 3.8,
        bounds: { w: 5.4, d: 4, z: 0 },
      };
    case 'bridge':
      return {
        top: 7.6,
        roof: [[0, 7, 3.6], [0, 7, -3.6], [0, 6.1, 0]],
        facade: [
          { position: [0.92, 3.4, 3.6], rotationY: Math.PI / 2, width: 1.4 },
          { position: [-0.92, 3.4, -3.6], rotationY: -Math.PI / 2, width: 1.4 },
        ],
        ground: [[1.9, 0, 3.6], [-1.9, 0, 3.6], [1.9, 0, -3.6], [-1.9, 0, -3.6]],
        band: { y: 4.4, r: 1.7, z: 3.6 },
        aura: 4.8,
        bounds: { w: 2.6, d: 9.4, z: 0 },
      };
    case 'dome':
    default:
      return {
        top: 3.7,
        roof: [[0, 3.6, 0], [1.3, 3.0, -0.4], [-1.3, 3.0, -0.4]],
        facade: [
          { position: [0, 0.75, 2.52], rotationY: 0, width: 1.3 },
          { position: [1.8, 0.75, 1.8], rotationY: Math.PI / 4, width: 1.1 },
        ],
        ground: [[-3.2, 0, 1.3], [3.2, 0, 1.3], [-2.8, 0, -2.3], [2.8, 0, -2.3]],
        band: { y: 2.7, r: 3.3, z: 0 },
        aura: 3.9,
        bounds: { w: 5.4, d: 5.4, z: 0 },
      };
  }
}

// ==========================================
// ARCHETYPES
// ==========================================

interface BodyProps { spec: LandmarkSpec; color: string; accent: string; glow: number; title: string; reducedMotion: boolean }

function TowerBody({ spec, color, glow }: BodyProps) {
  const { shaft, mid, crown } = towerHeights(spec);
  const strips = [-0.6, 0, 0.6];
  return (
    <group>
      <Block size={[3.4, 1, 3.4]} position={[0, 0.5, 0]} />
      <Block size={[2.4, shaft, 2.4]} position={[0, 1 + shaft / 2, 0]} />
      <Block size={[1.8, mid, 1.8]} position={[0, 1 + shaft + mid / 2, 0]} />
      <Block size={[1.1, crown, 1.1]} position={[0, 1 + shaft + mid + crown / 2, 0]} />
      {strips.map((x) => (
        <Neon key={x} size={[0.07, shaft * 0.86, 0.02]} position={[x, 1 + shaft / 2, 1.21]} color={color} opacity={0.35 + glow * 0.5} />
      ))}
      {strips.map((x) => (
        <Neon key={`s${x}`} size={[0.02, shaft * 0.86, 0.07]} position={[-1.21, 1 + shaft / 2, x]} color={color} opacity={0.25 + glow * 0.5} />
      ))}
      <Neon size={[0.05, 1.6, 0.05]} position={[0, 1 + shaft + mid + crown + 0.8, 0]} color={color} />
    </group>
  );
}

function HallBody({ color, accent, glow, reducedMotion }: BodyProps) {
  const holoRef = useRef<THREE.Mesh>(null);
  const bannerRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (holoRef.current) {
      holoRef.current.rotation.y = t * 0.8;
      holoRef.current.rotation.x = Math.sin(t * 0.6) * 0.3;
    }
    bannerRefs.current.forEach((banner, i) => {
      if (banner) banner.rotation.z = Math.sin(t * 1.7 + i) * 0.05;
    });
  });
  const tiers = [0, 1, 2, 3];
  const bannerAngles = [-0.9, -0.3, 0.3, 0.9];
  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[4.3, 4.4, 0.24, 32]} />
        <SkinMaterial />
      </mesh>
      {/* Stepped seating bowl around the back half, facing the stage */}
      {tiers.map((k) => {
        const inner = 1.9 + k * 0.55;
        const outer = inner + 0.55;
        const y = 0.45 + k * 0.42;
        return (
          <group key={k}>
            <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[inner, outer, 32, 1, 0, Math.PI]} />
              <SkinMaterial />
            </mesh>
            <mesh position={[0, y / 2 + 0.12, 0]}>
              <cylinderGeometry args={[inner, inner, y - 0.24, 32, 1, true, Math.PI / 2, Math.PI]} />
              <meshStandardMaterial color="#0b0b16" emissive={color} emissiveIntensity={0.08 + glow * 0.2} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, y + 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[inner, inner + 0.04, 32, 1, 0, Math.PI]} />
              <meshBasicMaterial color={color} transparent opacity={0.4 + glow * 0.5} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
      {/* Back wall */}
      <mesh position={[0, 1.35, 0]}>
        <cylinderGeometry args={[4.1, 4.1, 2.7, 32, 1, true, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#0b0b16" emissive={color} emissiveIntensity={0.05 + glow * 0.2} metalness={0.85} roughness={0.25} side={THREE.DoubleSide} />
      </mesh>
      {bannerAngles.map((a, i) => (
        <mesh
          key={a}
          ref={(mesh) => { bannerRefs.current[i] = mesh; }}
          position={[Math.sin(Math.PI + a) * 3.95, 2.0, Math.cos(Math.PI + a) * 3.95]}
          rotation={[0, a, 0]}
        >
          <planeGeometry args={[0.6, 1.6]} />
          <meshBasicMaterial color={i % 2 ? accent : color} transparent opacity={0.45 + glow * 0.4} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      {/* Stage + hologram */}
      <Block size={[2.6, 0.5, 1.4]} position={[0, 0.25, 1.4]} />
      <mesh position={[0, 1.15, 1.4]}>
        <coneGeometry args={[0.9, 1.3, 24, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.12 + glow * 0.1} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={holoRef} position={[0, 2.1, 1.4]}>
        <icosahedronGeometry args={[0.55, 0]} />
        <meshBasicMaterial color={accent} wireframe toneMapped={false} />
      </mesh>
    </group>
  );
}

const FORMULAS = ['a² + b² = c²', 'Σ n = n(n+1)/2', 'e^iπ + 1 = 0', '∫ f(x) dx', 'y = mx + c', 'O(n log n)'];

function Chalkboard({ title, seed, position }: { title: string; seed: number; position: V3 }) {
  const texture = useCanvasTexture(512, 360, (ctx) => {
    ctx.fillStyle = '#10291c';
    ctx.fillRect(0, 0, 512, 360);
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 496, 344);
    ctx.fillStyle = 'rgba(240,240,230,0.92)';
    ctx.font = 'bold 40px "Segoe UI", system-ui, sans-serif';
    const words = title.toUpperCase().split(/\s+/);
    const lines: string[] = [];
    for (const word of words) {
      const last = lines[lines.length - 1];
      if (last && ctx.measureText(`${last} ${word}`).width < 440) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, 36, 74 + i * 48));
    ctx.font = 'italic 38px "Cambria Math", Georgia, serif';
    ctx.fillStyle = 'rgba(255,240,160,0.9)';
    ctx.fillText(FORMULAS[Math.floor(seed * FORMULAS.length)], 36, 220);
    ctx.strokeStyle = 'rgba(240,240,230,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= 160; x += 4) ctx.lineTo(320 + x, 300 - Math.sin(x / 22) * 30 - x * 0.2);
    ctx.stroke();
  }, [title, seed]);
  return (
    <mesh position={position}>
      <planeGeometry args={[1.5, 1.05]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

function CampusBody({ spec, title }: BodyProps) {
  const pediment = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-2.25, 0);
    shape.lineTo(2.25, 0);
    shape.lineTo(0, 0.95);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
    geometry.translate(0, 0, -0.25);
    return geometry;
  }, []);
  useEffect(() => () => pediment.dispose(), [pediment]);
  const columns = [-1.6, -0.8, 0, 0.8, 1.6];
  return (
    <group>
      <Block size={[4.8, 0.3, 3.8]} position={[0, 0.15, 0.1]} />
      <Block size={[4, 2.7, 2.4]} position={[0, 1.65, -0.4]} />
      {columns.map((x) => (
        <mesh key={x} position={[x, 1.55, 1.3]}>
          <cylinderGeometry args={[0.13, 0.15, 2.5, 12]} />
          <SkinMaterial />
        </mesh>
      ))}
      <Block size={[4.4, 0.2, 1.2]} position={[0, 2.9, 0.95]} />
      <mesh geometry={pediment} position={[0, 3.0, 0.95]}>
        <SkinMaterial />
        <ThinEdges />
      </mesh>
      <Block size={[1.8, 2, 2.2]} position={[2.9, 1.2, -0.3]} />
      <Block size={[1.8, 1.6, 2.2]} position={[-2.9, 1.0, -0.3]} />
      <Chalkboard title={title} seed={spec.seed} position={[2.9, 1.3, 0.81]} />
    </group>
  );
}

function VaultBody({ color, accent, glow, reducedMotion }: BodyProps) {
  const wheelRef = useRef<THREE.Group>(null);
  const armRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (wheelRef.current) wheelRef.current.rotation.z = Math.sin(t * 0.7) * 1.2;
    armRefs.current.forEach((arm, i) => {
      if (arm) arm.rotation.y = Math.floor((t + i * 0.7) % 4) * (Math.PI / 2);
    });
  });
  const doorZ = 2.12;
  return (
    <group>
      <mesh position={[0, 1.5, 0]} rotation={[0, Math.PI / 8, 0]}>
        <cylinderGeometry args={[2.2, 2.4, 3, 8]} />
        <SkinMaterial />
        <ThinEdges />
      </mesh>
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return <Block key={i} size={[0.5, 0.4, 0.3]} position={[Math.sin(a) * 2.0, 3.2, Math.cos(a) * 2.0]} rotation={[0, a, 0]} />;
      })}
      {/* Vault door */}
      <mesh position={[0, 1.4, doorZ]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.0, 1.0, 0.16, 32]} />
        <meshStandardMaterial color="#20202c" metalness={1} roughness={0.2} emissive={color} emissiveIntensity={0.1 + glow * 0.2} />
      </mesh>
      <mesh position={[0, 1.4, doorZ + 0.06]}>
        <torusGeometry args={[1.02, 0.06, 8, 40]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <group ref={wheelRef} position={[0, 1.4, doorZ + 0.14]}>
        {[0, Math.PI / 3, (2 * Math.PI) / 3].map((a) => (
          <Neon key={a} size={[1.3, 0.07, 0.07]} position={[0, 0, 0]} rotation={[0, 0, a]} color={accent} />
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.12, 16]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      </group>
      {/* Turnstiles - one per role */}
      {[-0.8, 0, 0.8].map((x, i) => (
        <group key={x} position={[x, 0, 3.0]}>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.08, 0.1, 0.8, 8]} />
            <meshStandardMaterial color="#333" metalness={0.8} />
          </mesh>
          <mesh ref={(mesh) => { armRefs.current[i] = mesh; }} position={[0, 0.65, 0]}>
            <boxGeometry args={[0.6, 0.04, 0.04]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function MarketBody({ color, accent, glow, title }: BodyProps) {
  const stripes = 6;
  return (
    <group>
      <Block size={[4.6, 2.4, 3]} position={[0, 1.2, -0.2]} />
      {/* Glass storefront + door */}
      <mesh position={[0, 1.0, 1.31]}>
        <planeGeometry args={[3.8, 1.5]} />
        <meshBasicMaterial color={color} transparent opacity={0.22 + glow * 0.3} toneMapped={false} />
      </mesh>
      <mesh position={[1.2, 0.75, 1.32]}>
        <planeGeometry args={[0.8, 1.5]} />
        <meshBasicMaterial color="#05050a" />
      </mesh>
      {/* Striped awning */}
      {Array.from({ length: stripes }).map((_, i) => (
        <mesh key={i} position={[-2.3 + 0.383 + i * 0.767, 2.05, 1.75]} rotation={[0.45, 0, 0]}>
          <boxGeometry args={[0.767, 0.06, 1.0]} />
          <meshStandardMaterial color={i % 2 ? '#e8e8f0' : color} emissive={i % 2 ? accent : color} emissiveIntensity={0.25 + glow * 0.4} />
        </mesh>
      ))}
      {/* Rooftop sign */}
      <Block size={[3.6, 0.9, 0.16]} position={[0, 2.95, 1.1]} />
      <Text position={[0, 2.95, 1.2]} fontSize={0.42} maxWidth={3.3} color={color} anchorX="center" anchorY="middle" outlineWidth={0.015} outlineColor="#000">
        {shortTitle(title)}
      </Text>
    </group>
  );
}

function BridgeBody({ color, accent, glow, reducedMotion }: BodyProps) {
  const podRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    podRefs.current.forEach((pod, i) => {
      if (!pod) return;
      const travel = Math.sin(t * 0.6 + i * 2.1); // -1..1 along the span
      pod.position.z = travel * 2.5;
    });
  });
  return (
    <group>
      {[3.6, -3.6].map((z, i) => {
        const tone = i === 0 ? color : accent;
        return (
          <group key={z} position={[0, 0, z]}>
            <Block size={[1.8, 7, 1.8]} position={[0, 3.5, 0]} tone={i === 0 ? 'main' : 'accent'} />
            {[-0.45, 0, 0.45].map((x) => (
              <Neon key={x} size={[0.06, 6, 0.02]} position={[x, 3.5, i === 0 ? 0.91 : -0.91]} color={tone} opacity={0.35 + glow * 0.5} />
            ))}
            <Neon size={[0.05, 1, 0.05]} position={[0, 7.5, 0]} color={tone} />
          </group>
        );
      })}
      {/* Skybridge between its two towers */}
      <Block size={[0.9, 0.25, 5.4]} position={[0, 5.4, 0]} />
      <mesh position={[0, 5.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 5.4, 16, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.12 + glow * 0.15} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(mesh) => { podRefs.current[i] = mesh; }} position={[0, 5.8, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.2, 0.4, 4, 8]} />
          <meshBasicMaterial color={i % 2 ? accent : color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function DomeBody({ color, accent, glow, reducedMotion }: BodyProps) {
  const domeRef = useRef<THREE.Group>(null);
  const orbitRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (domeRef.current) domeRef.current.rotation.y = Math.sin(t * 0.15) * 1.6;
    if (orbitRef.current) orbitRef.current.rotation.z = t * 0.5;
  });
  const slit = 0.5;
  return (
    <group>
      <mesh position={[0, 0.7, 0]}>
        <cylinderGeometry args={[2.4, 2.6, 1.4, 32]} />
        <SkinMaterial />
      </mesh>
      <mesh position={[0, 1.41, 0]}>
        <torusGeometry args={[2.25, 0.04, 8, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <group ref={domeRef} position={[0, 1.4, 0]}>
        <mesh>
          <sphereGeometry args={[2.2, 32, 16, slit / 2 + Math.PI / 2, Math.PI * 2 - slit, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#141424" metalness={0.7} roughness={0.25} emissive={color} emissiveIntensity={0.08 + glow * 0.25} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <sphereGeometry args={[2.23, 16, 8, slit / 2 + Math.PI / 2, Math.PI * 2 - slit, 0, Math.PI / 2]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={0.15 + glow * 0.3} toneMapped={false} />
        </mesh>
        {/* Telescope poking out through the slit (slit faces +z) */}
        <mesh position={[0, 0.9, 0.9]} rotation={[0.8, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.3, 2.6, 16]} />
          <meshStandardMaterial color="#2a2a3a" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, 1.83, 1.83]}>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      </group>
      <mesh ref={orbitRef} position={[0, 2.2, 0]} rotation={[Math.PI / 2 - 0.35, 0, 0]}>
        <torusGeometry args={[3.0, 0.03, 8, 64]} />
        <meshBasicMaterial color={accent} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

const BODIES: Record<ArchetypeId, (props: BodyProps) => ReactNode> = {
  tower: TowerBody,
  hall: HallBody,
  campus: CampusBody,
  vault: VaultBody,
  market: MarketBody,
  bridge: BridgeBody,
  dome: DomeBody,
};

// ==========================================
// MODULES
// ==========================================

interface ModuleProps { color: string; accent: string; seed: number; reducedMotion: boolean }

function Antenna({ position, color, reducedMotion }: ModuleProps & { position: V3 }) {
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    ringRefs.current.forEach((ring, i) => {
      if (!ring) return;
      const phase = (state.clock.elapsedTime * 0.6 + i * 0.5) % 1;
      ring.scale.setScalar(0.2 + phase * 2.2);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.7;
    });
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[0.03, 0.07, 1.6, 6]} />
        <meshStandardMaterial color="#888" metalness={0.9} />
      </mesh>
      <mesh position={[0, 1.65, 0]}>
        <sphereGeometry args={[0.1, 10, 10]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(mesh) => { ringRefs.current[i] = mesh; }} position={[0, 1.65, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.5, 0.02, 6, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function AiOrb({ position, color, accent, reducedMotion }: ModuleProps & { position: V3 }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (reducedMotion || !ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.y = t * 0.7;
    ref.current.rotation.x = t * 0.4;
    ref.current.position.y = position[1] + 1.1 + Math.sin(t * 1.4) * 0.12;
  });
  return (
    <group ref={ref} position={[position[0], position[1] + 1.1, position[2]]}>
      <mesh>
        <icosahedronGeometry args={[0.5, 1]} />
        <meshBasicMaterial color={accent} wireframe transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.24, 16, 16]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Drones({ position, color, accent, reducedMotion }: ModuleProps & { position: V3 }) {
  const ref = useRef<THREE.Group>(null);
  const lightRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (ref.current) ref.current.rotation.y = t * 0.6;
    lightRefs.current.forEach((light, i) => {
      if (light) light.visible = Math.sin(t * 6 + i * 2) > 0;
    });
  });
  return (
    <group ref={ref} position={[position[0], position[1] + 1.2, position[2]]}>
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2;
        return (
          <group key={i} position={[Math.sin(a) * 1.6, Math.sin(a * 2) * 0.25, Math.cos(a) * 1.6]}>
            <mesh>
              <boxGeometry args={[0.32, 0.08, 0.32]} />
              <meshStandardMaterial color="#222" metalness={0.8} />
            </mesh>
            {/* little envelope */}
            <mesh position={[0, -0.12, 0]}>
              <boxGeometry args={[0.22, 0.14, 0.02]} />
              <meshBasicMaterial color={i % 2 ? accent : color} toneMapped={false} />
            </mesh>
            <mesh ref={(mesh) => { lightRefs.current[i] = mesh; }} position={[0, 0.08, 0]}>
              <sphereGeometry args={[0.05, 6, 6]} />
              <meshBasicMaterial color={i % 2 ? '#00ff9d' : '#ff0055'} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function TickerRing({ band, color, title, techStack, seed, reducedMotion }: ModuleProps & { band: Frame['band']; title: string; techStack: string[] }) {
  const texture = useCanvasTexture(1024, 64, (ctx) => {
    const random = mulberry32(seed);
    const symbols = [shortTitle(title), ...techStack.map((tech) => tech.toUpperCase())].slice(0, 6);
    const text = symbols
      .map((symbol) => {
        const up = random() > 0.35;
        return `${symbol} ${up ? '▲' : '▼'} ${(random() * 4).toFixed(2)}%`;
      })
      .join('   ◆   ');
    ctx.font = 'bold 40px "Consolas", ui-monospace, monospace';
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    let x = 10;
    while (x < 1024) {
      ctx.fillText(`${text}   ◆   `, x, 34);
      x += ctx.measureText(`${text}   ◆   `).width;
    }
  }, [color, title, techStack.join('|'), seed], { repeatX: 2 });

  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, delta) => {
    const map = materialRef.current?.map;
    if (!reducedMotion && map) map.offset.x = (map.offset.x + delta * 0.04) % 1;
  });

  return (
    <mesh position={[0, band.y, band.z]}>
      <cylinderGeometry args={[band.r, band.r, 0.45, 48, 1, true]} />
      <meshBasicMaterial ref={materialRef} map={texture} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

const screenFragment = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    vec2 cell = floor(vUv * vec2(16.0, 9.0)) / vec2(16.0, 9.0);
    float v = (sin(cell.x * 9.0 + uTime * 1.3) * 0.5 + 0.5) * (sin(cell.y * 7.0 - uTime * 0.9 + cell.x * 3.0) * 0.5 + 0.5);
    vec3 heat = mix(vec3(0.03, 0.06, 0.25), uColor, smoothstep(0.0, 0.6, v));
    heat = mix(heat, vec3(1.0, 0.25, 0.35), smoothstep(0.65, 1.0, v));
    float scan = step(0.5, fract(vUv.y * 48.0)) * 0.12;
    gl_FragColor = vec4(heat * (0.88 + scan), 0.92);
  }
`;
const screenVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

function Screen({ facade, color, reducedMotion }: ModuleProps & { facade: Facade }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) } },
    vertexShader: screenVertex,
    fragmentShader: screenFragment,
    transparent: true,
    toneMapped: false,
  }), [color]);
  useEffect(() => () => material.dispose(), [material]);
  const screenRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const shader = screenRef.current?.material as THREE.ShaderMaterial | undefined;
    if (!reducedMotion && shader) shader.uniforms.uTime.value = state.clock.elapsedTime;
  });
  const width = facade.width;
  const height = Math.min(width * 0.6, 1.2);
  return (
    <group position={facade.position} rotation={[0, facade.rotationY, 0]}>
      <mesh ref={screenRef} position={[0, 0, 0.02]} material={material}>
        <planeGeometry args={[width, height]} />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[width + 0.12, height + 0.12]} />
        <meshBasicMaterial color="#050508" />
      </mesh>
    </group>
  );
}

function QrPanel({ facade, color, seed, reducedMotion }: ModuleProps & { facade: Facade }) {
  const texture = useCanvasTexture(25, 25, (ctx) => {
    const random = mulberry32(seed + 0.17);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 25, 25);
    ctx.fillStyle = '#05050a';
    for (let y = 0; y < 25; y++) for (let x = 0; x < 25; x++) if (random() > 0.55) ctx.fillRect(x, y, 1, 1);
    for (const [fx, fy] of [[0, 0], [18, 0], [0, 18]]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx, fy, 7, 7);
      ctx.fillStyle = '#05050a';
      ctx.fillRect(fx, fy, 7, 7);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx + 1, fy + 1, 5, 5);
      ctx.fillStyle = '#05050a';
      ctx.fillRect(fx + 2, fy + 2, 3, 3);
    }
  }, [seed], { pixelated: true });
  const scanRef = useRef<THREE.Mesh>(null);
  const size = Math.min(facade.width, 1.0);
  useFrame((state) => {
    if (reducedMotion || !scanRef.current) return;
    scanRef.current.position.y = Math.sin(state.clock.elapsedTime * 2) * size * 0.45;
  });
  return (
    <group position={facade.position} rotation={[0, facade.rotationY, 0]}>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh ref={scanRef} position={[0, 0, 0.04]}>
        <planeGeometry args={[size * 1.1, 0.04]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Kiosk({ position, color, reducedMotion }: ModuleProps & { position: V3 }) {
  const beamRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (reducedMotion || !beamRef.current) return;
    beamRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 3) * 0.5;
  });
  return (
    <group position={position}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[0.55, 1.1, 0.45]} />
        <meshStandardMaterial color="#15151f" metalness={0.8} roughness={0.3} />
        <ThinEdges color={color} opacity={0.7} />
      </mesh>
      <mesh position={[0, 1.2, 0.08]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[0.5, 0.36, 0.04]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {/* card slot + scanner beam */}
      <mesh position={[0, 0.85, 0.23]}>
        <boxGeometry args={[0.3, 0.03, 0.02]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh ref={beamRef} position={[0, 0.5, 0.35]}>
        <planeGeometry args={[0.015, 0.7]} />
        <meshBasicMaterial color="#ff2244" transparent opacity={0.9} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  );
}

const CONTAINER_TONES = ['#ff0055', '#00f3ff', '#ffb300', '#00ff9d', '#b829ff'];

function Containers({ position, seed }: ModuleProps & { position: V3 }) {
  const random = mulberry32(seed + 0.31);
  const tones = [0, 1, 2].map(() => CONTAINER_TONES[Math.floor(random() * CONTAINER_TONES.length)]);
  const slots: V3[] = [[-0.33, 0.25, 0], [0.33, 0.25, 0], [0, 0.75, 0]];
  return (
    <group position={position}>
      {slots.map((slot, i) => (
        <mesh key={i} position={slot}>
          <boxGeometry args={[0.62, 0.48, 1.2]} />
          <meshStandardMaterial color="#14141e" emissive={tones[i]} emissiveIntensity={0.25} metalness={0.7} roughness={0.4} />
          <ThinEdges color={tones[i]} opacity={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function DataSilo({ position, color }: ModuleProps & { position: V3 }) {
  return (
    <group position={position}>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[0, 0.2 + i * 0.42, 0]}>
          <mesh>
            <cylinderGeometry args={[0.45, 0.45, 0.34, 24]} />
            <meshStandardMaterial color="#14141e" emissive={color} emissiveIntensity={0.2} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.19, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.45, 0.025, 6, 32]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Shield({ radius, z, color, reducedMotion }: ModuleProps & { radius: number; z: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (reducedMotion || !ref.current) return;
    (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.04 + (Math.sin(state.clock.elapsedTime * 1.5) * 0.5 + 0.5) * 0.06;
  });
  return (
    <mesh ref={ref} position={[0, 0, z]}>
      <icosahedronGeometry args={[radius, 1]} />
      <meshBasicMaterial color={color} wireframe transparent opacity={0.07} depthWrite={false} />
    </mesh>
  );
}

function Modules({ spec, frame, color, accent, title, techStack, reducedMotion, lite }: {
  spec: LandmarkSpec;
  frame: Frame;
  color: string;
  accent: string;
  title: string;
  techStack: string[];
  reducedMotion: boolean;
  lite: boolean;
}) {
  const base = { color, accent, seed: spec.seed, reducedMotion };
  let roof = 0;
  let facade = 0;
  let ground = 0;
  const nodes: ReactNode[] = [];

  const take = <T,>(list: T[], index: number) => (index < list.length ? list[index] : null);

  for (const id of spec.modules as ModuleId[]) {
    switch (id) {
      case 'antenna':
      case 'ai-orb':
      case 'drones': {
        const slot = take(frame.roof, roof++);
        if (!slot) break;
        if (id === 'antenna') nodes.push(<Antenna key={id} position={slot} {...base} />);
        if (id === 'ai-orb') nodes.push(<AiOrb key={id} position={slot} {...base} />);
        if (id === 'drones' && !lite) nodes.push(<Drones key={id} position={slot} {...base} />);
        break;
      }
      case 'screen':
      case 'qr-panel': {
        const slot = take(frame.facade, facade++);
        if (!slot) break;
        nodes.push(id === 'screen' ? <Screen key={id} facade={slot} {...base} /> : <QrPanel key={id} facade={slot} {...base} />);
        break;
      }
      case 'kiosk':
      case 'containers':
      case 'database': {
        const slot = take(frame.ground, ground++);
        if (!slot) break;
        if (id === 'kiosk') nodes.push(<Kiosk key={id} position={slot} {...base} />);
        if (id === 'containers') nodes.push(<Containers key={id} position={slot} {...base} />);
        if (id === 'database') nodes.push(<DataSilo key={id} position={slot} {...base} />);
        break;
      }
      case 'ticker':
        nodes.push(<TickerRing key={id} band={frame.band} title={title} techStack={techStack} {...base} />);
        break;
      case 'shield':
        if (!lite) nodes.push(<Shield key={id} radius={frame.aura} z={0} {...base} />);
        break;
    }
  }
  return <>{nodes}</>;
}

// ==========================================
// CONSTRUCTION, EMBLEM, BEACON
// ==========================================

function Construction({ frame, color, reducedMotion, lite }: { frame: Frame; color: string; reducedMotion: boolean; lite: boolean }) {
  const jibRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (reducedMotion || !jibRef.current) return;
    jibRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.4) * 1.4;
  });
  const { w, d, z } = frame.bounds;
  const h = frame.top * 0.8;
  const mastX = -w / 2 - 0.6;
  const mastHeight = frame.top + 2.2;
  return (
    <group>
      <mesh position={[0, h / 2, z]}>
        <boxGeometry args={[w + 0.3, h, d + 0.3, Math.ceil(w), Math.ceil(h), Math.ceil(d)]} />
        <meshBasicMaterial color="#eb9800" wireframe transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {/* Tower crane */}
      <mesh position={[mastX, mastHeight / 2, z - d / 2 + 0.4]}>
        <boxGeometry args={[0.22, mastHeight, 0.22]} />
        <meshStandardMaterial color="#eb9800" wireframe />
      </mesh>
      <group ref={jibRef} position={[mastX, mastHeight, z - d / 2 + 0.4]}>
        <mesh position={[1.6, 0, 0]}>
          <boxGeometry args={[4.2, 0.18, 0.18]} />
          <meshStandardMaterial color="#eb9800" />
        </mesh>
        <mesh position={[3.2, -0.9, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 1.8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
        <mesh position={[3.2, -1.9, 0]}>
          <boxGeometry args={[0.35, 0.35, 0.35]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      </group>
      {!lite && (
        <>
          <WorkerRobot color={color} phase={0} walking patrolRadius={Math.max(w, d) / 2 + 0.7} />
          <WorkerRobot color={color} phase={Math.PI} walking patrolRadius={Math.max(w, d) / 2 + 0.7} />
          <WorkerRobot position={[0.5, frame.top * 0.8, z]} color={color} phase={1.5} />
        </>
      )}
    </group>
  );
}

function emblemMarkup(name: string, color: string) {
  const nodes = EMBLEM_ICONS[name] ?? EMBLEM_ICONS['code-xml'];
  const inner = nodes
    .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ')}/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

function normaliseUploadedSvg(svg: string) {
  return /xmlns=/.test(svg) ? svg : svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
}

function Emblem({ name, svg, color, y, reducedMotion }: { name: string; svg?: string; color: string; y: number; reducedMotion: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  const { canvas, texture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { canvas, texture };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      const context = canvas.getContext('2d');
      if (cancelled || !context) return;
      context.clearRect(0, 0, 256, 256);
      context.shadowColor = color;
      context.shadowBlur = 18;
      context.drawImage(image, 24, 24, 208, 208);
      context.shadowBlur = 0;
      context.drawImage(image, 24, 24, 208, 208);
      texture.needsUpdate = true;
      invalidate();
    };
    // Rendered through <img>, so uploaded SVGs cannot run scripts.
    const markup = svg ? normaliseUploadedSvg(svg) : emblemMarkup(name, color);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    return () => { cancelled = true; };
  }, [canvas, color, invalidate, name, svg, texture]);

  useEffect(() => () => texture.dispose(), [texture]);

  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (reducedMotion || !ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.y = t * 0.6;
    ref.current.position.y = y + Math.sin(t * 1.2) * 0.15;
  });

  return (
    <group ref={ref} position={[0, y, 0]}>
      <mesh>
        <planeGeometry args={[1.7, 1.7]} />
        <meshBasicMaterial map={texture} transparent side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh position={[0, -1.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.55, 0.025, 6, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Beacon({ y, color, intensity, lite }: { y: number; color: string; intensity: number; lite: boolean }) {
  const height = 34;
  return (
    <group position={[0, y + height / 2, 0]}>
      <mesh raycast={noRaycast}>
        <cylinderGeometry args={[0.05, 0.05, height, 6, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.25 + intensity * 0.5} depthWrite={false} toneMapped={false} />
      </mesh>
      {!lite && <mesh raycast={noRaycast}>
        <cylinderGeometry args={[0.12, 0.4, height, 12, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.04 + intensity * 0.1} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>}
    </group>
  );
}

// ==========================================
// LANDMARK
// ==========================================

function accentFor(color: string) {
  const accent = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  accent.getHSL(hsl);
  accent.setHSL((hsl.h + 0.45) % 1, Math.min(1, hsl.s), Math.max(0.5, hsl.l));
  return `#${accent.getHexString()}`;
}

export interface LandmarkHudProps {
  project: unknown;
  color: string;
  isSelected: boolean;
  onSelect: (project: unknown) => void;
  labelY: number;
}

export const Landmark = memo(function Landmark({ project, spec, placement, color, isSelected, isRelated, isVisited = false, onSelect, reducedMotion, lite = false, standalone = false, Hud }: {
  project: { id: string; title?: string; techStack?: string[] };
  spec: LandmarkSpec;
  placement: PlacedLandmark;
  color: string;
  isSelected: boolean;
  isRelated: boolean;
  /** The courier robot is parked here. */
  isVisited?: boolean;
  /** Must be referentially stable, or memoisation is lost. */
  onSelect: (project: unknown) => void;
  reducedMotion: boolean;
  /** Low-end devices: drop decorative extras. */
  lite?: boolean;
  standalone?: boolean;
  /** Label + detail card, rendered unrotated above the landmark. */
  Hud?: ComponentType<LandmarkHudProps>;
}) {
  const [hovered, setHovered] = useState(false);
  const frame = useMemo(() => frameFor(spec), [spec]);
  const accent = useMemo(() => accentFor(color), [color]);
  const glow = hovered || isSelected ? 1 : isRelated || isVisited ? 0.7 : 0.12;
  const skin = useSkinMaterials(color, accent, glow);
  const Body = BODIES[spec.archetype];
  const title = project.title ?? '';
  const emblemY = frame.top + 1.5;
  const { w, d, z } = frame.bounds;

  return (
    <SkinContext.Provider value={skin}>
      <group position={[placement.x, 0, placement.z]}>
        <group rotation={[0, placement.rotationY, 0]}>
          {/* One invisible box takes all pointer events, so raycasts skip the detailed meshes. */}
          <mesh
            position={[0, emblemY / 2 + 0.5, z]}
            scale={[w, emblemY + 1, d]}
            geometry={UNIT_BOX}
            onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
            onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
            onClick={(e) => { e.stopPropagation(); onSelect(project); }}
          >
            <meshBasicMaterial visible={false} />
          </mesh>
          <Body spec={spec} color={color} accent={accent} glow={glow} title={title} reducedMotion={reducedMotion} />
          <Modules spec={spec} frame={frame} color={color} accent={accent} title={title} techStack={project.techStack ?? []} reducedMotion={reducedMotion} lite={lite} />
          {spec.ongoing && <Construction frame={frame} color={color} reducedMotion={reducedMotion} lite={lite} />}
        </group>
        <Emblem name={spec.emblem} svg={spec.emblemSvg} color={color} y={emblemY} reducedMotion={standalone || reducedMotion} />
        {!standalone && <Beacon y={emblemY + 1.2} color={color} intensity={hovered || isSelected ? 1 : isRelated || isVisited ? 0.8 : 0} lite={lite} />}
        {Hud && <Hud project={project} color={color} onSelect={onSelect} isSelected={isSelected} labelY={emblemY + 1.4} />}
      </group>
    </SkinContext.Provider>
  );
});

export function landmarkTop(spec: LandmarkSpec) {
  return frameFor(spec).top;
}
