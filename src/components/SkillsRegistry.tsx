'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Database, Server, Cloud, Code, Layout, Cpu } from 'lucide-react';
import clsx from 'clsx';

const CATEGORIES = ['All', 'Frontend', 'Backend', 'Database', 'DevOps', 'Languages', 'BackendService', 'Other'];

const iconMap: Record<string, React.ReactNode> = {
  Frontend: <Layout size={16} />,
  Backend: <Server size={16} />,
  Database: <Database size={16} />,
  DevOps: <Cloud size={16} />,
  Languages: <Code size={16} />,
  BackendService: <Server size={16} />,
  Other: <Cpu size={16} />
};

export default function SkillsRegistry({ skills }: { skills: any[] }) {
  const [activeCategory, setActiveCategory] = useState('All');

  const filteredSkills = useMemo(() => {
    if (activeCategory === 'All') return skills;
    return skills.filter(s => s.category === activeCategory);
  }, [skills, activeCategory]);

  return (
    <div className="space-y-6">
      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={clsx(
              "px-3 py-1.5 rounded text-xs font-mono border transition-all duration-300",
              activeCategory === cat 
                ? "bg-white/10 border-neon-cyan text-neon-cyan shadow-[0_0_10px_rgba(0,243,255,0.3)]" 
                : "bg-transparent border-white/10 text-gray-400 hover:border-white/30 hover:text-white"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Skills Grid */}
      <motion.div 
        layout
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        <AnimatePresence>
          {filteredSkills.map(skill => (
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              key={skill.id}
              className="glass-panel p-4 flex flex-col gap-3 group relative overflow-hidden"
            >
              {/* Scanline effect */}
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/5 to-transparent h-full w-full -translate-y-full group-hover:animate-[scan_2s_linear_infinite]" />
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-gray-200 font-semibold">
                  <span className="text-neon-cyan">{iconMap[skill.category] || <Cpu size={16}/>}</span>
                  {skill.name}
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-neon-emerald animate-pulse shadow-[0_0_8px_#00ff9d]" />
                  <span className="text-[10px] font-mono text-neon-emerald">{skill.status}</span>
                </div>
              </div>
              
              <div className="text-xs font-mono text-gray-500 border-t border-white/5 pt-2 flex justify-between">
                <span>Type: {skill.category}</span>
                <span>{skill.metrics}</span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
