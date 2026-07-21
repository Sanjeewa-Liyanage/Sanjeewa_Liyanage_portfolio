'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, CameraControls, Line, Grid, Edges } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { Cpu } from 'lucide-react';
import clsx from 'clsx';
import { motion, AnimatePresence } from 'framer-motion';

export interface Skill {
  id: string;
  name: string;
  category: string;
  status: string;
}

interface ChipSkill extends Skill {
  gridX: number;
  gridZ: number;
  color: string;
}

function ChipHUD({ skill, onClose }: { skill: ChipSkill, onClose: () => void }) {
  const clockSpeed = (skill.name.length * 1.2 + 2).toFixed(1);
  const cacheSize = (skill.name.length * 4) % 64 + 16;
  const temp = (45 + skill.name.length % 20).toFixed(1);

  return (
    <Html position={[0, 1.5, 0]} zIndexRange={[100, 0]} center>
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.9 }}
        className="w-72 rounded border bg-black/80 backdrop-blur-md p-4 shadow-[0_0_30px_rgba(0,0,0,0.8)] font-mono pointer-events-auto"
        style={{ borderColor: skill.color }}
      >
        <div className="absolute top-0 left-0 w-full h-1" style={{ backgroundColor: skill.color }} />
        <div className="absolute bottom-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />

        <div className="flex justify-between items-start mb-3 relative z-10">
          <div>
            <div className="text-[9px] text-white/50 tracking-[0.2em] uppercase mb-1">MODULE // {skill.category}</div>
            <h3 className="text-xl font-bold text-white tracking-widest uppercase">{skill.name}</h3>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white transition-colors cursor-pointer bg-white/5 p-1.5 rounded">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-white/5 p-2 rounded border border-white/5">
            <div className="text-[8px] text-white/40 mb-1">CLOCK SPD</div>
            <div className="text-white text-xs">{clockSpeed} GHz</div>
          </div>
          <div className="bg-white/5 p-2 rounded border border-white/5">
            <div className="text-[8px] text-white/40 mb-1">L3 CACHE</div>
            <div className="text-white text-xs">{cacheSize} MB</div>
          </div>
          <div className="bg-white/5 p-2 rounded border border-white/5">
            <div className="text-[8px] text-white/40 mb-1">THERMAL</div>
            <div className="text-white text-xs flex items-center gap-1">
              {temp}°C <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: Number(temp) > 60 ? '#ff3366' : '#00ff9d' }} />
            </div>
          </div>
          <div className="bg-white/5 p-2 rounded border border-white/5">
            <div className="text-[8px] text-white/40 mb-1">VOLTAGE</div>
            <div className="text-white text-xs">1.25V</div>
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <div className="flex justify-between text-[8px] text-white/50 mb-1">
              <span>PROCESSING LOAD</span>
              <span>78%</span>
            </div>
            <div className="h-0.5 w-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: '78%' }}
                className="h-full"
                style={{ backgroundColor: skill.color }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[8px] text-white/50 mb-1">
              <span>MEMORY ALLOC</span>
              <span>42%</span>
            </div>
            <div className="h-0.5 w-full bg-white/10 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: '42%' }}
                className="h-full"
                style={{ backgroundColor: skill.color }}
              />
            </div>
          </div>
        </div>
      </motion.div>
    </Html>
  );
}

function ManhattanLine({ start, end, color, isActive }: { start: [number, number], end: [number, number], color: string, isActive: boolean }) {
  const points = useMemo(() => {
    const y = 0.02; // slightly above board
    return [
      new THREE.Vector3(start[0], y, start[1]),
      new THREE.Vector3(end[0], y, start[1]), // route X first, then Z
      new THREE.Vector3(end[0], y, end[1])
    ];
  }, [start, end]);

  const dashRef = useRef<any>(null);

  useFrame((state, delta) => {
    if (dashRef.current && dashRef.current.material) {
      dashRef.current.material.dashOffset -= delta * 2;
    }
  });

  return (
    <group>
      {/* Glowing trace (always visible) */}
      <Line points={points} color={color} lineWidth={isActive ? 4 : 2} opacity={isActive ? 1 : 0.4} transparent />

      {/* Data flow dash (constant flow) */}
      <Line
        ref={dashRef}
        points={points}
        color={isActive ? "#ffffff" : color}
        lineWidth={isActive ? 5 : 2}
        dashed
        dashSize={1}
        gapSize={2}
        opacity={isActive ? 1 : 0.8}
        transparent
      />
    </group>
  );
}

function Microchip({ skill, isSelected, onClick, isActive }: { skill: ChipSkill, isSelected: boolean, isActive: boolean, onClick: (s: ChipSkill | null, pos?: THREE.Vector3) => void }) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const handleClick = (e: any) => {
    e.stopPropagation();
    if (isSelected) {
      onClick(null);
    } else {
      const worldPos = new THREE.Vector3();
      groupRef.current?.getWorldPosition(worldPos);
      onClick(skill, worldPos);
    }
  };

  const scale = hovered || isSelected ? 1.05 : 1;
  const boxSize = 1.4;
  const yPos = hovered || isSelected ? 0.3 : 0.15;

  return (
    <group ref={groupRef} position={[skill.gridX, yPos, skill.gridZ]}>
      {/* Interactive Mesh */}
      <mesh
        onClick={handleClick}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto'; }}
        scale={scale}
      >
        <boxGeometry args={[boxSize, 0.3, boxSize]} />
        <meshStandardMaterial color="#0a0a0c" metalness={0.8} roughness={0.3} />
        <Edges color={hovered || isSelected ? '#ffffff' : skill.color} scale={1.01} transparent opacity={hovered || isSelected ? 1 : 0.5} />

        {/* Glowing core inside chip */}
        <mesh position={[0, 0.16, 0]}>
          <planeGeometry args={[1.0, 1.0]} />
          <meshBasicMaterial color={skill.color} transparent opacity={hovered || isSelected || isActive ? 0.8 : 0.2} />
        </mesh>
      </mesh>

      {/* Label */}
      {!isSelected && (
        <Html distanceFactor={20} position={[0, 0.2, 0]} center style={{ pointerEvents: 'none' }}>
          <div className={clsx(
            "text-[8px] font-mono font-bold tracking-widest px-2 py-0.5 rounded transition-all duration-300 whitespace-nowrap uppercase",
            hovered ? "text-white drop-shadow-[0_0_5px_rgba(255,255,255,0.8)]" : "text-white/60"
          )}>
            {skill.name}
          </div>
        </Html>
      )}

      <AnimatePresence>
        {isSelected && <ChipHUD skill={skill} onClose={() => onClick(null)} />}
      </AnimatePresence>

      {/* Decorative Pins (left and right) */}
      <group position={[0, -0.15, 0]} scale={scale}>
        {Array.from({ length: 4 }).map((_, i) => (
          <mesh key={`pin-l-${i}`} position={[-boxSize / 2 - 0.1, 0, -0.45 + i * 0.3]}>
            <boxGeometry args={[0.2, 0.05, 0.1]} />
            <meshStandardMaterial color="#aaaaaa" metalness={1} roughness={0.2} />
          </mesh>
        ))}
        {Array.from({ length: 4 }).map((_, i) => (
          <mesh key={`pin-r-${i}`} position={[boxSize / 2 + 0.1, 0, -0.45 + i * 0.3]}>
            <boxGeometry args={[0.2, 0.05, 0.1]} />
            <meshStandardMaterial color="#aaaaaa" metalness={1} roughness={0.2} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function MotherboardSystem({ skills, selectedSkill, setSelectedSkill }: { skills: Skill[], selectedSkill: ChipSkill | null, setSelectedSkill: (s: ChipSkill | null) => void }) {
  const controlsRef = useRef<CameraControls>(null);
  const [targetPos, setTargetPos] = useState<THREE.Vector3 | null>(null);

  const { chips, traces } = useMemo(() => {
    const categories = [
      { name: 'Frontend', center: [-3, -4], color: '#00f3ff' },
      { name: 'Backend', center: [3, -4], color: '#b829ff' },
      { name: 'Languages', center: [4, 0], color: '#ff3366' },
      { name: 'Database', center: [3, 4], color: '#00ff9d' },
      { name: 'DevOps', center: [-3, 4], color: '#ffd700' },
      { name: 'Tools', center: [-4, 0], color: '#ff8800' }
    ];

    const occupied = new Set<string>();
    const scale = 2.2; // tighter distance between grid spots

    // block the central core to avoid placing chips there
    occupied.add("0,0"); occupied.add("0,1"); occupied.add("1,0"); occupied.add("-1,0"); occupied.add("0,-1");
    occupied.add("1,1"); occupied.add("-1,1"); occupied.add("1,-1"); occupied.add("-1,-1");

    function getEmptySpot(cx: number, cy: number): [number, number] {
      let radius = 0;
      while (true) {
        for (let x = cx - radius; x <= cx + radius; x++) {
          for (let y = cy - radius; y <= cy + radius; y++) {
            if (Math.abs(x - cx) === radius || Math.abs(y - cy) === radius) {
              const key = `${x},${y}`;
              if (!occupied.has(key)) {
                occupied.add(key);
                return [x, y];
              }
            }
          }
        }
        radius++;
      }
    }

    const resultChips: ChipSkill[] = [];
    const resultTraces: { id: string; start: [number, number]; end: [number, number]; color: string; skillId: string }[] = [];

    categories.forEach(cat => {
      const catSkills = skills.filter(s => s.category === cat.name || (s.category === 'Tools' && cat.name === 'Tools'));

      catSkills.forEach(skill => {
        const [gx, gz] = getEmptySpot(cat.center[0], cat.center[1]);
        const actualX = gx * scale;
        const actualZ = gz * scale;

        resultChips.push({
          ...skill,
          gridX: actualX,
          gridZ: actualZ,
          color: cat.color
        });

        // Connect directly to the core
        resultTraces.push({
          id: `trace-${skill.id}`,
          start: [actualX, actualZ],
          end: [0, 0],
          color: cat.color,
          skillId: skill.id
        });
      });
    });

    // Handle unmatched skills
    const matchedIds = new Set(resultChips.map(c => c.id));
    const unmatched = skills.filter(s => !matchedIds.has(s.id));
    const uncatCenter = [0, -6];

    unmatched.forEach(skill => {
      const [gx, gz] = getEmptySpot(uncatCenter[0], uncatCenter[1]);
      const actualX = gx * scale;
      const actualZ = gz * scale;

      resultChips.push({
        ...skill,
        gridX: actualX,
        gridZ: actualZ,
        color: '#aaaaaa'
      });

      resultTraces.push({
        id: `trace-${skill.id}`,
        start: [actualX, actualZ],
        end: [0, 0],
        color: '#aaaaaa',
        skillId: skill.id
      });
    });

    return { chips: resultChips, traces: resultTraces };
  }, [skills]);

  const [isIntroRunning, setIsIntroRunning] = useState(true);
  const [isAutoCycling, setIsAutoCycling] = useState(true);

  useEffect(() => {
    if (controlsRef.current && chips.length > 0 && isIntroRunning) {
      // Start far away at a low corner
      controlsRef.current.setLookAt(40, 5, 40, 0, 0, 0, false);

      // Fly in
      setTimeout(() => {
        controlsRef.current?.setLookAt(15, 20, 25, 0, 0, 0, true).then(() => {
          const chipToPop = chips[0];
          if (chipToPop) {
            setSelectedSkill(chipToPop);
            setTargetPos(new THREE.Vector3(chipToPop.gridX, 0, chipToPop.gridZ));
          }
          setIsIntroRunning(false);
        });
      }, 800);
    }
  }, [chips]); // Run only on mount when chips are ready

  useEffect(() => {
    if (!isIntroRunning && isAutoCycling && chips.length > 0) {
      let cycleIndex = 0;
      const interval = setInterval(() => {
        cycleIndex = (cycleIndex + 1) % chips.length;
        const chipToPop = chips[cycleIndex];
        setSelectedSkill(chipToPop);
        setTargetPos(new THREE.Vector3(chipToPop.gridX, 0, chipToPop.gridZ));
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [isIntroRunning, isAutoCycling, chips, setSelectedSkill]);

  useEffect(() => {
    if (controlsRef.current && !isIntroRunning) {
      if (targetPos && selectedSkill) {
        // Zoom into the node isometrically
        controlsRef.current.setLookAt(
          targetPos.x + 6, targetPos.y + 8, targetPos.z + 6,
          targetPos.x, targetPos.y, targetPos.z,
          true
        );
      } else {
        // Reset view to isometric overview (compact view needs closer camera)
        controlsRef.current.setLookAt(15, 20, 25, 0, 0, 0, true);
      }
    }
  }, [targetPos, selectedSkill, isIntroRunning]);

  return (
    <>
      {/* minPolarAngle ensures we don't go under the board */}
      <CameraControls
        ref={controlsRef}
        maxDistance={80}
        minDistance={8}
        maxPolarAngle={Math.PI / 2 - 0.1}
        makeDefault
      />

      <group>
        {/* The PCB Board Base */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
          <planeGeometry args={[100, 100]} />
          <meshStandardMaterial color="#050508" metalness={0.5} roughness={0.8} />
        </mesh>

        {/* Grid Lines on Board */}
        <Grid infiniteGrid fadeDistance={40} cellColor="#111118" sectionColor="#1a1a24" cellThickness={0.5} sectionThickness={1.5} position={[0, -0.09, 0]} />

        {/* Central CPU Core */}
        <group position={[0, 0, 0]}>
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[4, 0.8, 4]} />
            <meshStandardMaterial color="#111" metalness={0.9} roughness={0.2} />
            <Edges color="#ffffff" transparent opacity={0.3} />
          </mesh>
          <mesh position={[0, 0.81, 0]}>
            <planeGeometry args={[2.5, 2.5]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
          <Html distanceFactor={25} position={[0, 1.2, 0]} center style={{ pointerEvents: 'none' }}>
            <div className="text-[#050508] font-black text-xl bg-white px-2 py-0.5 rounded-sm flex items-center gap-1 uppercase tracking-tighter shadow-[0_0_20px_rgba(255,255,255,0.8)]">
              <Cpu size={18} /> CORE
            </div>
          </Html>
        </group>

        {/* Traces */}
        {traces.map((trace) => (
          <ManhattanLine
            key={trace.id}
            start={trace.start}
            end={trace.end}
            color={trace.color}
            isActive={selectedSkill?.id === trace.skillId}
          />
        ))}

        {/* Chips */}
        {chips.map(chip => (
          <Microchip
            key={chip.id}
            skill={chip}
            isSelected={selectedSkill?.id === chip.id}
            isActive={selectedSkill?.category === chip.category && !selectedSkill} // Highlight category if not zoomed in
            onClick={(s, pos) => {
              setIsAutoCycling(false);
              setSelectedSkill(s);
              setTargetPos(pos || null);
            }}
          />
        ))}
      </group>

      <EffectComposer enableNormalPass>
        <Bloom luminanceThreshold={0.3} mipmapBlur intensity={1.5} />
      </EffectComposer>
    </>
  );
}

export default function SkillsRegistry({ skills }: { skills: Skill[] }) {
  const [selectedSkill, setSelectedSkill] = useState<ChipSkill | null>(null);

  return (
    <div className="w-full h-[800px] bg-[#020205] relative rounded-xl border border-white/5 overflow-hidden shadow-2xl">
      {/* UI Overlays */}
      <div className="absolute top-6 left-6 z-10 pointer-events-none">
        <h2 className="text-white font-black text-2xl tracking-widest mb-1 flex items-center gap-3 drop-shadow-[0_0_10px_rgba(255,255,255,0.5)] uppercase">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-neon-cyan" strokeWidth="2"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect><line x1="9" y1="1" x2="9" y2="4"></line><line x1="15" y1="1" x2="15" y2="4"></line><line x1="9" y1="20" x2="9" y2="23"></line><line x1="15" y1="20" x2="15" y2="23"></line><line x1="20" y1="9" x2="23" y2="9"></line><line x1="20" y1="14" x2="23" y2="14"></line><line x1="1" y1="9" x2="4" y2="9"></line><line x1="1" y1="14" x2="4" y2="14"></line></svg>
          System Architecture
        </h2>
        <div className="text-xs text-white/50 font-mono tracking-wider">
          REGISTERED MODULES: <span className="text-white">{skills.length}</span> <br />
          MOTHERBOARD STATUS: ONLINE
        </div>
      </div>

      <div className="absolute bottom-6 right-6 z-10 font-mono text-[10px] text-white/40 text-right pointer-events-none tracking-widest uppercase">
        <div className="flex items-center justify-end gap-3 mb-2">
          FRONTEND <div className="w-3 h-1 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: '#00f3ff', color: '#00f3ff' }} />
        </div>
        <div className="flex items-center justify-end gap-3 mb-2">
          BACKEND <div className="w-3 h-1 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: '#b829ff', color: '#b829ff' }} />
        </div>
        <div className="flex items-center justify-end gap-3 mb-2">
          LANGUAGES <div className="w-3 h-1 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: '#ff3366', color: '#ff3366' }} />
        </div>
        <div className="flex items-center justify-end gap-3 mb-2">
          DATABASE <div className="w-3 h-1 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: '#00ff9d', color: '#00ff9d' }} />
        </div>
        <div className="flex items-center justify-end gap-3">
          DEVOPS / TOOLS <div className="w-3 h-1 shadow-[0_0_10px_currentColor]" style={{ backgroundColor: '#ffd700', color: '#ffd700' }} />
        </div>
      </div>

      {/* Guide text */}
      <div className="absolute bottom-6 left-6 z-10 font-mono text-[10px] text-white/30 pointer-events-none tracking-widest animate-pulse">
        [ CLICK AND DRAG TO PAN ] <br />
        [ SCROLL TO ZOOM ] <br />
        [ CLICK CHIP FOR DIAGNOSTICS ]
      </div>

      <Canvas camera={{ position: [15, 20, 25], fov: 45 }}>
        <color attach="background" args={['#050508']} />
        <fog attach="fog" args={['#050508', 30, 90]} />
        <ambientLight intensity={0.4} />
        <directionalLight position={[10, 20, 10]} intensity={1.5} color="#ffffff" castShadow />
        <pointLight position={[-10, 10, -10]} intensity={2} color="#00f3ff" />
        <pointLight position={[10, 10, 10]} intensity={2} color="#b829ff" />

        <MotherboardSystem
          skills={skills}
          selectedSkill={selectedSkill}
          setSelectedSkill={setSelectedSkill}
        />
      </Canvas>
    </div>
  );
}

