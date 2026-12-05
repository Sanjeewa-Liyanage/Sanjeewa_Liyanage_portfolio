'use client';

// Education campuses and work-experience companies around the city.
// Each building's shape follows its context: a university is a columned academic hall with a dome,
// a college is a modern teaching block, a founder's company is a corporate HQ tower, an IT-support
// employer is a service workshop with a server rack, and so on.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { ThinEdges } from './Landmark';

const noRaycast = () => null;

// ==========================================
// SHARED PIECES
// ==========================================

function useBodyMaterial(color: string, glow: number) {
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#0a0a14', emissive: color, emissiveIntensity: glow, metalness: 0.8, roughness: 0.3 }),
    [color, glow],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

/** Rows of lit windows on one face of a block (local +z face). */
function WindowBands({ width, rows, bottom, gap, z, color, opacity = 0.75 }: {
  width: number; rows: number; bottom: number; gap: number; z: number; color: string; opacity?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }, (_, row) => (
        <mesh key={row} position={[0, bottom + row * gap, z]} raycast={noRaycast}>
          <planeGeometry args={[width, gap * 0.38]} />
          <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Triangular prism (gable / pediment). Apex points up, depth runs along z. */
function Gable({ width, height, depth, position, material }: {
  width: number; height: number; depth: number; position: [number, number, number]; material: THREE.Material;
}) {
  // A 3-sided cylinder of radius r spans 1.5r in height and 1.732r in width.
  const r = height / 1.5;
  return (
    <mesh position={[position[0], position[1] + r * 0.5, position[2]]} rotation={[-Math.PI / 2, 0, 0]} scale={[width / (1.732 * r), 1, 1]} material={material}>
      <cylinderGeometry args={[r, r, depth, 3]} />
    </mesh>
  );
}

function NameLabel({ y, title, subtitle, color, dim = false }: { y: number; title: string; subtitle?: string; color: string; dim?: boolean }) {
  return (
    <Billboard position={[0, y, 0]}>
      {subtitle && (
        <Text position={[0, 0, 0]} fontSize={0.38} color={color} anchorX="center" anchorY="bottom" outlineWidth={0.03} outlineColor="#000" maxWidth={10} textAlign="center" raycast={noRaycast}>
          {subtitle}
        </Text>
      )}
      <Text position={[0, subtitle ? 0.55 : 0, 0]} fontSize={0.62} color={dim ? '#8a8a9a' : '#ffffff'} anchorX="center" anchorY="bottom" outlineWidth={0.04} outlineColor={dim ? '#111' : color} maxWidth={11} textAlign="center" raycast={noRaycast}>
        {title}
      </Text>
    </Billboard>
  );
}

/** Floating, slowly turning mortarboard: the universal "education" sign. */
function GraduationCap({ y, color, reducedMotion }: { y: number; color: string; reducedMotion: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current || reducedMotion) return;
    ref.current.rotation.y = state.clock.elapsedTime * 0.5;
    ref.current.position.y = y + Math.sin(state.clock.elapsedTime * 1.4) * 0.15;
  });
  return (
    <group ref={ref} position={[0, y, 0]}>
      <mesh rotation={[0, Math.PI / 4, 0]} raycast={noRaycast}>
        <boxGeometry args={[1.7, 0.07, 1.7]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh position={[0, -0.28, 0]} raycast={noRaycast}>
        <cylinderGeometry args={[0.5, 0.58, 0.5, 16, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.62, -0.32, 0.62]} raycast={noRaycast}>
        <cylinderGeometry args={[0.025, 0.025, 0.65, 4]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.62, -0.68, 0.62]} raycast={noRaycast}>
        <sphereGeometry args={[0.09, 8, 8]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </group>
  );
}

// ==========================================
// EDUCATION
// ==========================================

export interface EducationEntry {
  id?: string;
  institution?: string;
  type?: string;
  color?: string;
  year?: string;
  areaOfStudy?: string;
}

type CampusKind = 'university' | 'college' | 'school';

function campusKind(type: string | undefined): CampusKind {
  const value = (type ?? '').toLowerCase();
  if (/univ|degree|bsc|msc|phd|bachelor|master/.test(value)) return 'university';
  if (/school|o\/l|a\/l|secondary|primary/.test(value)) return 'school';
  return 'college'; // diploma, certificate, institute, college
}

/** Footprint radius used to keep project landmarks clear of a campus. */
export const CAMPUS_FOOTPRINT = 5.5;

function UniversityHall({ color, reducedMotion }: { color: string; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, 0.06);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: '#12121e', metalness: 0.5, roughness: 0.55 }), []);
  useEffect(() => () => stone.dispose(), [stone]);
  const columns = [-2.75, -1.65, -0.55, 0.55, 1.65, 2.75];

  return (
    <group>
      {/* Quad lawn and the path up to the steps */}
      <mesh position={[0, 0.02, 4.4]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <planeGeometry args={[9, 4]} />
        <meshBasicMaterial color={color} transparent opacity={0.08} />
      </mesh>
      <mesh position={[0, 0.03, 4.4]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <planeGeometry args={[1.2, 4]} />
        <meshBasicMaterial color={color} transparent opacity={0.3} toneMapped={false} />
      </mesh>

      {/* Stepped plinth */}
      {[0, 1, 2].map((step) => (
        <mesh key={step} position={[0, 0.15 + step * 0.3, -step * 0.2]} material={stone}>
          <boxGeometry args={[9.2 - step * 0.6, 0.3, 6.4 - step * 0.4]} />
          {step === 0 && <ThinEdges color={color} opacity={0.4} transparent />}
        </mesh>
      ))}

      {/* Main hall behind the portico */}
      <mesh position={[0, 0.9 + 2.1, -1.1]} material={body}>
        <boxGeometry args={[7.2, 4.2, 3.6]} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      {/* Tall arched-window glow on the hall front */}
      {[-2.4, -0.8, 0.8, 2.4].map((x) => (
        <mesh key={x} position={[x, 3.1, 0.72]} raycast={noRaycast}>
          <planeGeometry args={[0.5, 2.2]} />
          <meshBasicMaterial color={color} transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ))}

      {/* Side wings with library windows */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 5.3, 0, -1.4]}>
          <mesh position={[0, 0.9 + 1.4, 0]} material={body}>
            <boxGeometry args={[2.6, 2.8, 3]} />
            <ThinEdges color={color} opacity={0.35} transparent />
          </mesh>
          <WindowBands width={2} rows={2} bottom={1.7} gap={1.1} z={1.51} color={color} opacity={0.5} />
        </group>
      ))}

      {/* Portico: columns, entablature, pediment */}
      {columns.map((x) => (
        <mesh key={x} position={[x, 0.9 + 1.8, 1.6]} material={stone}>
          <cylinderGeometry args={[0.2, 0.24, 3.6, 12]} />
        </mesh>
      ))}
      <mesh position={[0, 0.9 + 3.8, 0.6]} material={stone}>
        <boxGeometry args={[7.4, 0.4, 2.6]} />
        <ThinEdges color={color} opacity={0.7} transparent />
      </mesh>
      <Gable width={7.4} height={1.4} depth={2.6} position={[0, 0.9 + 4, 0.6]} material={stone} />
      {/* Pediment glow line */}
      <mesh position={[0, 0.9 + 4.05, 1.92]} raycast={noRaycast}>
        <boxGeometry args={[7.4, 0.06, 0.02]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      {/* Drum and dome */}
      <mesh position={[0, 0.9 + 4.2 + 0.5, -1.3]} material={body}>
        <cylinderGeometry args={[1.7, 1.8, 1, 24]} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      <mesh position={[0, 0.9 + 4.2 + 1, -1.3]}>
        <sphereGeometry args={[1.7, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#0d0d18" emissive={color} emissiveIntensity={0.18} metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.9 + 4.2 + 1, -1.3]} raycast={noRaycast}>
        <sphereGeometry args={[1.72, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.9 + 4.2 + 2.95, -1.3]} raycast={noRaycast}>
        <cylinderGeometry args={[0.18, 0.25, 0.5, 8]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      <GraduationCap y={10.2} color={color} reducedMotion={reducedMotion} />
    </group>
  );
}

function CollegeBlock({ color, reducedMotion }: { color: string; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, 0.05);
  const flagRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!flagRef.current || reducedMotion) return;
    flagRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 2.2) * 0.25;
  });

  return (
    <group>
      {/* Forecourt */}
      <mesh position={[0, 0.02, 3.3]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <planeGeometry args={[7, 2.6]} />
        <meshBasicMaterial color={color} transparent opacity={0.08} />
      </mesh>

      {/* Three-storey teaching block with a taller stair core */}
      <mesh position={[0, 2.7, 0]} material={body}>
        <boxGeometry args={[6.4, 5.4, 4]} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      <WindowBands width={5.6} rows={3} bottom={1.2} gap={1.6} z={2.01} color={color} opacity={0.6} />
      <mesh position={[2.6, 3.4, 0.4]} material={body}>
        <boxGeometry args={[1.6, 6.8, 3]} />
        <ThinEdges color={color} opacity={0.6} transparent />
      </mesh>
      <mesh position={[2.6, 3.4, 1.91]} raycast={noRaycast}>
        <planeGeometry args={[0.35, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} toneMapped={false} />
      </mesh>

      {/* Entrance canopy */}
      <mesh position={[-0.8, 1.5, 2.6]} material={body}>
        <boxGeometry args={[3, 0.15, 1.3]} />
        <ThinEdges color={color} opacity={0.8} transparent />
      </mesh>
      {[-2.1, 0.5].map((x) => (
        <mesh key={x} position={[x, 0.75, 3.1]} raycast={noRaycast}>
          <cylinderGeometry args={[0.05, 0.05, 1.5, 6]} />
          <meshBasicMaterial color={color} />
        </mesh>
      ))}

      {/* Open book on the roof */}
      <group position={[-0.8, 5.4 + 0.75, 0]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.62, 0, 0]} rotation={[0, 0, side * -0.35]} raycast={noRaycast}>
            <boxGeometry args={[1.2, 0.06, 1.5]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        ))}
        <mesh position={[0, 0.25, 0]} raycast={noRaycast}>
          <boxGeometry args={[0.04, 0.3, 1.5]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      </group>

      {/* Flagpole */}
      <mesh position={[-3.6, 3, 3]} raycast={noRaycast}>
        <cylinderGeometry args={[0.04, 0.05, 6, 6]} />
        <meshBasicMaterial color="#cccccc" />
      </mesh>
      <mesh ref={flagRef} position={[-3.6, 5.6, 3]} raycast={noRaycast}>
        <planeGeometry args={[1.3, 0.75]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      <GraduationCap y={8.6} color={color} reducedMotion={reducedMotion} />
    </group>
  );
}

function SchoolHouse({ color, reducedMotion }: { color: string; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, 0.05);
  return (
    <group>
      <mesh position={[0, 1.6, 0]} material={body}>
        <boxGeometry args={[6, 3.2, 3.6]} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      <WindowBands width={5} rows={1} bottom={1.9} gap={1.6} z={1.81} color={color} opacity={0.55} />
      <Gable width={6.4} height={1.8} depth={3.8} position={[0, 3.2, 0]} material={body} />
      {/* Bell tower */}
      <mesh position={[0, 5.6, 0]} material={body}>
        <boxGeometry args={[1.1, 1.4, 1.1]} />
        <ThinEdges color={color} opacity={0.8} transparent />
      </mesh>
      <mesh position={[0, 6.8, 0]} rotation={[0, Math.PI / 4, 0]} material={body}>
        <coneGeometry args={[0.95, 1.1, 4]} />
      </mesh>
      <GraduationCap y={8.6} color={color} reducedMotion={reducedMotion} />
    </group>
  );
}

export function EducationBuilding({ position, rotation, edu, reducedMotion = false }: {
  position: [number, number, number];
  rotation: [number, number, number];
  edu: EducationEntry;
  reducedMotion?: boolean;
}) {
  const color = edu.color || '#ff8c00';
  const kind = campusKind(edu.type);
  const subtitle = [edu.type ? `[${edu.type}]` : null, edu.year].filter(Boolean).join('  ');

  return (
    <group position={position} rotation={rotation}>
      {kind === 'university' && <UniversityHall color={color} reducedMotion={reducedMotion} />}
      {kind === 'college' && <CollegeBlock color={color} reducedMotion={reducedMotion} />}
      {kind === 'school' && <SchoolHouse color={color} reducedMotion={reducedMotion} />}
      <NameLabel y={kind === 'university' ? 11.4 : 9.8} title={edu.institution || 'Institution'} subtitle={subtitle} color={color} />
    </group>
  );
}

// ==========================================
// WORK EXPERIENCE
// ==========================================

export interface ExperienceEntry {
  id?: string;
  organization?: string;
  role?: string;
  timestamp?: string;
  /** Optional override for the building style. */
  buildingType?: CompanyKind;
}

export type CompanyKind = 'hq' | 'studio' | 'service' | 'lab';

/** Pick a building style from the role and organisation; `buildingType` in the data wins. */
export function companyKind(exp: ExperienceEntry): CompanyKind {
  if (exp.buildingType && ['hq', 'studio', 'service', 'lab'].includes(exp.buildingType)) return exp.buildingType;
  const text = `${exp.organization ?? ''} ${exp.role ?? ''}`.toLowerCase();
  if (/founder|\bceo\b|\bcto\b|director|owner/.test(text)) return 'hq';
  if (/support|technician|hardware|repair|network|helpdesk|computer systems/.test(text)) return 'service';
  if (/trainee|intern|student|club|society|research|\blab\b/.test(text)) return 'lab';
  return 'studio';
}

/** Footprint radius used to keep project landmarks clear of a company building. */
export const COMPANY_FOOTPRINT = 4;

/** Founder / executive role: a glass corporate tower with a crown and antenna. */
function HeadquartersTower({ color, isCurrent, reducedMotion }: { color: string; isCurrent: boolean; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, isCurrent ? 0.3 : 0.08);
  const ringRef = useRef<THREE.Mesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (reducedMotion) return;
    if (ringRef.current) ringRef.current.rotation.z = state.clock.elapsedTime * 0.6;
    if (beaconRef.current) beaconRef.current.visible = Math.sin(state.clock.elapsedTime * 4) > 0;
  });

  return (
    <group>
      {/* Lobby podium */}
      <mesh position={[0, 0.8, 0]} material={body}>
        <boxGeometry args={[5.4, 1.6, 5]} />
        <ThinEdges color={color} opacity={0.5} transparent />
      </mesh>
      <mesh position={[0, 0.7, 2.51]} raycast={noRaycast}>
        <planeGeometry args={[2.4, 1.2]} />
        <meshBasicMaterial color={color} transparent opacity={0.6} toneMapped={false} />
      </mesh>
      {/* Two-tier glass tower */}
      <mesh position={[0, 1.6 + 4, 0]} material={body}>
        <boxGeometry args={[3.8, 8, 3.8]} />
        <ThinEdges color={color} opacity={isCurrent ? 0.9 : 0.45} transparent />
      </mesh>
      <WindowBands width={3.2} rows={9} bottom={2.2} gap={0.85} z={1.91} color={color} opacity={isCurrent ? 0.6 : 0.3} />
      <mesh position={[0, 9.6 + 1.5, 0]} material={body}>
        <boxGeometry args={[2.8, 3, 2.8]} />
        <ThinEdges color={color} opacity={0.7} transparent />
      </mesh>
      {/* Logo ring on the crown */}
      <mesh ref={ringRef} position={[0, 11.1, 1.5]} raycast={noRaycast}>
        <torusGeometry args={[0.8, 0.07, 8, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {/* Helipad and antenna */}
      <mesh position={[0, 12.65, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <ringGeometry args={[0.8, 1, 24]} />
        <meshBasicMaterial color={color} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[1, 13.8, -1]} raycast={noRaycast}>
        <cylinderGeometry args={[0.04, 0.06, 2.4, 6]} />
        <meshBasicMaterial color="#aaaaaa" />
      </mesh>
      <mesh ref={beaconRef} position={[1, 15.05, -1]} raycast={noRaycast}>
        <sphereGeometry args={[0.14, 8, 8]} />
        <meshBasicMaterial color="#ff0055" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Software company: a cantilevered stack of offset office floors with a code sign. */
function SoftwareStudio({ color, isCurrent, reducedMotion }: { color: string; isCurrent: boolean; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, isCurrent ? 0.3 : 0.07);
  const signRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (signRef.current && !reducedMotion) signRef.current.position.y = 9.4 + Math.sin(state.clock.elapsedTime * 1.5) * 0.12;
  });
  const floors: { y: number; x: number; z: number; w: number; d: number; turn: number }[] = [
    { y: 1.3, x: 0, z: 0, w: 4.6, d: 3.6, turn: 0 },
    { y: 3.8, x: 0.6, z: 0.5, w: 4.2, d: 3.4, turn: 0.12 },
    { y: 6.3, x: -0.4, z: -0.2, w: 3.8, d: 3.2, turn: -0.1 },
  ];

  return (
    <group>
      {floors.map((floor, i) => (
        <group key={i} position={[floor.x, floor.y, floor.z]} rotation={[0, floor.turn, 0]}>
          <mesh material={body}>
            <boxGeometry args={[floor.w, 2.4, floor.d]} />
            <ThinEdges color={color} opacity={isCurrent ? 0.9 : 0.45} transparent />
          </mesh>
          {/* Full-height glazing strip on the front of each floor */}
          <mesh position={[0, 0, floor.d / 2 + 0.01]} raycast={noRaycast}>
            <planeGeometry args={[floor.w - 0.4, 1.5]} />
            <meshBasicMaterial color={color} transparent opacity={isCurrent ? 0.45 : 0.22} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Rooftop "</>" sign */}
      <group ref={signRef} position={[-0.4, 9.4, 0]}>
        <Text fontSize={1.2} color={color} anchorX="center" anchorY="middle" outlineWidth={0.03} outlineColor="#000" raycast={noRaycast}>
          {'</>'}
        </Text>
      </group>
    </group>
  );
}

/** IT support / hardware: a low workshop with a roller door, plus a server rack and a dish. */
function ServiceWorkshop({ color, isCurrent, reducedMotion }: { color: string; isCurrent: boolean; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, isCurrent ? 0.3 : 0.07);
  const ledsRef = useRef<THREE.InstancedMesh>(null);
  const dishRef = useRef<THREE.Group>(null);
  const ledCount = 24;

  const ledColors = useMemo(() => {
    const palette = [new THREE.Color(color), new THREE.Color('#00ff9d'), new THREE.Color('#ffb300')];
    return Array.from({ length: ledCount }, (_, i) => palette[(i * 7) % palette.length]);
  }, [color]);
  const ledOff = useMemo(() => new THREE.Color('#111111'), []);
  const lastTick = useRef(-1);

  // Lay out the LED grid on the rack front once.
  useLayoutEffect(() => {
    const leds = ledsRef.current;
    if (!leds) return;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < ledCount; i++) {
      matrix.setPosition(-0.35 + (i % 3) * 0.35, 0.6 + Math.floor(i / 3) * 0.62, 0);
      leds.setMatrixAt(i, matrix);
      leds.setColorAt(i, ledColors[i]);
    }
    leds.instanceMatrix.needsUpdate = true;
    if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
  }, [ledColors]);

  useFrame((state) => {
    if (reducedMotion) return;
    if (dishRef.current) dishRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.8;
    const leds = ledsRef.current;
    if (!leds) return;
    const tick = Math.floor(state.clock.elapsedTime * 6);
    if (tick === lastTick.current) return;
    lastTick.current = tick;
    for (let i = 0; i < ledCount; i++) leds.setColorAt(i, (i * 13 + tick) % 5 === 0 ? ledOff : ledColors[i]);
    if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {/* Workshop shed */}
      <mesh position={[-0.9, 1.6, 0]} material={body}>
        <boxGeometry args={[5, 3.2, 4.2]} />
        <ThinEdges color={color} opacity={isCurrent ? 0.9 : 0.45} transparent />
      </mesh>
      <Gable width={5.2} height={0.9} depth={4.4} position={[-0.9, 3.2, 0]} material={body} />
      {/* Roller door slats */}
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[-1.6, 0.25 + i * 0.36, 2.11]} raycast={noRaycast}>
          <planeGeometry args={[2.4, 0.22]} />
          <meshBasicMaterial color={color} transparent opacity={isCurrent ? 0.55 : 0.25} />
        </mesh>
      ))}
      {/* Service sign */}
      <mesh position={[0.9, 2.6, 2.11]} raycast={noRaycast}>
        <planeGeometry args={[1.3, 0.9]} />
        <meshBasicMaterial color="#05050a" />
      </mesh>
      <Text position={[0.9, 2.6, 2.13]} fontSize={0.32} color={color} anchorX="center" anchorY="middle" raycast={noRaycast}>
        {'IT\nSERVICE'}
      </Text>

      {/* Server rack tower with blinking LEDs */}
      <group position={[2.6, 0, -0.6]}>
        <mesh position={[0, 2.6, 0]} material={body}>
          <boxGeometry args={[1.4, 5.2, 1.4]} />
          <ThinEdges color={color} opacity={0.7} transparent />
        </mesh>
        <instancedMesh ref={ledsRef} args={[undefined, undefined, ledCount]} position={[0, 0, 0.71]} raycast={noRaycast}>
          <planeGeometry args={[0.16, 0.1]} />
          <meshBasicMaterial toneMapped={false} />
        </instancedMesh>
      </group>

      {/* Satellite dish on the roof */}
      <group ref={dishRef} position={[-2.4, 3.9, -0.8]}>
        <mesh position={[0, 0.5, 0]} rotation={[-0.7, 0, 0]} raycast={noRaycast}>
          <sphereGeometry args={[0.75, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={0.7} />
        </mesh>
        <mesh position={[0, 0.2, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[0.05, 0.08, 0.6, 6]} />
          <meshBasicMaterial color="#aaaaaa" />
        </mesh>
      </group>
    </group>
  );
}

/** Dev team / trainee programme: a round innovation lab with a glass dome and orbiting data cubes. */
function InnovationLab({ color, isCurrent, reducedMotion }: { color: string; isCurrent: boolean; reducedMotion: boolean }) {
  const body = useBodyMaterial(color, isCurrent ? 0.3 : 0.07);
  const orbitRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (orbitRef.current && !reducedMotion) orbitRef.current.rotation.y = state.clock.elapsedTime * 0.8;
  });

  return (
    <group>
      <mesh position={[0, 0.4, 0]} material={body}>
        <cylinderGeometry args={[3, 3.2, 0.8, 32]} />
        <ThinEdges color={color} opacity={0.4} transparent />
      </mesh>
      <mesh position={[0, 0.8 + 1.6, 0]} material={body}>
        <cylinderGeometry args={[2.4, 2.4, 3.2, 32]} />
      </mesh>
      {/* Glowing window ring */}
      <mesh position={[0, 2.6, 0]} raycast={noRaycast}>
        <cylinderGeometry args={[2.42, 2.42, 0.9, 32, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={isCurrent ? 0.55 : 0.28} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      {/* Glass dome */}
      <mesh position={[0, 4, 0]} raycast={noRaycast}>
        <sphereGeometry args={[2.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#0b1020" emissive={color} emissiveIntensity={0.12} transparent opacity={0.55} metalness={0.9} roughness={0.1} />
      </mesh>
      <mesh position={[0, 4, 0]} raycast={noRaycast}>
        <sphereGeometry args={[2.43, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.4} />
      </mesh>
      {/* Data cubes orbiting the dome */}
      <group ref={orbitRef} position={[0, 5.2, 0]}>
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.sin(a) * 3.1, Math.cos(a * 2) * 0.4, Math.cos(a) * 3.1]} rotation={[a, a, 0]} raycast={noRaycast}>
              <boxGeometry args={[0.4, 0.4, 0.4]} />
              <meshBasicMaterial color={color} wireframe toneMapped={false} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

const COMPANY_LABEL_Y: Record<CompanyKind, number> = { hq: 15.8, studio: 10.8, service: 6.2, lab: 7.6 };

export function CompanyBuilding({ position, rotation, themeColor, isCurrent, exp, reducedMotion = false, onSelect }: {
  position: [number, number, number];
  rotation: [number, number, number];
  themeColor: string;
  isCurrent: boolean;
  exp: ExperienceEntry;
  reducedMotion?: boolean;
  onSelect?: () => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const kind = companyKind(exp);

  useFrame((state) => {
    if (!groupRef.current) return;
    const pulse = isCurrent && !reducedMotion ? 1 + Math.sin(state.clock.elapsedTime * 3) * 0.012 : 1;
    groupRef.current.scale.setScalar(pulse);
  });

  const props = { color: themeColor, isCurrent, reducedMotion };
  const subtitle = [exp.role?.trim(), exp.timestamp?.trim()].filter(Boolean).join(' · ');

  return (
    <group
      position={position}
      rotation={rotation}
      ref={groupRef}
      onClick={onSelect ? (event) => { event.stopPropagation(); onSelect(); } : undefined}
      onPointerOver={onSelect ? () => { document.body.style.cursor = 'pointer'; } : undefined}
      onPointerOut={onSelect ? () => { document.body.style.cursor = ''; } : undefined}
    >
      {kind === 'hq' && <HeadquartersTower {...props} />}
      {kind === 'studio' && <SoftwareStudio {...props} />}
      {kind === 'service' && <ServiceWorkshop {...props} />}
      {kind === 'lab' && <InnovationLab {...props} />}
      <NameLabel y={COMPANY_LABEL_Y[kind]} title={exp.organization?.trim() || 'Company'} subtitle={subtitle} color={themeColor} dim={!isCurrent} />
    </group>
  );
}
