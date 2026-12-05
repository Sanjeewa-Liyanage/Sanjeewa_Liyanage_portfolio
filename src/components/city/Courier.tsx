'use client';

// COURIER-01: a hover robot that tours the project landmarks.
// It drives out to a circular service lane (kept free of buildings), follows the lane, then pulls up
// in front of the next landmark, scans it, and reports the arrival so the page can show details.
// All motion lives in refs inside useFrame; React only hears about leg starts and arrivals.

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';
import { SERVICE_LANE_RADIUS } from '@/lib/landmarks';

export interface CourierStop {
  id: string;
  /** Where the robot parks. */
  x: number;
  z: number;
  /** What it faces and scans while parked. */
  lookX: number;
  lookZ: number;
}

export type CourierEvent =
  | { phase: 'transit'; toId: string; stop: number; total: number }
  | { phase: 'arrived'; id: string; stop: number; total: number };

const SERVICE_RING = SERVICE_LANE_RADIUS; // outside the central filler towers
const SPEED = 3.6; // world units per second
const DWELL_SECONDS = 9;
const TURN_RATE = 6;
const noRaycast = () => null;

interface Leg {
  points: THREE.Vector3[];
  /** Cumulative distance at each point. */
  lengths: number[];
  total: number;
}

function buildLeg(from: CourierStop, to: CourierStop): Leg {
  const points: THREE.Vector3[] = [new THREE.Vector3(from.x, 0, from.z)];
  const a0 = Math.atan2(from.x, from.z);
  const a1 = Math.atan2(to.x, to.z);
  let delta = a1 - a0;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.12));
  for (let i = 0; i <= steps; i++) {
    const angle = a0 + (delta * i) / steps;
    points.push(new THREE.Vector3(Math.sin(angle) * SERVICE_RING, 0, Math.cos(angle) * SERVICE_RING));
  }
  points.push(new THREE.Vector3(to.x, 0, to.z));

  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  return { points, lengths, total: lengths[lengths.length - 1] };
}

function pointAt(leg: Leg, distance: number, out: THREE.Vector3) {
  const { points, lengths } = leg;
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < distance) i++;
  const span = lengths[i] - lengths[i - 1] || 1;
  return out.copy(points[i - 1]).lerp(points[i], Math.min(1, Math.max(0, (distance - lengths[i - 1]) / span)));
}

function shortestAngle(from: number, to: number) {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

export function Courier({ stops, paused, skipSignal, reducedMotion, onEvent }: {
  stops: CourierStop[];
  paused: boolean;
  /** Increment to skip the current dwell (or the rest of the current trip). */
  skipSignal: number;
  reducedMotion: boolean;
  onEvent?: (event: CourierEvent) => void;
}) {
  const invalidate = useThree((state) => state.invalidate);
  const robotRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const armRefs = useRef<(THREE.Mesh | null)[]>([]);
  const beamRef = useRef<THREE.Mesh>(null);
  const tipRef = useRef<THREE.Mesh>(null);

  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  // Mutable trip state, reset whenever the set of stops changes.
  const trip = useRef({ index: 0, distance: 0, phase: 'travel' as 'travel' | 'dwell', dwell: 0, heading: 0, leg: null as Leg | null });
  const scratch = useMemo(() => ({ position: new THREE.Vector3(), ahead: new THREE.Vector3() }), []);
  const stopsKey = stops.map((stop) => `${stop.id}:${stop.x.toFixed(2)}:${stop.z.toFixed(2)}`).join('|');

  const emit = (event: CourierEvent) => onEventRef.current?.(event);

  // Start (or restart) the tour from a point on the service ring in front of the first stop.
  useEffect(() => {
    if (stops.length === 0) return;
    const first = stops[0];
    const angle = Math.atan2(first.x, first.z);
    const origin: CourierStop = { id: 'depot', x: Math.sin(angle - 0.4) * SERVICE_RING, z: Math.cos(angle - 0.4) * SERVICE_RING, lookX: 0, lookZ: 0 };
    trip.current = { index: 0, distance: 0, phase: 'travel', dwell: 0, heading: 0, leg: buildLeg(origin, first) };
    onEventRef.current?.({ phase: 'transit', toId: first.id, stop: 1, total: stops.length });
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsKey]);

  const arrive = () => {
    const state = trip.current;
    const stop = stops[state.index];
    if (!stop) return;
    state.phase = 'dwell';
    state.dwell = DWELL_SECONDS;
    state.distance = state.leg?.total ?? 0;
    emit({ phase: 'arrived', id: stop.id, stop: state.index + 1, total: stops.length });
  };

  const depart = () => {
    const state = trip.current;
    const from = stops[state.index];
    const nextIndex = (state.index + 1) % stops.length;
    const to = stops[nextIndex];
    if (!from || !to) return;
    state.index = nextIndex;
    state.phase = 'travel';
    state.distance = 0;
    state.leg = buildLeg(from, to);
    emit({ phase: 'transit', toId: to.id, stop: nextIndex + 1, total: stops.length });
  };

  // Skip button: end the dwell, or finish the trip instantly.
  const lastSkip = useRef(skipSignal);
  useEffect(() => {
    if (skipSignal === lastSkip.current) return;
    lastSkip.current = skipSignal;
    if (trip.current.phase === 'dwell') depart();
    else arrive();
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipSignal]);

  // Reduced motion: no driving; hop between stops on a timer instead.
  useEffect(() => {
    if (!reducedMotion || paused || stops.length === 0) return;
    if (trip.current.phase === 'travel') arrive();
    const id = window.setInterval(() => {
      depart();
      arrive();
      invalidate();
    }, DWELL_SECONDS * 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, paused, stopsKey]);

  useFrame((frameState, rawDelta) => {
    const robot = robotRef.current;
    const state = trip.current;
    const stop = stops[state.index];
    if (!robot || !state.leg || !stop) return;
    const delta = Math.min(rawDelta, 0.1);
    const t = frameState.clock.elapsedTime;
    const moving = state.phase === 'travel' && !paused && !reducedMotion;

    if (moving) {
      state.distance = Math.min(state.leg.total, state.distance + SPEED * delta);
      if (state.distance >= state.leg.total) arrive();
    } else if (state.phase === 'dwell' && !paused && !reducedMotion) {
      state.dwell -= delta;
      if (state.dwell <= 0) depart();
    }

    const { position, ahead } = scratch;
    pointAt(state.leg, state.distance, position);
    robot.position.set(position.x, 0, position.z);

    // Face along the path while driving, at the landmark while parked.
    let targetHeading = state.heading;
    if (state.phase === 'travel') {
      pointAt(state.leg, Math.min(state.leg.total, state.distance + 0.6), ahead);
      if (ahead.distanceToSquared(position) > 1e-4) targetHeading = Math.atan2(ahead.x - position.x, ahead.z - position.z);
    } else {
      targetHeading = Math.atan2(stop.lookX - position.x, stop.lookZ - position.z);
    }
    state.heading += shortestAngle(state.heading, targetHeading) * Math.min(1, delta * TURN_RATE);
    robot.rotation.y = reducedMotion ? targetHeading : state.heading;

    if (bodyRef.current) {
      bodyRef.current.position.y = 0.55 + (reducedMotion ? 0 : Math.sin(t * 3.2) * 0.07);
      bodyRef.current.rotation.x = moving ? 0.12 : 0; // leans into the drive
    }
    armRefs.current.forEach((arm, i) => {
      if (arm) arm.rotation.x = moving ? Math.sin(t * 7 + i * Math.PI) * 0.5 : -0.9; // arms up to scan
    });
    if (beamRef.current) {
      beamRef.current.visible = state.phase === 'dwell';
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + (Math.sin(t * 5) * 0.5 + 0.5) * 0.12;
    }
    if (tipRef.current) tipRef.current.visible = Math.sin(t * 6) > -0.2;
  });

  if (stops.length === 0) return null;
  const beamLength = 4.2;

  return (
    <group ref={robotRef}>
      <group scale={1.5}>
      {/* Hover pad + thruster glow */}
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={noRaycast}>
        <ringGeometry args={[0.25, 0.45, 24]} />
        <meshBasicMaterial color="#00f3ff" transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <group ref={bodyRef} position={[0, 0.55, 0]}>
        {/* Torso */}
        <mesh raycast={noRaycast}>
          <capsuleGeometry args={[0.3, 0.32, 4, 12]} />
          <meshStandardMaterial color="#c9d3e6" metalness={0.6} roughness={0.35} emissive="#00f3ff" emissiveIntensity={0.15} />
        </mesh>
        <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={noRaycast}>
          <torusGeometry args={[0.305, 0.03, 6, 24]} />
          <meshBasicMaterial color="#ffb300" toneMapped={false} />
        </mesh>
        {/* Head with visor */}
        <group position={[0, 0.58, 0]}>
          <mesh raycast={noRaycast}>
            <boxGeometry args={[0.52, 0.34, 0.42]} />
            <meshStandardMaterial color="#d7deec" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.01, 0.215]} raycast={noRaycast}>
            <planeGeometry args={[0.42, 0.16]} />
            <meshBasicMaterial color="#00f3ff" toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.3, 0]} raycast={noRaycast}>
            <cylinderGeometry args={[0.015, 0.015, 0.28, 6]} />
            <meshStandardMaterial color="#888" />
          </mesh>
          <mesh ref={tipRef} position={[0, 0.46, 0]} raycast={noRaycast}>
            <sphereGeometry args={[0.05, 8, 8]} />
            <meshBasicMaterial color="#ff0055" toneMapped={false} />
          </mesh>
          {/* Scanner beam (visible while parked) */}
          <mesh ref={beamRef} position={[0, 0, beamLength / 2 + 0.2]} rotation={[-Math.PI / 2, 0, 0]} visible={false} raycast={noRaycast}>
            <coneGeometry args={[1.3, beamLength, 20, 1, true]} />
            <meshBasicMaterial color="#00f3ff" transparent opacity={0.15} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        </group>
        {/* Arms */}
        {[-1, 1].map((side, i) => (
          <mesh key={side} ref={(mesh) => { armRefs.current[i] = mesh; }} position={[side * 0.4, 0.12, 0]} raycast={noRaycast}>
            <capsuleGeometry args={[0.07, 0.32, 4, 8]} />
            <meshStandardMaterial color="#9aa6bf" metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
      </group>
      </group>
      <Billboard position={[0, 2.75, 0]}>
        <Text fontSize={0.32} color="#00f3ff" anchorX="center" anchorY="bottom" outlineWidth={0.03} outlineColor="#000" raycast={noRaycast}>
          COURIER-01
        </Text>
      </Billboard>
    </group>
  );
}
