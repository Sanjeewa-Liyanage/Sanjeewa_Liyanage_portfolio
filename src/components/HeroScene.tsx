'use client';

import { useRef, useState, useMemo, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Box, Html, Stars, Text, CameraControls } from '@react-three/drei';
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GitBranch, ExternalLink, X, ChevronLeft } from 'lucide-react';

// Procedurally generated background buildings for the cyberpunk city
function CityGrid() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (meshRef.current) {
      let i = 0;
      for (let x = -25; x <= 25; x += 5) {
        for (let z = -25; z <= 25; z += 5) {
          // Leave the center empty for project buildings
          if (Math.abs(x) < 12 && Math.abs(z) < 12) continue;

          // Add a 40% chance to skip a building to make the skyline less dense
          if (Math.random() > 0.6) continue;

          const height = Math.random() * 8 + 2;
          dummy.position.set(x + (Math.random() - 0.5), height / 2, z + (Math.random() - 0.5));
          dummy.scale.set(1 + Math.random(), height, 1 + Math.random());
          dummy.updateMatrix();
          meshRef.current.setMatrixAt(i++, dummy.matrix);
        }
      }
      meshRef.current.instanceMatrix.needsUpdate = true;
      meshRef.current.count = i;
    }
  }, [dummy]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, 1000]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#050510" roughness={0.2} metalness={0.9} />
    </instancedMesh>
  );
}

// Glowing neon grid on the ground
function GroundGrid() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
      <planeGeometry args={[100, 100, 100, 100]} />
      <meshBasicMaterial color="#00f3ff" wireframe transparent opacity={0.08} />
    </mesh>
  );
}

// Project HUD Component
function ProjectHUD({ project, color, onSelect, isSelected }: any) {
  return (
    <>
      {/* Floating Holographic Label */}
      {!isSelected && (
        <Text
          position={[0, 6, 0]}
          fontSize={0.5}
          color="#ffffff"
          anchorX="center"
          anchorY="bottom"
          outlineWidth={0.05}
          outlineColor={color}
        >
          {project.title}
        </Text>
      )}

      {/* Detailed HTML HUD when Selected */}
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

            {project.architecture && (
              <div className="mb-4">
                <div className="text-[10px] text-gray-500 mb-1">ARCHITECTURE</div>
                <p className="text-[10px] text-gray-400">{project.architecture}</p>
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

// Individual project represented as a neon skyscraper
function ProjectBuilding({ project, position, color, onSelect, isSelected }: any) {
  const [hovered, setHovered] = useState(false);

  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (glowRef.current) {
      glowRef.current.rotation.y += 0.01;
    }
    if (meshRef.current) {
      // Gentle floating effect
      meshRef.current.position.y = 2 + Math.sin(state.clock.elapsedTime * 1.5 + position[0]) * 0.2;
    }
  });

  return (
    <group position={position}>
      {/* The Building Core */}
      <Box
        ref={meshRef}
        args={[1.5, 4, 1.5]}
        position={[0, 2, 0]}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        onClick={(e) => { e.stopPropagation(); onSelect(project); }}
      >
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={hovered || isSelected ? 3 : 0.8}
          metalness={0.8}
          roughness={0.2}
          wireframe={isSelected}
        />
      </Box>

      {/* Outer wireframe glow */}
      <mesh ref={glowRef} position={[0, 2, 0]}>
        <cylinderGeometry args={[1.3, 1.3, 5, 8]} />
        <meshBasicMaterial color={color} transparent opacity={hovered ? 0.4 : 0.1} wireframe />
      </mesh>

      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
}

// Small worker robot for construction sites
function WorkerRobot({ position, color, phase }: any) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = state.clock.elapsedTime * 2 + phase;
      ref.current.position.y = position[1] + Math.abs(Math.sin(state.clock.elapsedTime * 5 + phase)) * 0.1;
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

// Construction building for ongoing projects
function ConstructionBuilding({ project, position, color, onSelect, isSelected }: any) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const craneRef = useRef<THREE.Group>(null);
  
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.5 + position[0]) * 0.1;
    }
    if (craneRef.current) {
      craneRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 1.5;
    }
  });

  return (
    <group position={position}>
      <group 
        ref={groupRef}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        onClick={(e) => { e.stopPropagation(); onSelect(project); }}
      >
        {/* Core unfinished building */}
        <mesh position={[0, 1, 0]}>
          <boxGeometry args={[1.5, 2, 1.5]} />
          <meshStandardMaterial
            color="#222"
            metalness={0.8}
            roughness={0.2}
            wireframe={isSelected}
          />
        </mesh>
        
        {/* Exposed Beams (Scaffolding) */}
        <mesh position={[0, 3, 0]}>
          <boxGeometry args={[1.6, 2, 1.6]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={hovered || isSelected ? 0.8 : 0.4} />
        </mesh>
        
        {/* Crane */}
        <group ref={craneRef} position={[0.6, 4, 0]}>
          {/* Mast */}
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.1, 1, 0.1]} />
            <meshStandardMaterial color="#eb9800" />
          </mesh>
          {/* Jib */}
          <mesh position={[-0.5, 1, 0]}>
            <boxGeometry args={[1.5, 0.1, 0.1]} />
            <meshStandardMaterial color="#eb9800" />
          </mesh>
          {/* Cable */}
          <mesh position={[-1, 0.5, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 1]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          {/* Hook/Load */}
          <mesh position={[-1, 0, 0]}>
            <boxGeometry args={[0.2, 0.2, 0.2]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>

        {/* Worker Robots */}
        <WorkerRobot position={[0.9, 0, 0.9]} color={color} phase={0} />
        <WorkerRobot position={[-0.9, 2, 0]} color={color} phase={1.5} />
        <WorkerRobot position={[0, 4.1, 0.5]} color={color} phase={3} />
      </group>

      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
}

// Science lab for research projects
function ResearchLab({ project, position, color, onSelect, isSelected, isOngoing = false }: any) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const craneRef = useRef<THREE.Group>(null);
  
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.5 + position[0]) * 0.1;
    }
    if (ringRef.current) {
      ringRef.current.rotation.y = state.clock.elapsedTime;
      ringRef.current.rotation.z = Math.sin(state.clock.elapsedTime * 2) * 0.2;
    }
    if (isOngoing && craneRef.current) {
      craneRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 1.5;
    }
  });

  return (
    <group position={position}>
      <group 
        ref={groupRef}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        onClick={(e) => { e.stopPropagation(); onSelect(project); }}
      >
        {/* Base Cylinder */}
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[1.5, 1.5, 1, 16]} />
          <meshStandardMaterial
            color={isOngoing ? "#222" : "#111"}
            metalness={isOngoing ? 0.8 : 0.9}
            roughness={isOngoing ? 0.2 : 0.1}
            wireframe={isSelected}
          />
        </mesh>
        
        {/* Glass Dome */}
        {isOngoing ? (
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[1.4, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
          </mesh>
        ) : (
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[1.4, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial 
              color="#fff" 
              transparent 
              opacity={0.3} 
              roughness={0} 
              metalness={0.1}
              transmission={0.9}
              ior={1.5}
              emissive={color}
              emissiveIntensity={hovered || isSelected ? 1 : 0.2}
            />
          </mesh>
        )}

        {/* Central Core (Inside Dome) */}
        <mesh position={[0, 1, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 1.5]} />
          <meshBasicMaterial color={color} />
        </mesh>

        {/* Rotating Energy Ring */}
        <mesh ref={ringRef} position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.8, 0.05, 16, 32]} />
          <meshBasicMaterial color={color} transparent={isOngoing} opacity={isOngoing ? 0.5 : 1} />
        </mesh>

        {/* Antennas */}
        {!isOngoing && (
          <>
            <mesh position={[1, 1, 1]} rotation={[0.2, 0.2, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 1.5]} />
              <meshStandardMaterial color="#aaa" />
            </mesh>
            <mesh position={[1, 1.75, 1]} rotation={[0.2, 0.2, 0]}>
              <sphereGeometry args={[0.1]} />
              <meshBasicMaterial color="#ff0055" />
            </mesh>
          </>
        )}

        {/* Ongoing Scaffolding and Crane */}
        {isOngoing && (
          <>
            {/* Scaffolding */}
            <mesh position={[0, 1, 0]}>
              <cylinderGeometry args={[1.6, 1.6, 2, 16]} />
              <meshBasicMaterial color={color} wireframe transparent opacity={hovered || isSelected ? 0.8 : 0.4} />
            </mesh>
            
            {/* Crane */}
            <group ref={craneRef} position={[0.8, 2.5, 0]}>
              {/* Mast */}
              <mesh position={[0, 0.5, 0]}>
                <boxGeometry args={[0.1, 1, 0.1]} />
                <meshStandardMaterial color="#eb9800" />
              </mesh>
              {/* Jib */}
              <mesh position={[-0.5, 1, 0]}>
                <boxGeometry args={[1.5, 0.1, 0.1]} />
                <meshStandardMaterial color="#eb9800" />
              </mesh>
              {/* Cable */}
              <mesh position={[-1, 0.5, 0]}>
                <cylinderGeometry args={[0.01, 0.01, 1]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              {/* Hook/Load */}
              <mesh position={[-1, 0, 0]}>
                <boxGeometry args={[0.2, 0.2, 0.2]} />
                <meshStandardMaterial color={color} />
              </mesh>
            </group>

            {/* Worker Robots */}
            <WorkerRobot position={[1.2, 0, 1.2]} color={color} phase={0} />
            <WorkerRobot position={[-1.2, 0, -0.5]} color={color} phase={1.5} />
          </>
        )}

      </group>

      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
}

// Futuristic Hover Car that flies around the city
function HoverCar({ speed = 0.4, color = "#00f3ff", radiusX = 16, radiusZ = 12, yOffset = 4, reverse = false, phase = 0 }) {
  const carRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (carRef.current) {
      let t = state.clock.elapsedTime * speed + phase;
      if (reverse) t = -t; // Fly backwards along the path

      // Calculate current position on a smooth figure-8 like path
      const x = Math.sin(t) * radiusX;
      const z = Math.sin(t * 2) * radiusZ;
      const y = yOffset + Math.sin(state.clock.elapsedTime * 5 + phase) * 0.5; // Hovering bob effect

      // Calculate target position slightly ahead for rotation (lookAt)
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
      {/* Car Body */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.8, 0.3, 1.8]} />
        <meshStandardMaterial color="#111111" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Cockpit / Windshield */}
      <mesh position={[0, 0.25, 0.2]}>
        <boxGeometry args={[0.6, 0.2, 0.8]} />
        <meshStandardMaterial color="#000000" metalness={1} roughness={0} />
      </mesh>

      {/* Headlights */}
      <mesh position={[-0.3, 0, 0.91]}>
        <planeGeometry args={[0.2, 0.1]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.3, 0, 0.91]}>
        <planeGeometry args={[0.2, 0.1]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <pointLight position={[0, 0, 1.5]} color="#ffffff" intensity={2} distance={15} />

      {/* Tail Lights */}
      <mesh position={[-0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.2, 0.1]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.2, 0.1]} />
        <meshBasicMaterial color={color} />
      </mesh>

      {/* Engine Thruster Glow */}
      <mesh position={[0, 0, -1.1]}>
        <sphereGeometry args={[0.25, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

// Procedurally animated Cyberpunk Robot running on the ground
function RunningRobot({ speed = 1, color = "#ff0055", radius = 10, phase = 0, reverse = false }) {
  const robotRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const runTime = t * speed * 10; // Animation cycle speed

    if (robotRef.current) {
      let pathT = t * speed * 0.1 + phase;
      if (reverse) pathT = -pathT;

      // Run in a circle around the center
      const x = Math.sin(pathT) * radius;
      const z = Math.cos(pathT) * radius;
      // Bounce effect for running
      const y = Math.abs(Math.sin(runTime)) * 0.15;

      const nextT = pathT + (reverse ? -0.05 : 0.05);
      const nextX = Math.sin(nextT) * radius;
      const nextZ = Math.cos(nextT) * radius;

      robotRef.current.position.set(x, y, z);
      robotRef.current.lookAt(nextX, y, nextZ);
    }

    // Swinging limbs
    if (leftLegRef.current && rightLegRef.current && leftArmRef.current && rightArmRef.current) {
      leftLegRef.current.rotation.x = Math.sin(runTime) * 0.8;
      rightLegRef.current.rotation.x = -Math.sin(runTime) * 0.8;

      leftArmRef.current.rotation.x = -Math.sin(runTime) * 0.8;
      rightArmRef.current.rotation.x = Math.sin(runTime) * 0.8;
    }

    // Head bobbing slightly
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(runTime * 0.5) * 0.2;
    }
  });

  return (
    <group ref={robotRef} scale={0.6}>
      {/* Torso */}
      <mesh position={[0, 1.2, 0]}>
        <boxGeometry args={[0.5, 0.7, 0.3]} />
        <meshStandardMaterial color="#1a1a24" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Head */}
      <mesh ref={headRef} position={[0, 1.7, 0]}>
        <boxGeometry args={[0.35, 0.35, 0.35]} />
        <meshStandardMaterial color="#111111" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Neon Visor */}
      <mesh position={[0, 1.75, 0.18]}>
        <planeGeometry args={[0.25, 0.08]} />
        <meshBasicMaterial color={color} />
      </mesh>

      {/* Arms */}
      <group position={[-0.35, 1.4, 0]} ref={leftArmRef}>
        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.6, 0.15]} />
          <meshStandardMaterial color="#333344" />
        </mesh>
      </group>
      <group position={[0.35, 1.4, 0]} ref={rightArmRef}>
        <mesh position={[0, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.6, 0.15]} />
          <meshStandardMaterial color="#333344" />
        </mesh>
      </group>

      {/* Legs */}
      <group position={[-0.15, 0.8, 0]} ref={leftLegRef}>
        <mesh position={[0, -0.4, 0]}>
          <boxGeometry args={[0.18, 0.8, 0.18]} />
          <meshStandardMaterial color="#222233" />
        </mesh>
      </group>
      <group position={[0.15, 0.8, 0]} ref={rightLegRef}>
        <mesh position={[0, -0.4, 0]}>
          <boxGeometry args={[0.18, 0.8, 0.18]} />
          <meshStandardMaterial color="#222233" />
        </mesh>
      </group>
    </group>
  );
}

// Ground-based Cyberpunk Train with trailing cars
function CyberTrain({ speed = 0.5, yOffset = 0.5, radius = 22 }) {
  const trainRef = useRef<THREE.Group>(null);
  const carSpacing = 2.6; // Distance between cars

  useFrame((state) => {
    if (trainRef.current) {
      const t = state.clock.elapsedTime * speed;

      // Update each carriage independently so they follow the curve
      trainRef.current.children.forEach((car, index) => {
        // Offset time based on the distance between cars along the arc
        const angleOffset = (index * carSpacing) / radius;
        const carT = t - angleOffset;

        const x = Math.sin(carT) * radius;
        const z = Math.cos(carT) * radius;

        // Calculate point slightly ahead to orient the car
        const nextT = carT + 0.05;
        const nextX = Math.sin(nextT) * radius;
        const nextZ = Math.cos(nextT) * radius;

        car.position.set(x, yOffset, z);
        car.lookAt(nextX, yOffset, nextZ);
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
        {/* Glowing Headlight */}
        <mesh position={[0, 0.6, 1.26]}>
          <planeGeometry args={[0.8, 0.4]} />
          <meshBasicMaterial color="#00f3ff" />
        </mesh>
        {/* Cockpit Window */}
        <mesh position={[0, 1.0, 1.0]}>
          <boxGeometry args={[1.0, 0.4, 0.5]} />
          <meshStandardMaterial color="#000000" roughness={0} />
        </mesh>
      </group>

      {/* Trailing Cars (Indices 1 to 5) */}
      {[1, 2, 3, 4, 5].map((i) => (
        <group key={i}>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[1.2, 1.0, 2.3]} />
            <meshStandardMaterial color="#111115" metalness={0.8} roughness={0.2} />
          </mesh>
          {/* Side Neon Strip */}
          <mesh position={[0.61, 0.3, 0]}>
            <planeGeometry args={[2.0, 0.1]} />
            <meshBasicMaterial color="#ff0055" />
          </mesh>
          <mesh position={[-0.61, 0.3, 0]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[2.0, 0.1]} />
            <meshBasicMaterial color="#ff0055" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// Glowing track for the train
function TrainTrack({ radius = 22 }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <ringGeometry args={[radius - 0.8, radius + 0.8, 64]} />
      <meshBasicMaterial color="#00f3ff" transparent opacity={0.15} side={THREE.DoubleSide} />
    </mesh>
  );
}

function SceneController({ projects, selectedProjectId, onSelect }: { projects: any[], selectedProjectId: string | null, onSelect: (p: any) => void }) {
  const controlsRef = useRef<CameraControls>(null);

  // Layout projects in a circle around the center
  const projectPositions = useMemo(() => {
    const positions: Record<string, [number, number, number]> = {};
    const radius = 7;
    projects.forEach((proj, i) => {
      const angle = (i / projects.length) * Math.PI * 2;
      positions[proj.id] = [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
    });
    return positions;
  }, [projects]);

  const colors = ['#00f3ff', '#ff0055', '#00ff9d', '#ffb300', '#b829ff'];

  // Handle camera transitions when selection changes
  useEffect(() => {
    if (controlsRef.current) {
      if (selectedProjectId) {
        const [x, y, z] = projectPositions[selectedProjectId];
        // Fly to the building, looking at it slightly offset
        controlsRef.current.setLookAt(x - 6, 5, z + 8, x, 3, z, true);
      } else {
        // Return to overview
        controlsRef.current.setLookAt(0, 12, 22, 0, 0, 0, true);
      }
    }
  }, [selectedProjectId, projectPositions]);

  return (
    <>
      <CameraControls ref={controlsRef} maxDistance={40} minDistance={2} maxPolarAngle={Math.PI / 2 + 0.1} />

      <CityGrid />
      <GroundGrid />

      {/* Ground Train */}
      <TrainTrack radius={22} />
      <CyberTrain speed={0.4} radius={22} />

      {/* City Traffic */}
      <HoverCar speed={0.4} color="#00f3ff" radiusX={16} radiusZ={12} yOffset={4} phase={0} />
      <HoverCar speed={0.5} color="#ff0055" radiusX={12} radiusZ={16} yOffset={6} phase={Math.PI / 2} reverse={true} />
      <HoverCar speed={0.3} color="#00ff9d" radiusX={20} radiusZ={10} yOffset={3} phase={Math.PI} />
      <HoverCar speed={0.6} color="#ffb300" radiusX={14} radiusZ={14} yOffset={8} phase={Math.PI * 1.5} reverse={true} />
      <HoverCar speed={0.45} color="#b829ff" radiusX={18} radiusZ={18} yOffset={5} phase={Math.PI * 0.75} />

      {/* Running Robots on the ground */}
      <RunningRobot speed={1.2} color="#00f3ff" radius={11} phase={0} />
      <RunningRobot speed={0.9} color="#ff0055" radius={9} phase={Math.PI} reverse={true} />
      <RunningRobot speed={1.5} color="#00ff9d" radius={13} phase={Math.PI / 2} />

      {projects.map((proj, i) => {
        const isSelected = selectedProjectId === proj.id;
        const color = colors[i % colors.length];
        const position = projectPositions[proj.id];

        if (proj.type === 'research') {
          return <ResearchLab key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelect} isOngoing={proj.status === 'ongoing'} />;
        } else if (proj.status === 'ongoing') {
          return <ConstructionBuilding key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelect} />;
        } else {
          return <ProjectBuilding key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelect} />;
        }
      })}
    </>
  );
}

export default function HeroScene({ projects = [] }: { projects?: any[] }) {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const handleSelect = (project: any | null) => {
    setSelectedProjectId(project?.id || null);
  };

  return (
    <div className="w-full h-[80vh] min-h-[600px] relative rounded-xl overflow-hidden glass-panel shadow-[0_0_50px_rgba(0,243,255,0.05)] border border-white/5">
      {/* Vignette Overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#020205] pointer-events-none z-10" />

      {/* HUD Info */}
      <div className="absolute top-4 left-4 z-20 font-mono text-xs text-neon-emerald opacity-70 transition-opacity pointer-events-none">
        <p className="animate-pulse flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-neon-emerald inline-block shadow-[0_0_8px_#00ff9d]"></span>
          CYBER_CITY_OS v3.0
        </p>
        <p className="mt-1">PROJECT_SECTORS: <span className="text-neon-cyan font-bold">{projects.length} ONLINE</span></p>
        <p className="mt-4 text-gray-400">» CLICK BUILDINGS TO ACCESS PROJECT DATA</p>
        <p className="text-gray-400">» DRAG TO PAN/ROTATE CAMERA</p>
      </div>

      {/* Return Button Overlay */}
      <div className={`absolute bottom-8 left-1/2 -translate-x-1/2 z-[200] transition-all duration-500 ${selectedProjectId ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'}`}>
        <button
          onClick={() => handleSelect(null)}
          className="flex items-center gap-2 bg-black/80 border border-neon-cyan text-neon-cyan px-6 py-3 rounded font-mono hover:bg-neon-cyan/20 hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,243,255,0.2)]"
        >
          <ChevronLeft size={16} /> RETURN TO SKYLINE
        </button>
      </div>

      {/* 3D Scene */}
      <Canvas camera={{ position: [0, 12, 22], fov: 45 }}>
        <color attach="background" args={['#020205']} />
        <fog attach="fog" args={['#020205', 10, 50]} />

        <ambientLight intensity={0.2} color="#00f3ff" />
        <directionalLight position={[20, 30, 10]} intensity={1.5} color="#ff0055" />
        <pointLight position={[0, 10, 0]} intensity={2} color="#00ff9d" distance={30} />

        <Stars radius={100} depth={50} count={5000} factor={4} saturation={1} fade speed={0.5} />

        <SceneController
          projects={projects}
          selectedProjectId={selectedProjectId}
          onSelect={handleSelect}
        />

        <EffectComposer>
          <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} height={300} intensity={1.5} />
          <Noise opacity={0.03} />
          <Vignette eskil={false} offset={0.1} darkness={1.2} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}