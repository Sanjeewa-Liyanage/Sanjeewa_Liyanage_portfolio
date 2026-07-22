'use client';

import { useRef, useState, useEffect, useMemo, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, Text, Stars } from '@react-three/drei';
import { EffectComposer, Bloom, Noise, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';

const COLORS = ['#00f3ff', '#ff0099', '#00ff66', '#ffaa00', '#9d00ff'];
const BUILDING_SPACING = 50;

// Neon grid on the ground (like CyberCity hero)
function GroundGrid() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[100, 2000, 80, 200]} />
        <meshBasicMaterial color="#00f3ff" wireframe transparent opacity={0.05} />
      </mesh>
      {/* Solid dark ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
        <planeGeometry args={[100, 2000]} />
        <meshStandardMaterial color="#020208" metalness={0.9} roughness={0.2} />
      </mesh>
    </>
  );
}

// Dense background cityscape (like CityGrid in hero)
function CityGrid() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!meshRef.current) return;
    let i = 0;
    for (let z = 60; z >= -600; z -= 8) {
      for (let x = -60; x <= 60; x += 8) {
        // Keep a wide corridor clear for the road + company buildings
        if (Math.abs(x) < 14) continue;
        if (Math.random() > 0.65) continue;

        const height = Math.random() * 18 + 3;
        dummy.position.set(x + (Math.random() * 3 - 1.5), height / 2, z + (Math.random() * 3 - 1.5));
        dummy.scale.set(2 + Math.random() * 4, height, 2 + Math.random() * 4);
        dummy.updateMatrix();
        meshRef.current.setMatrixAt(i++, dummy.matrix);
      }
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
    meshRef.current.count = i;
  }, [dummy]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, 2000]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#050510" roughness={0.2} metalness={0.9} />
    </instancedMesh>
  );
}

// Glowing road stripes (dashed center line)
function Road({ activeColor }: { activeColor: string }) {
  const roadLength = 2000;
  return (
    <group>
      {/* Road surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -roadLength / 2]}>
        <planeGeometry args={[8, roadLength]} />
        <meshStandardMaterial color="#06060e" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Side neon lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4, 0.02, -roadLength / 2]}>
        <planeGeometry args={[0.12, roadLength]} />
        <meshBasicMaterial color={activeColor} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, 0.02, -roadLength / 2]}>
        <planeGeometry args={[0.12, roadLength]} />
        <meshBasicMaterial color={activeColor} />
      </mesh>
      {/* Center glow strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -roadLength / 2]}>
        <planeGeometry args={[0.25, roadLength]} />
        <meshBasicMaterial color={activeColor} transparent opacity={0.4} />
      </mesh>
    </group>
  );
}

// Detailed company building with neon windows
function CompanyBuilding({ position, themeColor, isCurrent, name }: {
  position: [number, number, number];
  themeColor: string;
  isCurrent: boolean;
  name: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const h = 7 + Math.abs(position[0]) * 0.2;
  const w = 4;
  const d = 4;

  useFrame((state) => {
    if (groupRef.current && isCurrent) {
      // Pulse scale
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3) * 0.015;
      groupRef.current.scale.setScalar(pulse);
    } else if (groupRef.current) {
      groupRef.current.scale.setScalar(1);
    }
  });

  return (
    <group position={position} ref={groupRef}>
      {/* Main building body */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#08080f" metalness={0.9} roughness={0.15} />
      </mesh>

      {/* Neon wireframe overlay */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.05, h + 0.05, d + 0.05]} />
        <meshBasicMaterial color={themeColor} wireframe transparent opacity={isCurrent ? 0.7 : 0.12} />
      </mesh>

      {/* Roof accent */}
      <mesh position={[0, h + 0.15, 0]}>
        <boxGeometry args={[w + 0.3, 0.3, d + 0.3]} />
        <meshBasicMaterial color={themeColor} transparent opacity={isCurrent ? 1 : 0.2} />
      </mesh>

      {/* Window rows */}
      {[0.25, 0.45, 0.65, 0.82].map((frac, wi) => (
        <mesh key={wi} position={[0, h * frac, d / 2 + 0.01]}>
          <planeGeometry args={[w - 0.6, 0.35]} />
          <meshBasicMaterial color={themeColor} transparent opacity={isCurrent ? 0.6 : 0.08} />
        </mesh>
      ))}

      {/* Floating name label always visible */}
      <Text
        position={[0, h + 1.2, 0]}
        fontSize={0.55}
        color={isCurrent ? '#ffffff' : '#666666'}
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.04}
        outlineColor={isCurrent ? themeColor : '#222'}
      >
        {name}
      </Text>

      {/* Point light when current */}
      {isCurrent && (
        <pointLight position={[0, h / 2, 0]} intensity={4} color={themeColor} distance={20} />
      )}
    </group>
  );
}

// Education landmark building — distinct spire design
function EducationBuilding({ position, color, name, type }: {
  position: [number, number, number];
  color: string;
  name: string;
  type: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const h = 10;
  const w = 5;
  const d = 5;

  useFrame((state) => {
    if (!groupRef.current) return;
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.5) * 0.008;
    groupRef.current.scale.set(pulse, 1, pulse);
  });

  return (
    <group position={position} ref={groupRef}>
      {/* Base building */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#06060c" metalness={0.9} roughness={0.15} />
      </mesh>
      {/* Neon wireframe */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[w + 0.08, h + 0.08, d + 0.08]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.25} />
      </mesh>
      {/* Mid-building band */}
      <mesh position={[0, h * 0.6, 0]}>
        <boxGeometry args={[w + 0.4, 0.35, d + 0.4]} />
        <meshBasicMaterial color={color} transparent opacity={0.7} />
      </mesh>
      {/* Spire */}
      <mesh position={[0, h + 2.5, 0]}>
        <coneGeometry args={[1.2, 5, 4]} />
        <meshBasicMaterial color={color} wireframe transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, h + 2.5, 0]}>
        <coneGeometry args={[1.1, 5, 4]} />
        <meshStandardMaterial color="#060610" metalness={0.9} roughness={0.1} />
      </mesh>
      {/* Spire tip beacon */}
      <mesh position={[0, h + 5.2, 0]}>
        <sphereGeometry args={[0.18, 12, 12]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <pointLight position={[0, h + 5.2, 0]} color={color} intensity={3} distance={18} />
      {/* Windows */}
      {[0.2, 0.38, 0.56, 0.74, 0.88].map((frac, wi) => (
        <mesh key={wi} position={[0, h * frac, d / 2 + 0.02]}>
          <planeGeometry args={[w - 0.8, 0.28]} />
          <meshBasicMaterial color={color} transparent opacity={0.18} />
        </mesh>
      ))}
      {/* Institution type tag */}
      <Text
        position={[0, h + 6.8, 0]}
        fontSize={0.38}
        color={color}
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.03}
        outlineColor="#000"
      >
        [{type}]
      </Text>
      {/* Name label */}
      <Text
        position={[0, h + 7.5, 0]}
        fontSize={0.52}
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

// Detailed motorbike
function RiderBike({ riderPos, color }: { riderPos: THREE.Vector3; color: string }) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!groupRef.current) return;
    groupRef.current.position.set(riderPos.x, riderPos.y + Math.sin(state.clock.elapsedTime * 6) * 0.04, riderPos.z);
  });

  return (
    <group ref={groupRef}>
      {/* Bike chassis */}
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.5, 0.25, 1.8]} />
        <meshStandardMaterial color="#0d0d14" metalness={0.95} roughness={0.05} />
      </mesh>
      {/* Neon trim */}
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.52, 0.27, 1.82]} />
        <meshBasicMaterial color={color} wireframe />
      </mesh>
      {/* Fairing / windscreen */}
      <mesh position={[0, 0.7, 0.7]} rotation={[0.4, 0, 0]}>
        <boxGeometry args={[0.45, 0.5, 0.2]} />
        <meshStandardMaterial color="#111122" metalness={0.9} roughness={0.1} transparent opacity={0.7} />
      </mesh>
      {/* Front wheel */}
      <mesh position={[0, 0.28, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.18, 28]} />
        <meshStandardMaterial color="#050505" metalness={0.8} />
      </mesh>
      <mesh position={[0, 0.28, 0.8]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.1, 0.2, 28]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* Rear wheel */}
      <mesh position={[0, 0.28, -0.75]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.22, 28]} />
        <meshStandardMaterial color="#050505" metalness={0.8} />
      </mesh>
      <mesh position={[0, 0.28, -0.75]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.12, 0.12, 0.24, 28]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {/* Rider body */}
      <mesh position={[0, 1.0, -0.1]} rotation={[-0.35, 0, 0]}>
        <capsuleGeometry args={[0.18, 0.5, 4, 8]} />
        <meshStandardMaterial color="#111" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* Helmet */}
      <mesh position={[0, 1.55, 0.25]} rotation={[-0.35, 0, 0]}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshStandardMaterial color="#0d0d14" metalness={0.9} roughness={0.1} />
      </mesh>
      {/* Helmet visor glow */}
      <mesh position={[0, 1.55, 0.4]} rotation={[-0.35, 0, 0]}>
        <sphereGeometry args={[0.16, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} />
      </mesh>

      {/* Headlight */}
      <pointLight position={[0, 0.7, 1]} color={color} intensity={5} distance={12} />

      {/* Floating name */}
      <Text
        position={[0, 2.5, 0]}
        fontSize={0.42}
        color="#ffffff"
        anchorX="center"
        anchorY="bottom"
        outlineWidth={0.03}
        outlineColor={color}
        rotation={[0, Math.PI, 0]}
      >
        SANJEEWA
      </Text>
    </group>
  );
}

// Camera that follows rider
function FollowCamera({ riderPos, isStopped, companyPos }: { riderPos: THREE.Vector3; isStopped: boolean; companyPos: [number, number, number] | null }) {
  const camPos = useRef(new THREE.Vector3(0, 7, 10));
  const camTarget = useRef(new THREE.Vector3(0, 1, -5));

  useFrame((state, delta) => {
    let desiredPos: THREE.Vector3;
    let desiredTarget: THREE.Vector3;

    if (isStopped && companyPos) {
      // When stopped, swing camera to a side-angle showing the building
      const sideSign = companyPos[0] > 0 ? -1 : 1;
      desiredPos = new THREE.Vector3(sideSign * 10, 6, riderPos.z + 8);
      desiredTarget = new THREE.Vector3(companyPos[0] * 0.4, 3, riderPos.z - 4);
    } else {
      // While riding: behind + above, looking ahead
      desiredPos = new THREE.Vector3(0, 5, riderPos.z + 12);
      desiredTarget = new THREE.Vector3(0, 1.5, riderPos.z - 8);
    }

    camPos.current.lerp(desiredPos, delta * 3);
    camTarget.current.lerp(desiredTarget, delta * 3);

    state.camera.position.copy(camPos.current);
    state.camera.lookAt(camTarget.current);
  });

  return null;
}

// Main scene
function CityScene({ experiences, onActiveChange }: { experiences: any[]; onActiveChange: (exp: any | null, color: string) => void }) {
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [riderPos, setRiderPos] = useState(new THREE.Vector3(0, 0, 90));
  const [isStopped, setIsStopped] = useState(false);

  const stateRef = useRef({ targetIndex: 0, isMoving: true, waitTimer: 0, resetting: false });

  const activeColorIndex = Math.max(0, currentIndex === -1 ? stateRef.current.targetIndex : currentIndex) % COLORS.length;
  const activeColor = COLORS[activeColorIndex];

  const currentCompanyPos = useMemo((): [number, number, number] | null => {
    if (currentIndex < 0 || currentIndex >= experiences.length) return null;
    const xPos = currentIndex % 2 === 0 ? -9 : 9;
    return [xPos, 0, -(currentIndex * BUILDING_SPACING)];
  }, [currentIndex, experiences.length]);

  useEffect(() => {
    if (currentIndex >= 0 && currentIndex < experiences.length) {
      onActiveChange(experiences[currentIndex], COLORS[currentIndex % COLORS.length]);
    } else {
      onActiveChange(null, activeColor);
    }
  }, [currentIndex, experiences, activeColor]);

  useFrame((_, delta) => {
    const { targetIndex, isMoving, waitTimer, resetting } = stateRef.current;

    if (resetting) {
      if (waitTimer > 0) {
        stateRef.current.waitTimer -= delta;
      } else {
        setRiderPos(new THREE.Vector3(0, 0, 90));
        setCurrentIndex(-1);
        stateRef.current.targetIndex = 0;
        stateRef.current.resetting = false;
        stateRef.current.waitTimer = 0;
        stateRef.current.isMoving = true;
        setIsStopped(false);
      }
      return;
    }

    if (!isMoving) {
      if (waitTimer > 0) {
        stateRef.current.waitTimer -= delta;
      } else {
        if (targetIndex < experiences.length - 1) {
          stateRef.current.targetIndex += 1;
          setCurrentIndex(-1);
          stateRef.current.isMoving = true;
          setIsStopped(false);
        } else {
          stateRef.current.waitTimer = 10;
          stateRef.current.resetting = true;
        }
      }
    } else {
      const targetZ = -(targetIndex * BUILDING_SPACING);
      const moveSpeed = 8;
      const newZ = riderPos.z - moveSpeed * delta;

      if (newZ <= targetZ) {
        setRiderPos(new THREE.Vector3(0, 0, targetZ));
        setCurrentIndex(targetIndex);
        stateRef.current.isMoving = false;
        stateRef.current.waitTimer = 6;
        setIsStopped(true);
      } else {
        setRiderPos(new THREE.Vector3(0, 0, newZ));
      }
    }
  });

  return (
    <group>
      <GroundGrid />
      <CityGrid />
      <Road activeColor={activeColor} />

      {experiences.map((exp, i) => {
        const xPos = i % 2 === 0 ? -9 : 9;
        const zPos = -(i * BUILDING_SPACING);
        return (
          <CompanyBuilding
            key={exp.id}
            position={[xPos, 0, zPos]}
            themeColor={COLORS[i % COLORS.length]}
            isCurrent={currentIndex === i}
            name={exp.organization}
          />
        );
      })}

      {/* Education Landmarks */}
      {/* Christ King College — before journey start */}
      <EducationBuilding
        position={[-15, 0, 30]}
        color="#ff8c00"
        name="Christ King College"
        type="SCHOOL"
      />
      {/* Esoft Metro College — between MCS (z=0) and UnicusX (z=-50) */}
      <EducationBuilding
        position={[15, 0, -25]}
        color="#a855f7"
        name="Esoft Metro College"
        type="DIPLOMA"
      />
      {/* Uva Wellassa University — just before CSI Dev Team (z=-100) */}
      <EducationBuilding
        position={[-15, 0, -85]}
        color="#ffd700"
        name="Uva Wellassa University"
        type="UNIVERSITY"
      />

      <RiderBike riderPos={riderPos} color={activeColor} />
      <FollowCamera riderPos={riderPos} isStopped={isStopped} companyPos={currentCompanyPos} />
    </group>
  );
}

export default function ExperienceCity({ experiences }: { experiences: any[] }) {
  const [activeExp, setActiveExp] = useState<any | null>(null);
  const [activeColor, setActiveColor] = useState(COLORS[0]);

  const handleActiveChange = useCallback((exp: any | null, color: string) => {
    setActiveExp(exp);
    setActiveColor(color);
  }, []);

  if (!experiences || experiences.length === 0) return null;

  return (
    <div className="w-full h-[750px] bg-[#020208] relative rounded-xl border border-white/5 overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.8)]">

      {/* 2D HUD Overlay – always readable on left */}
      <div className="absolute top-0 left-0 h-full z-10 pointer-events-none flex flex-col justify-between p-6" style={{ width: 320 }}>
        <div>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: activeColor }} />
            <span className="text-xs font-mono tracking-widest uppercase" style={{ color: activeColor }}>EXPERIENCE_CITY</span>
          </div>

          {activeExp ? (
            <div className="rounded-lg border p-5 font-mono backdrop-blur-md" style={{ borderColor: activeColor, backgroundColor: '#020208dd', boxShadow: `0 0 25px ${activeColor}33` }}>
              <h3 className="text-lg font-bold text-white mb-1 leading-tight">{activeExp.organization}</h3>
              <div className="text-xs px-2 py-0.5 rounded inline-block border mb-3" style={{ backgroundColor: `${activeColor}22`, color: activeColor, borderColor: `${activeColor}66` }}>
                {activeExp.timestamp}
              </div>
              <p className="text-sm font-semibold mb-4" style={{ color: activeColor }}>{activeExp.role}</p>
              <ul className="space-y-2 text-xs text-gray-300">
                {activeExp.breakdown.filter(Boolean).map((item: string, i: number) => (
                  <li key={i} className="flex gap-2 items-start">
                    <span className="shrink-0 mt-0.5" style={{ color: activeColor }}>▶</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="rounded-lg border border-white/5 p-4 font-mono text-gray-600 text-xs backdrop-blur-md bg-black/30">
              Rider in transit...
            </div>
          )}
        </div>

        <div className="font-mono text-xs text-white/30 space-y-1">
          <div>STOPS: <span className="text-white/60">{experiences.length}</span></div>
          <div>RIDER: <span style={{ color: activeColor }}>ONLINE</span></div>
        </div>
      </div>

      <Canvas camera={{ position: [0, 5, 12], fov: 60 }}>
        <color attach="background" args={['#020208']} />
        <fog attach="fog" args={['#020208', 35, 120]} />

        <Stars radius={80} depth={50} count={3000} factor={4} saturation={0} fade speed={0.3} />

        <ambientLight intensity={0.3} />
        <directionalLight position={[10, 20, 10]} intensity={1} color="#ffffff" />
        <pointLight position={[0, 15, 0]} intensity={3} color="#00f3ff" distance={60} />

        <CityScene experiences={experiences} onActiveChange={handleActiveChange} />

        <EffectComposer enableNormalPass>
          <Bloom luminanceThreshold={0.15} mipmapBlur intensity={1.5} />
          <Noise opacity={0.035} />
          <Vignette eskil={false} offset={0.1} darkness={0.7} />
        </EffectComposer>
      </Canvas>
    </div>
  );
}
