'use client';

import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { Terminal } from 'lucide-react';
import clsx from 'clsx';

export default function EventLog({ experiences }: { experiences: any[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"]
  });

  return (
    <div 
      ref={containerRef}
      className="relative p-6 font-mono text-sm overflow-hidden rounded-xl border border-white/10 bg-[#050508] shadow-[inset_0_0_50px_rgba(0,243,255,0.05)]"
      style={{ perspective: "1000px" }}
    >
      {/* CRT Scanline Overlay */}
      <div className="absolute inset-0 pointer-events-none z-20 bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px]" />
      
      {/* Glitch Overlay Effect */}
      <div className="absolute inset-0 opacity-10 pointer-events-none z-10 mix-blend-overlay bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

      <motion.div 
        className="flex items-center gap-2 text-neon-cyan mb-8 border-b border-neon-cyan/20 pb-4 relative z-30"
        style={{ 
          rotateX: useTransform(scrollYProgress, [0, 1], [5, -5]),
          transformStyle: "preserve-3d"
        }}
      >
        <Terminal size={18} className="animate-pulse" />
        <span className="font-bold tracking-widest text-shadow-neon">/var/log/sys_events.log</span>
        <span className="ml-auto text-xs text-gray-500 animate-pulse">REC_MODE: ON</span>
      </motion.div>
      
      <div className="space-y-12 relative before:absolute before:inset-0 before:ml-[1.125rem] before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-[2px] before:bg-gradient-to-b before:from-neon-cyan before:via-neon-emerald/50 before:to-transparent z-30">
        {experiences.map((exp, index) => (
          <motion.div 
            key={exp.id}
            initial={{ opacity: 0, rotateX: 20, z: -50 }}
            whileInView={{ opacity: 1, rotateX: 0, z: 0 }}
            whileHover={{ scale: 1.02, z: 20 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6, delay: index * 0.15, type: "spring" }}
            className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group"
            style={{ transformStyle: "preserve-3d" }}
          >
            {/* Timeline Node */}
            <div className="flex items-center justify-center w-10 h-10 rounded bg-[#050508] border-2 border-neon-cyan text-neon-cyan shadow-[0_0_15px_rgba(0,243,255,0.4)] shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10 relative rotate-45 group-hover:rotate-90 transition-transform duration-500">
              <div className="w-3 h-3 rounded bg-neon-cyan animate-ping absolute opacity-40 -rotate-45" />
              <div className="w-2 h-2 rounded bg-white -rotate-45" />
            </div>

            {/* Content box */}
            <div className="w-[calc(100%-4rem)] md:w-[calc(50%-3rem)] bg-black/60 backdrop-blur-sm p-5 border border-white/10 hover:border-neon-cyan/80 transition-colors shadow-lg group-hover:shadow-[0_0_30px_rgba(0,243,255,0.15)] relative overflow-hidden">
              
              {/* Corner Accents */}
              <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-neon-cyan" />
              <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-neon-cyan" />

              <div className="flex items-center justify-between mb-2">
                <span className="text-neon-cyan font-bold tracking-wider">{exp.organization}</span>
                <span className="text-neon-emerald text-xs bg-neon-emerald/10 px-2 py-0.5 border border-neon-emerald/20">
                  {exp.timestamp}
                </span>
              </div>
              <div className="text-white mb-4 text-sm font-semibold">{exp.role}</div>
              
              <ul className="space-y-2 text-gray-400 text-xs">
                {exp.breakdown.map((item: string, i: number) => (
                  <li key={i} className="flex gap-3 items-start">
                    <span className="text-neon-emerald/80 mt-0.5">{'>'}</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
