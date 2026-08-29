'use client';

import { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Box, Html, Stars, Text, CameraControls, Line, Edges } from '@react-three/drei';
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { GitBranch, ExternalLink, X, ChevronLeft } from 'lucide-react';

const COLORS = ['#00f3ff', '#ff0055', '#00ff9d', '#ffb300', '#b829ff'];

// ==========================================
// HERO SCENE ELEMENTS
// ==========================================

function CityGrid() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (meshRef.current) {
      let i = 0;
      let attempts = 0;
      const targetBuildings = 45; // Added 10 more buildings as requested

      while (i < targetBuildings && attempts < 1000) {
        attempts++;
        const angle = Math.random() * Math.PI * 2;
        
        // ~15% chance to place inside, ~85% chance to place outside
        const isInside = Math.random() > 0.85;
        const radius = isInside 
          ? 10 + Math.random() * 9   // Inside the track (radius 10 to 19)
          : 50 + Math.random() * 15; // Far outside (radius 50 to 65) to avoid power plants

        const x = Math.sin(angle) * radius;
        const z = Math.cos(angle) * radius;

        const height = Math.random() * 10 + 3;
        dummy.position.set(x, height / 2, z);
        dummy.scale.set(1.5 + Math.random(), height, 1.5 + Math.random());
        dummy.updateMatrix();
        
        meshRef.current.setMatrixAt(i++, dummy.matrix);
      }
      meshRef.current.instanceMatrix.needsUpdate = true;
      meshRef.current.count = i;
    }
  }, [dummy]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, 50]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#050510" roughness={0.2} metalness={0.9} />
    </instancedMesh>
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

function CyberTrain({ angle, activeColor, radius = 22 }: { angle: number, activeColor: string, radius?: number }) {
  const trainRef = useRef<THREE.Group>(null);
  const carSpacing = 2.6;

  useFrame(() => {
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
        <meshStandardMaterial color="#08080f" metalness={0.9} roughness={0.15} />
      </mesh>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.05, h + 0.05, d + 0.05]} />
        <meshBasicMaterial color={themeColor} wireframe transparent opacity={isCurrent ? 0.7 : 0.12} />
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
      
      {isCurrent && <pointLight position={[0, h / 2, 0]} intensity={4} color={themeColor} distance={20} />}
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

function ProjectHUD({ project, color, onSelect, isSelected }: any) {
  return (
    <>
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

function ProjectBuilding({ project, position, color, onSelect, isSelected }: any) {
  const [hovered, setHovered] = useState(false);
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (glowRef.current) glowRef.current.rotation.y += 0.01;
    if (meshRef.current) meshRef.current.position.y = 2 + Math.sin(state.clock.elapsedTime * 1.5 + position[0]) * 0.2;
  });

  return (
    <group position={position}>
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
      <mesh ref={glowRef} position={[0, 2, 0]}>
        <cylinderGeometry args={[1.3, 1.3, 5, 8]} />
        <meshBasicMaterial color={color} transparent opacity={hovered ? 0.4 : 0.1} wireframe />
      </mesh>
      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
}

function WorkerRobot({ position, color, phase, walking = false, patrolRadius = 4, pivotPoint = [0,0,0] }: any) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      if (walking) {
        const speed = 0.5;
        const angle = state.clock.elapsedTime * speed + phase;
        const px = pivotPoint[0] + Math.sin(angle) * patrolRadius;
        const pz = pivotPoint[2] + Math.cos(angle) * patrolRadius;
        const py = pivotPoint[1] + Math.abs(Math.sin(state.clock.elapsedTime * 5 + phase)) * 0.1;
        ref.current.position.set(px, py, pz);
        const nextAngle = angle + 0.1;
        const nx = pivotPoint[0] + Math.sin(nextAngle) * patrolRadius;
        const nz = pivotPoint[2] + Math.cos(nextAngle) * patrolRadius;
        ref.current.lookAt(nx, py, nz);
      } else {
        ref.current.rotation.y = state.clock.elapsedTime * 2 + phase;
        ref.current.position.y = position[1] + Math.abs(Math.sin(state.clock.elapsedTime * 5 + phase)) * 0.1;
      }
    }
  });
  return (
    <group position={walking ? [0,0,0] : position} ref={ref}>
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
        <Edges color={hovered || isSelected ? '#ffffff' : color} transparent opacity={0.6} />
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
        <Edges color={hovered || isSelected ? '#ffffff' : color} opacity={0.5} transparent />
      </mesh>
      <mesh ref={coreRef} position={[0, 4, 0]}>
        <cylinderGeometry args={[1, 1, 2, 6]} />
        <meshBasicMaterial color={color} />
        <pointLight intensity={3} color={color} distance={20} />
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
        <WorkerRobot key={i} position={[0, 0, 0]} color={color} phase={(Math.PI * 2 / robotsCount) * i} walking={true} patrolRadius={4.5} pivotPoint={[0, 0, 0]} />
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

function PowerGridLine({ start, end, color }: { start: [number, number, number], end: [number, number, number], color: string }) {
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
  return <Line ref={lineRef} points={points} color={color} lineWidth={2} opacity={0.3} transparent dashed dashSize={0.5} gapSize={0.5} />;
}

function ConstructionBuilding({ project, position, color, onSelect, isSelected }: any) {
  const [hovered, setHovered] = useState(false);
  const groupRef = useRef<THREE.Group>(null);
  const craneRef = useRef<THREE.Group>(null);
  
  useFrame((state) => {
    if (groupRef.current) groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 1.5 + position[0]) * 0.1;
    if (craneRef.current) craneRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 1.5;
  });

  return (
    <group position={position}>
      <group 
        ref={groupRef}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        onClick={(e) => { e.stopPropagation(); onSelect(project); }}
      >
        <mesh position={[0, 1, 0]}>
          <boxGeometry args={[1.5, 2, 1.5]} />
          <meshStandardMaterial color="#222" metalness={0.8} roughness={0.2} wireframe={isSelected} />
        </mesh>
        <mesh position={[0, 3, 0]}>
          <boxGeometry args={[1.6, 2, 1.6]} />
          <meshBasicMaterial color={color} wireframe transparent opacity={hovered || isSelected ? 0.8 : 0.4} />
        </mesh>
        <group ref={craneRef} position={[0.6, 4, 0]}>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[0.1, 1, 0.1]} />
            <meshStandardMaterial color="#eb9800" />
          </mesh>
          <mesh position={[-0.5, 1, 0]}>
            <boxGeometry args={[1.5, 0.1, 0.1]} />
            <meshStandardMaterial color="#eb9800" />
          </mesh>
          <mesh position={[-1, 0.5, 0]}>
            <cylinderGeometry args={[0.01, 0.01, 1]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <mesh position={[-1, 0, 0]}>
            <boxGeometry args={[0.2, 0.2, 0.2]} />
            <meshStandardMaterial color={color} />
          </mesh>
        </group>
        <WorkerRobot position={[0.9, 0, 0.9]} color={color} phase={0} />
        <WorkerRobot position={[-0.9, 2, 0]} color={color} phase={1.5} />
        <WorkerRobot position={[0, 4.1, 0.5]} color={color} phase={3} />
      </group>
      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
}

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
        <mesh position={[0, 0.5, 0]}>
          <cylinderGeometry args={[1.5, 1.5, 1, 16]} />
          <meshStandardMaterial color={isOngoing ? "#222" : "#111"} metalness={isOngoing ? 0.8 : 0.9} roughness={isOngoing ? 0.2 : 0.1} wireframe={isSelected} />
        </mesh>
        
        {isOngoing ? (
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[1.4, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
          </mesh>
        ) : (
          <mesh position={[0, 1, 0]}>
            <sphereGeometry args={[1.4, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshPhysicalMaterial color="#fff" transparent opacity={0.3} roughness={0} metalness={0.1} transmission={0.9} ior={1.5} emissive={color} emissiveIntensity={hovered || isSelected ? 1 : 0.2} />
          </mesh>
        )}

        <mesh position={[0, 1, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 1.5]} />
          <meshBasicMaterial color={color} />
        </mesh>

        <mesh ref={ringRef} position={[0, 1.5, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.8, 0.05, 16, 32]} />
          <meshBasicMaterial color={color} transparent={isOngoing} opacity={isOngoing ? 0.5 : 1} />
        </mesh>

        {!isOngoing && (
          <>
            <mesh position={[1, 1, 1]} rotation={[0.2, 0.2, 0]}><cylinderGeometry args={[0.02, 0.02, 1.5]} /><meshStandardMaterial color="#aaa" /></mesh>
            <mesh position={[1, 1.75, 1]} rotation={[0.2, 0.2, 0]}><sphereGeometry args={[0.1]} /><meshBasicMaterial color="#ff0055" /></mesh>
          </>
        )}

        {isOngoing && (
          <>
            <mesh position={[0, 1, 0]}>
              <cylinderGeometry args={[1.6, 1.6, 2, 16]} />
              <meshBasicMaterial color={color} wireframe transparent opacity={hovered || isSelected ? 0.8 : 0.4} />
            </mesh>
            <group ref={craneRef} position={[0.8, 2.5, 0]}>
              <mesh position={[0, 0.5, 0]}><boxGeometry args={[0.1, 1, 0.1]} /><meshStandardMaterial color="#eb9800" /></mesh>
              <mesh position={[-0.5, 1, 0]}><boxGeometry args={[1.5, 0.1, 0.1]} /><meshStandardMaterial color="#eb9800" /></mesh>
              <mesh position={[-1, 0.5, 0]}><cylinderGeometry args={[0.01, 0.01, 1]} /><meshBasicMaterial color="#ffffff" /></mesh>
              <mesh position={[-1, 0, 0]}><boxGeometry args={[0.2, 0.2, 0.2]} /><meshStandardMaterial color={color} /></mesh>
            </group>
            <WorkerRobot position={[1.2, 0, 1.2]} color={color} phase={0} />
            <WorkerRobot position={[-1.2, 0, -0.5]} color={color} phase={1.5} />
          </>
        )}
      </group>
      <ProjectHUD project={project} color={color} onSelect={onSelect} isSelected={isSelected} />
    </group>
  );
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
      <pointLight position={[0, 0, 1.5]} color="#ffffff" intensity={2} distance={15} />
      <mesh position={[-0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0.3, 0, -0.91]} rotation={[0, Math.PI, 0]}><planeGeometry args={[0.2, 0.1]} /><meshBasicMaterial color={color} /></mesh>
      <mesh position={[0, 0, -1.1]}><sphereGeometry args={[0.25, 16, 16]} /><meshBasicMaterial color={color} transparent opacity={0.8} /></mesh>
    </group>
  );
}

function TeslaTower({ color = "#00f3ff" }: { color?: string }) {
  const orbRef = useRef<THREE.Mesh>(null);
  const ringRef1 = useRef<THREE.Mesh>(null);
  const ringRef2 = useRef<THREE.Mesh>(null);
  const ringRef3 = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (orbRef.current) {
      orbRef.current.position.y = 12 + Math.sin(t * 2) * 0.5;
    }
    if (ringRef1.current) {
      ringRef1.current.rotation.x = t;
      ringRef1.current.rotation.y = t * 0.5;
      ringRef1.current.position.y = 12 + Math.sin(t * 2) * 0.5;
    }
    if (ringRef2.current) {
      ringRef2.current.rotation.x = -t * 1.2;
      ringRef2.current.rotation.z = t * 0.8;
      ringRef2.current.position.y = 12 + Math.sin(t * 2) * 0.5;
    }
    if (ringRef3.current) {
      ringRef3.current.rotation.y = t * 1.5;
      ringRef3.current.rotation.z = -t;
      ringRef3.current.position.y = 12 + Math.sin(t * 2) * 0.5;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[4, 5, 2, 8]} />
        <meshStandardMaterial color="#0a0a0f" metalness={0.9} roughness={0.2} />
        <Edges color={color} opacity={0.5} transparent />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[3, 4, 1, 8]} />
        <meshStandardMaterial color="#0a0a0f" metalness={0.9} roughness={0.2} />
        <Edges color={color} opacity={0.5} transparent />
      </mesh>
      <mesh position={[0, 6.5, 0]}>
        <cylinderGeometry args={[1, 2, 8, 8]} />
        <meshStandardMaterial color="#111" metalness={0.9} roughness={0.2} />
        <Edges color={color} opacity={0.3} transparent />
      </mesh>
      <mesh position={[0, 6.5, 0]}>
        <cylinderGeometry args={[1.1, 2.1, 7.5, 16]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.3} />
      </mesh>
      <mesh position={[0, 6.5, 0]}>
        <cylinderGeometry args={[0.5, 0.5, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <mesh position={[0, 10.5, 0]}>
        <cylinderGeometry args={[2, 1, 1, 8]} />
        <meshStandardMaterial color="#0a0a0f" />
        <Edges color={color} opacity={0.8} transparent />
      </mesh>
      <mesh ref={orbRef} position={[0, 12, 0]}>
        <sphereGeometry args={[1.5, 32, 32]} />
        <meshBasicMaterial color={color} />
        <pointLight intensity={5} color={color} distance={40} decay={2} />
      </mesh>
      <mesh ref={ringRef1} position={[0, 12, 0]}>
        <torusGeometry args={[2.5, 0.05, 16, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} />
      </mesh>
      <mesh ref={ringRef2} position={[0, 12, 0]}>
        <torusGeometry args={[3, 0.05, 16, 64]} />
        <meshBasicMaterial color="#ff0055" transparent opacity={0.6} />
      </mesh>
      <mesh ref={ringRef3} position={[0, 12, 0]}>
        <torusGeometry args={[3.5, 0.02, 16, 64]} />
        <meshBasicMaterial color="#00ff9d" transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

// ==========================================
// UNIFIED SCENE CONTROLLER
// ==========================================

function SceneController({ projects, experiences, skills, education, selectedProjectId, onSelectProject, selectedSkillId, onSelectSkill, selectedStationCategory, onSelectStation, onActiveExpChange }: any) {
  const controlsRef = useRef<CameraControls>(null);
  
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [trainAngle, setTrainAngle] = useState(0);
  
  const stateRef = useRef({ targetIndex: 0, isMoving: true, waitTimer: 0, currentAngle: 0, totalRotations: 0 });

  const activeColorIndex = Math.max(0, currentIndex === -1 ? stateRef.current.targetIndex : currentIndex) % COLORS.length;
  const activeColor = COLORS[activeColorIndex];

  // Map Projects to center circle (radius = 7)
  const projectPositions = useMemo(() => {
    const positions: Record<string, [number, number, number]> = {};
    const radius = 7;
    projects.forEach((proj: any, i: number) => {
      const angle = (i / projects.length) * Math.PI * 2;
      positions[proj.id] = [Math.sin(angle) * radius, 0, Math.cos(angle) * radius];
    });
    return positions;
  }, [projects]);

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
          const subRadius = radius - 10 + Math.random() * 3; 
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

  // Handle free camera focusing on projects or skills when clicked
  useEffect(() => {
    if (controlsRef.current) {
      if (selectedProjectId) {
        const [x, y, z] = projectPositions[selectedProjectId];
        controlsRef.current.setLookAt(x - 6, 5, z + 8, x, 3, z, true);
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
          controlsRef.current.setLookAt(x - 5, 6, z + 6, x, 1, z, true);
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
          controlsRef.current.setLookAt(x - 10, 12, z + 15, x, 4, z, true);
        }
      } else {
        controlsRef.current.setLookAt(0, 20, 45, 0, 0, 0, true);
      }
    }
  }, [selectedProjectId, selectedSkillId, selectedStationCategory, projectPositions, powerGrid]);

  // Sync state to UI
  useEffect(() => {
    if (currentIndex >= 0 && currentIndex < experiences.length) {
      onActiveExpChange(experiences[currentIndex], COLORS[currentIndex % COLORS.length]);
    } else {
      onActiveExpChange(null, activeColor);
    }
  }, [currentIndex, experiences, activeColor, onActiveExpChange]);

  useFrame((_, delta) => {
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
        setTrainAngle(actualTargetAngle);
        setCurrentIndex(stateRef.current.targetIndex);
        stateRef.current.isMoving = false;
        stateRef.current.waitTimer = 8;
      } else {
        stateRef.current.currentAngle = newAngle;
        setTrainAngle(newAngle);
      }
    }
  });

  return (
    <>
      <CameraControls ref={controlsRef} maxDistance={60} minDistance={2} maxPolarAngle={Math.PI / 2 + 0.1} makeDefault />
      <ambientLight intensity={0.2} color="#00f3ff" />
      <directionalLight position={[20, 30, 10]} intensity={1.5} color="#ff0055" />
      
      <CityGrid />
      <GroundGrid />
      <TeslaTower color={activeColor} />

      {/* Train and Track */}
      <TrainTrack radius={22} />
      <CyberTrain angle={trainAngle} activeColor={activeColor} radius={22} />

      {/* Center Projects */}
      {projects.map((proj: any, i: number) => {
        const isSelected = selectedProjectId === proj.id;
        const color = COLORS[i % COLORS.length];
        const position = projectPositions[proj.id];
        
        if (proj.type === 'research') {
          return <ResearchLab key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelectProject} isOngoing={proj.status === 'ongoing'} />;
        } else if (proj.status === 'ongoing') {
          return <ConstructionBuilding key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelectProject} />;
        } else {
          return <ProjectBuilding key={proj.id} project={proj} position={position} color={color} isSelected={isSelected} onSelect={onSelectProject} />;
        }
      })}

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
        const angle = (index / (education.length || 1)) * Math.PI * 2 + Math.PI / 4;
        const x = Math.sin(angle) * 35;
        const z = Math.cos(angle) * 35;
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
      <HoverCar speed={0.3} color="#00ff9d" radiusX={40} radiusZ={30} yOffset={8} phase={Math.PI} />
      <HoverCar speed={0.45} color="#ffb300" radiusX={35} radiusZ={45} yOffset={10} phase={Math.PI * 1.5} reverse={true} />
      <HoverCar speed={0.35} color="#b829ff" radiusX={50} radiusZ={50} yOffset={12} phase={Math.PI / 4} />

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
          <PowerGridLine start={[station.position[0], 0.1, station.position[2]]} end={[0, 12, 0]} color={station.color} />
          
          {station.subStations.map((sub: any) => (
            <group key={`sub-${sub.skill.id}`}>
              <SubStation 
                position={sub.position} 
                color={station.color} 
                skill={sub.skill} 
                isSelected={selectedSkillId === sub.skill.id}
                onSelect={onSelectSkill}
              />
              <PowerGridLine start={[sub.position[0], 0.1, sub.position[2]]} end={[station.position[0], 0.1, station.position[2]]} color={station.color} />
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
      <pointLight color="#a3ccff" intensity={1} distance={300} decay={1.5} />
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
        <Edges color="#00f3ff" opacity={0.6} transparent />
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
      
      {/* Downward light effect */}
      <pointLight position={[0, -1, 0]} color="#00f3ff" intensity={2} distance={30} decay={2} />
    </group>
  );
}

// ==========================================
// MAIN COMPONENT
// ==========================================

export default function UnifiedCity({ projects = [], experiences = [], skills = [], education = [] }: { projects?: any[], experiences?: any[], skills?: any[], education?: any[] }) {
  const [activeExp, setActiveExp] = useState<any | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [selectedStationCategory, setSelectedStationCategory] = useState<string | null>(null);

  const handleActiveChange = useCallback((exp: any | null, color: string) => {
    setActiveExp(exp);
    setActiveColor(color);
  }, []);

  const handleSelectProject = (project: any | null) => {
    setSelectedProjectId(project?.id || null);
    if (project) { setSelectedSkillId(null); setSelectedStationCategory(null); }
  };

  const handleSelectSkill = (skill: any | null) => {
    setSelectedSkillId(skill?.id || null);
    if (skill) { setSelectedProjectId(null); setSelectedStationCategory(null); }
  };

  const handleSelectStation = (category: string | null) => {
    setSelectedStationCategory(category);
    if (category) { setSelectedProjectId(null); setSelectedSkillId(null); }
  };

  return (
    <div className="w-full h-[80vh] min-h-[600px] relative rounded-xl overflow-hidden glass-panel shadow-[0_0_50px_rgba(0,243,255,0.05)] border border-white/5 bg-[#020205]">
      
      {/* 2D HUD Overlay for Experience (Left) */}
      <div className="absolute top-0 left-0 h-full z-10 pointer-events-none flex flex-col justify-between p-6" style={{ width: 340 }}>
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
      <div className="absolute top-4 right-4 z-20 font-mono text-xs text-neon-emerald opacity-70 pointer-events-none text-right">
        <p className="animate-pulse flex items-center justify-end gap-2">
          CYBER_METROPOLIS v4.0
          <span className="w-2 h-2 rounded-full bg-neon-emerald inline-block shadow-[0_0_8px_#00ff9d]"></span>
        </p>
        <p className="mt-1">PROJECT_SECTORS: <span className="text-neon-cyan font-bold">{projects.length} ONLINE</span></p>
        <p className="mt-4 text-gray-400">» CLICK CENTER BUILDINGS FOR PROJECT DATA</p>
        <p className="text-gray-400">» DRAG TO PAN CAMERA</p>
      </div>

      {/* Return Button Overlay */}
      <div className={`absolute bottom-8 left-1/2 -translate-x-1/2 z-[200] transition-all duration-500 ${selectedProjectId || selectedSkillId || selectedStationCategory ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'}`}>
        <button
          onClick={() => { handleSelectProject(null); handleSelectSkill(null); handleSelectStation(null); }}
          className="flex items-center gap-2 bg-black/80 border border-neon-cyan text-neon-cyan px-6 py-3 rounded font-mono hover:bg-neon-cyan/20 hover:scale-105 transition-all shadow-[0_0_20px_rgba(0,243,255,0.2)]"
        >
          <ChevronLeft size={16} /> RETURN TO OVERVIEW
        </button>
      </div>

      <Canvas camera={{ position: [0, 20, 45], fov: 50 }}>
        <color attach="background" args={['#020205']} />
        <fog attach="fog" args={['#020205', 30, 200]} />
        <Stars radius={100} depth={50} count={5000} factor={4} saturation={1} fade speed={0.5} />
        
        {/* Sky Elements */}
        <Moon />
        <Saturn />
        <Spaceship />
        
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
        />

        <EffectComposer>
          <Bloom luminanceThreshold={0.2} luminanceSmoothing={0.9} mipmapBlur intensity={1.5} />
          <Noise opacity={0.035} />
          <Vignette eskil={false} offset={0.1} darkness={1.2} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
