'use client';

import { motion } from 'framer-motion';
import { Terminal } from 'lucide-react';

export default function EventLog({ experiences }: { experiences: any[] }) {
  return (
    <div className="glass-panel p-6 font-mono text-sm">
      <div className="flex items-center gap-2 text-gray-500 mb-6 border-b border-white/10 pb-4">
        <Terminal size={16} />
        <span>/var/log/career.log</span>
      </div>
      
      <div className="space-y-8 relative before:absolute before:inset-0 before:ml-4 before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-white/20 before:to-transparent">
        {experiences.map((exp, index) => (
          <motion.div 
            key={exp.id}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: index * 0.1 }}
            className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active"
          >
            {/* Timeline dot */}
            <div className="flex items-center justify-center w-8 h-8 rounded-full border border-white/20 bg-black text-neon-cyan shadow-[0_0_10px_rgba(0,243,255,0.2)] shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 z-10 relative">
              <div className="w-2 h-2 rounded-full bg-neon-cyan animate-ping absolute opacity-50" />
              <div className="w-2 h-2 rounded-full bg-neon-cyan" />
            </div>

            {/* Content box */}
            <div className="w-[calc(100%-4rem)] md:w-[calc(50%-2.5rem)] glass-panel p-4 hover:border-neon-cyan/50 transition-colors">
              <div className="flex items-center justify-between mb-1">
                <span className="text-neon-cyan font-bold">{exp.organization}</span>
                <span className="text-gray-500 text-xs">[{exp.timestamp}]</span>
              </div>
              <div className="text-white mb-3 text-sm">{exp.role}</div>
              
              <ul className="space-y-1 text-gray-400 text-xs">
                {exp.breakdown.map((item: string, i: number) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-neon-emerald mt-px">{'>'}</span>
                    <span>{item}</span>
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
