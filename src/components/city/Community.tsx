'use client';

// Tech Community Quarter: one hub per volunteer organisation, spread around the university campus.
// Each hub's shape follows its kind:
//   uplink  - a national body: a lattice broadcast tower with a turning dish and signal rings
//   lab     - a student branch: a circuit-patterned lab block with a lightning emblem
//   commons - an open-source community: a see-through glass pavilion with a git-branch tree on top
//   hall    - a service club: a wide community hall with a turning gear wheel and a small plaza

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Line, Text } from '@react-three/drei';
import * as THREE from 'three';
import { ThinEdges } from './Landmark';

const noRaycast = () => null;

export type CommunityHubKind = 'uplink' | 'lab' | 'commons' | 'hall';

export interface VolunteerRole {
  title: string;
  period?: string;
}

export interface VolunteerEntry {
  id: string;
  organization: string;
  shortName?: string;
  hub?: CommunityHubKind;
  color?: string;
  /** Id of a parent organisation (e.g. a student branch's section). */
  parentId?: string;
  roles?: VolunteerRole[];
  highlights?: string[];
}

/** Every hub model fits inside this radius; used to keep other buildings clear. */
export const HUB_FOOTPRINT = 3.5;

export const HUB_TOP: Record<CommunityHubKind, number> = { uplink: 12.4, lab: 6.2, commons: 7.4, hall: 5.6 };

export function hubKind(entry: VolunteerEntry): CommunityHubKind {
  if (entry.hub && entry.hub in HUB_TOP) return entry.hub;
  const name = entry.organization.toLowerCase();
  if (/section|council|region|national/.test(name)) return 'uplink';
  if (/foss|open source|linux|github/.test(name)) return 'commons';
  if (/rotaract|rotary|leo|club|society/.test(name)) return 'hall';
  return 'lab';
}

function useHubMaterial(color: string, glow: number) {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0a0a14', emissive: color, emissiveIntensity: glow, metalness: 0.8, roughness: 0.3 }),
    [color, glow],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

interface HubProps {
  color: string;
  active: boolean;
  reducedMotion: boolean;
}

// ==========================================
// HUB MODELS
// ==========================================

function UplinkTower({ color, active, reducedMotion }: HubProps) {
  const body = useHubMaterial(color, active ? 0.35 : 0.1);
  const dishRef = useRef<THREE.Group>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state) => {
    if (reducedMotion) return;
    const t = state.clock.elapsedTime;
    if (dishRef.current) dishRef.current.rotation.y = t * 0.6;
    ringRefs.current.forEach((ring, i) => {
      if (!ring) return;
      const phase = (t * 0.5 + i / 3) % 1;
      ring.scale.setScalar(0.4 + phase * 2.6);
      (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.7;
    });
  });

  return (
    <group>
      {/* Equipment base */}
      <mesh position={[0, 0.6, 0]} material={body}>
        <boxGeometry args={[4.4, 1.2, 4.4]} />
        <ThinEdges color={color} opacity={0.6} transparent />
      </mesh>
      {/* Tapered lattice mast: four legs and cross rings */}
      {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => (
        <Line key={`${sx}${sz}`} points={[[sx * 1.5, 1.2, sz * 1.5], [sx * 0.3, 10.5, sz * 0.3]]} color={color} lineWidth={2} />
      ))}
      {[2.6, 4.4, 6.2, 8, 9.6].map((y) => {
        const half = 1.5 - ((y - 1.2) / 9.3) * 1.2;
        return (
          <Line key={y} points={[[-half, y, -half], [half, y, -half], [half, y, half], [-half, y, half], [-half, y, -half]]} color={color} lineWidth={1.2} transparent opacity={0.7} />
        );
      })}
      {/* Turning dish */}
      <group ref={dishRef} position={[0, 10.6, 0]}>
        <mesh position={[0, 0, 0.5]} rotation={[-Math.PI / 2.6, 0, 0]} material={body}>
          <sphereGeometry args={[1.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3]} />
        </mesh>
        <mesh position={[0, 0.35, 1.05]} raycast={noRaycast}>
          <sphereGeometry args={[0.14, 8, 8]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      </group>
      {/* Beacon and expanding signal rings */}
      <mesh position={[0, 12.2, 0]} raycast={noRaycast}>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(mesh) => { ringRefs.current[i] = mesh; }} position={[0, 12.2, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <ringGeometry args={[0.9, 1, 40]} />
          <meshBasicMaterial color={color} transparent opacity={reducedMotion ? 0.3 : 0} toneMapped={false} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const BOLT_SHAPE = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(0.15, 1);
  shape.lineTo(-0.45, -0.05);
  shape.lineTo(-0.05, -0.05);
  shape.lineTo(-0.2, -1);
  shape.lineTo(0.45, 0.15);
  shape.lineTo(0.05, 0.15);
  shape.closePath();
  return shape;
})();

function BranchLab({ color, active, reducedMotion }: HubProps) {
  const body = useHubMaterial(color, active ? 0.32 : 0.08);
  const boltRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!boltRef.current || reducedMotion) return;
    boltRef.current.rotation.y = state.clock.elapsedTime * 0.8;
  });
  // Circuit traces on the front face: short right-angled runs ending in pads.
  const traces = useMemo<[number, number, number][][]>(() => [
    [[-1.9, 0.6, 2.02], [-1.2, 0.6, 2.02], [-1.2, 2.2, 2.02], [-0.4, 2.2, 2.02]],
    [[1.9, 1.1, 2.02], [1, 1.1, 2.02], [1, 3.2, 2.02], [0.3, 3.2, 2.02]],
    [[-1.9, 3.6, 2.02], [-0.9, 3.6, 2.02], [-0.9, 4.3, 2.02]],
    [[1.9, 4, 2.02], [1.4, 4, 2.02], [1.4, 4.5, 2.02]],
  ], []);

  return (
    <group>
      <mesh position={[0, 2.5, 0]} material={body}>
        <boxGeometry args={[4.2, 5, 4]} />
        <ThinEdges color={color} opacity={active ? 0.95 : 0.55} transparent />
      </mesh>
      {traces.map((points, i) => (
        <group key={i}>
          <Line points={points} color={color} lineWidth={1.4} transparent opacity={0.85} />
          <mesh position={points[points.length - 1]} raycast={noRaycast}>
            <circleGeometry args={[0.12, 10]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Glass entrance */}
      <mesh position={[0, 0.8, 2.02]} raycast={noRaycast}>
        <planeGeometry args={[1.2, 1.6]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} toneMapped={false} />
      </mesh>
      {/* Rooftop lightning emblem */}
      <group ref={boltRef} position={[0, 6.2, 0]}>
        <mesh raycast={noRaycast}>
          <extrudeGeometry args={[BOLT_SHAPE, { depth: 0.18, bevelEnabled: false }]} />
          <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

function OpenSourceCommons({ color, active, reducedMotion }: HubProps) {
  const nodesRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!nodesRef.current || reducedMotion) return;
    nodesRef.current.children.forEach((node, i) => {
      node.scale.setScalar(1 + Math.sin(state.clock.elapsedTime * 2.4 + i * 1.3) * 0.25);
    });
  });
  // A git-style tree: the main line runs up, feature branches split off and merge back.
  const main: [number, number, number][] = [[0, 5, 0], [0, 7.4, 0]];
  const branches: [number, number, number][][] = [
    [[0, 5.5, 0], [0.9, 6.1, 0], [0.9, 6.7, 0], [0, 7.1, 0]],
    [[0, 5.9, 0], [-1, 6.5, 0], [-1, 7.3, 0]],
  ];
  const nodes: [number, number, number][] = [[0, 5.5, 0], [0.9, 6.4, 0], [0, 7.1, 0], [-1, 7.3, 0], [0, 7.4, 0]];

  return (
    <group>
      {/* Raised deck */}
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[4.8, 0.4, 4.8]} />
        <meshStandardMaterial color="#0a0a14" emissive={color} emissiveIntensity={0.08} metalness={0.8} roughness={0.3} />
        <ThinEdges color={color} opacity={0.6} transparent />
      </mesh>
      {/* See-through glass pavilion: nothing hidden */}
      <mesh position={[0, 2.6, 0]}>
        <boxGeometry args={[4, 4.4, 4]} />
        <meshPhysicalMaterial color={color} transparent opacity={active ? 0.22 : 0.12} roughness={0.1} metalness={0.2} depthWrite={false} />
        <ThinEdges color={color} opacity={active ? 1 : 0.7} transparent />
      </mesh>
      {/* Floating ">_" terminal inside */}
      <Billboard position={[0, 2.6, 0]}>
        <Text fontSize={1.1} color={color} anchorX="center" anchorY="middle" outlineWidth={0.03} outlineColor="#000" raycast={noRaycast}>
          {'>_'}
        </Text>
      </Billboard>
      {/* Git-branch tree on the roof */}
      <Line points={main} color={color} lineWidth={2.4} />
      {branches.map((points, i) => <Line key={i} points={points} color={color} lineWidth={1.8} transparent opacity={0.85} />)}
      <group ref={nodesRef}>
        {nodes.map((position, i) => (
          <mesh key={i} position={position} raycast={noRaycast}>
            <sphereGeometry args={[0.17, 10, 10]} />
            <meshBasicMaterial color={i === nodes.length - 1 ? '#ffffff' : color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function CommunityHall({ color, active, reducedMotion }: HubProps) {
  const body = useHubMaterial(color, active ? 0.3 : 0.08);
  const gearRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!gearRef.current || reducedMotion) return;
    gearRef.current.rotation.z = state.clock.elapsedTime * 0.5;
  });
  const teeth = 12;

  return (
    <group>
      {/* Plaza in front of the hall */}
      <mesh position={[0, 0.05, 1]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <circleGeometry args={[2.3, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.08} />
      </mesh>
      {/* Hall: low block with a barrel-vault roof */}
      <mesh position={[0, 1.2, -0.6]} material={body}>
        <boxGeometry args={[5, 2.4, 3]} />
        <ThinEdges color={color} opacity={active ? 0.95 : 0.55} transparent />
      </mesh>
      <mesh position={[0, 2.4, -0.6]} rotation={[0, 0, Math.PI / 2]} material={body}>
        <cylinderGeometry args={[1.5, 1.5, 5, 20, 1, false, 0, Math.PI]} />
      </mesh>
      {/* Open front with warm glow */}
      <mesh position={[0, 1, 0.91]} raycast={noRaycast}>
        <planeGeometry args={[3.6, 1.6]} />
        <meshBasicMaterial color={color} transparent opacity={0.4} toneMapped={false} />
      </mesh>
      {/* Benches and lamp posts on the plaza */}
      {[-1.6, 1.6].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.25, 2.3]} raycast={noRaycast}>
            <boxGeometry args={[1.1, 0.12, 0.35]} />
            <meshStandardMaterial color="#1a1a28" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[x * 0.75, 0.8, 3]} raycast={noRaycast}>
            <cylinderGeometry args={[0.04, 0.05, 1.6, 6]} />
            <meshBasicMaterial color="#888899" />
          </mesh>
          <mesh position={[x * 0.75, 1.65, 3]} raycast={noRaycast}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshBasicMaterial color="#ffd27a" toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Turning gear wheel above the hall */}
      <group ref={gearRef} position={[0, 5, -0.6]}>
        <mesh raycast={noRaycast}>
          <torusGeometry args={[0.75, 0.13, 8, 32]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        {Array.from({ length: teeth }, (_, i) => {
          const angle = (i / teeth) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(angle) * 0.95, Math.sin(angle) * 0.95, 0]} rotation={[0, 0, angle]} raycast={noRaycast}>
              <boxGeometry args={[0.28, 0.2, 0.18]} />
              <meshBasicMaterial color={color} toneMapped={false} />
            </mesh>
          );
        })}
        {[0, Math.PI / 3, (Math.PI * 2) / 3].map((angle) => (
          <mesh key={angle} rotation={[0, 0, angle]} raycast={noRaycast}>
            <boxGeometry args={[1.5, 0.07, 0.07]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

const HUB_MODELS: Record<CommunityHubKind, (props: HubProps) => React.JSX.Element> = {
  uplink: UplinkTower,
  lab: BranchLab,
  commons: OpenSourceCommons,
  hall: CommunityHall,
};

// ==========================================
// HUB
// ==========================================

export function CommunityHub({ entry, kind, color, position, rotationY, active, reducedMotion, showLabel = true, onSelect }: {
  entry: VolunteerEntry;
  kind: CommunityHubKind;
  color: string;
  position: [number, number, number];
  rotationY: number;
  active: boolean;
  reducedMotion: boolean;
  showLabel?: boolean;
  onSelect: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const Model = HUB_MODELS[kind];
  const highlight = active || hovered;
  const subtitle = entry.roles?.[0]?.title;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={(event) => { event.stopPropagation(); onSelect(); }}
      onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = ''; }}
    >
      <Model color={color} active={highlight} reducedMotion={reducedMotion} />
      {/* Footprint ring marks the hub on the ground */}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <ringGeometry args={[HUB_FOOTPRINT - 0.15, HUB_FOOTPRINT, 48]} />
        <meshBasicMaterial color={color} transparent opacity={highlight ? 0.7 : 0.25} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      {showLabel && <Billboard position={[0, HUB_TOP[kind] + 0.9, 0]}>
        {subtitle && (
          <Text fontSize={0.34} color={color} anchorX="center" anchorY="bottom" outlineWidth={0.03} outlineColor="#000" maxWidth={9} textAlign="center" raycast={noRaycast}>
            {subtitle}
          </Text>
        )}
        <Text position={[0, subtitle ? 0.5 : 0, 0]} fontSize={0.6} color={highlight ? '#ffffff' : '#d0d0e0'} anchorX="center" anchorY="bottom" outlineWidth={0.04} outlineColor={color} raycast={noRaycast}>
          {entry.shortName?.trim() || entry.organization}
        </Text>
      </Billboard>}
    </group>
  );
}
