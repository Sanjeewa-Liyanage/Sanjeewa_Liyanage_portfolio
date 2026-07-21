'use client';

import { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Sphere, Line, Text } from '@react-three/drei';
import * as THREE from 'three';

const NODES = [
  { id: 'core', position: [0, 0, 0], label: 'Core API Gateway' },
  { id: 'db1', position: [-3, 2, -2], label: 'User DB (Sharded)' },
  { id: 'db2', position: [3, 2, -2], label: 'Logs DB' },
  { id: 'auth', position: [-2, -2, 2], label: 'Auth Service' },
  { id: 'cache', position: [2, -2, 2], label: 'Redis Cache' },
];

const EDGES = [
  ['core', 'db1'],
  ['core', 'db2'],
  ['core', 'auth'],
  ['core', 'cache'],
  ['auth', 'db1'],
];

function NetworkGraph() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.1;
    }
  });

  const nodeMap = useMemo(() => {
    const map = new Map();
    NODES.forEach((n) => map.set(n.id, n));
    return map;
  }, []);

  return (
    <group ref={groupRef}>
      {NODES.map((node) => (
        <group key={node.id} position={new THREE.Vector3(...node.position)}>
          <Sphere args={[0.2, 16, 16]}>
            <meshStandardMaterial color="#00f3ff" emissive="#00f3ff" emissiveIntensity={2} />
          </Sphere>
          <Text
            position={[0, 0.4, 0]}
            fontSize={0.2}
            color="#fafafa"
            anchorX="center"
            anchorY="middle"
          >
            {node.label}
          </Text>
        </group>
      ))}
      
      {EDGES.map((edge, idx) => {
        const start = nodeMap.get(edge[0]).position;
        const end = nodeMap.get(edge[1]).position;
        return (
          <Line
            key={idx}
            points={[start, end]}
            color="#00ff9d"
            lineWidth={1}
            dashed={true}
            dashSize={0.1}
            gapSize={0.1}
          />
        );
      })}
    </group>
  );
}

export default function HeroScene() {
  return (
    <div className="w-full h-[60vh] min-h-[500px] relative rounded-xl overflow-hidden glass-panel">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/50 pointer-events-none z-10" />
      <div className="absolute top-4 left-4 z-20 font-mono text-xs text-neon-emerald">
        <p>SYSTEM BOOT...</p>
        <p>INITIALIZING NETWORK TOPOLOGY...</p>
        <p>STATUS: ONLINE</p>
      </div>
      
      <Canvas camera={{ position: [0, 2, 8], fov: 45 }}>
        <color attach="background" args={['#050505']} />
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} intensity={1} color="#00f3ff" />
        <NetworkGraph />
        <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={0.5} />
      </Canvas>
    </div>
  );
}
