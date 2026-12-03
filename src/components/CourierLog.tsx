'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Bot, ExternalLink, GitBranch, Pause, Play, SkipForward } from 'lucide-react';
import { ARCHETYPES, DISTRICTS, resolveLandmark } from '@/lib/landmarks';
import type { LandmarkProject } from '@/lib/landmarks';
import type { CourierEvent } from './city/Courier';
import { EmblemPreview } from './LandmarkEditor';

interface CourierProject extends LandmarkProject {
  endpoint?: string;
  githubUrl?: string;
  demoUrl?: string;
}

/** Project details for the landmark the courier robot is parked at, shown under the city. */
export default function CourierLog({ event, arrivedId, projects, paused, onTogglePause, onSkip }: {
  event: CourierEvent | null;
  /** Last landmark the courier reached; stays on screen while it drives to the next one. */
  arrivedId: string | null;
  projects: CourierProject[];
  paused: boolean;
  onTogglePause: () => void;
  onSkip: () => void;
}) {
  const project = projects.find((item) => item.id === arrivedId) ?? null;
  const heading = event?.phase === 'transit' ? projects.find((item) => item.id === event.toId) : null;
  const spec = project ? resolveLandmark(project) : null;
  const inTransit = event?.phase === 'transit';

  return (
    <section aria-live="polite" className="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#05050b]/90 font-mono shadow-[0_0_40px_rgba(0,243,255,0.05)]">
      {/* Status bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-4 py-3 text-xs">
        <Bot size={16} className="text-neon-cyan" />
        <span className="tracking-[0.2em] text-neon-cyan">COURIER-01</span>
        {event && <span className="text-white/40">STOP {event.stop}/{event.total}</span>}
        <span
          className={`rounded border px-2 py-0.5 tracking-wider ${
            paused
              ? 'border-white/20 text-white/60'
              : inTransit
                ? 'animate-pulse border-amber-400/40 text-amber-300'
                : 'border-emerald-400/40 text-emerald-300'
          }`}
        >
          {paused ? 'PAUSED' : inTransit ? `EN ROUTE → ${heading?.title?.trim() ?? '...'}` : 'ARRIVED · SCANNING'}
        </span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onTogglePause}
            className="flex items-center gap-1.5 rounded border border-white/15 px-2.5 py-1 text-white/80 transition hover:border-neon-cyan/60 hover:text-neon-cyan"
          >
            {paused ? <Play size={12} /> : <Pause size={12} />} {paused ? 'RESUME' : 'PAUSE'}
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="flex items-center gap-1.5 rounded border border-white/15 px-2.5 py-1 text-white/80 transition hover:border-neon-cyan/60 hover:text-neon-cyan"
          >
            <SkipForward size={12} /> {inTransit ? 'ARRIVE NOW' : 'NEXT STOP'}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {project && spec ? (
          <motion.div
            key={project.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: inTransit ? 0.55 : 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.35 }}
            className="grid gap-6 p-5 md:grid-cols-[1fr_260px]"
          >
            <div>
              <div className="mb-3 flex items-start gap-3">
                <div className="rounded-lg border border-neon-cyan/30 bg-neon-cyan/5 p-2">
                  <EmblemPreview name={spec.emblem} svg={spec.emblemSvg} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white md:text-xl">{project.title?.trim()}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    <span className={`rounded px-1.5 py-0.5 ${spec.ongoing ? 'bg-amber-400/15 text-amber-300' : 'bg-emerald-400/15 text-emerald-300'}`}>
                      {spec.ongoing ? 'ONGOING' : 'COMPLETED'}
                    </span>
                    <span className="text-white/50">
                      {ARCHETYPES[spec.archetype].label.toUpperCase()} · {DISTRICTS[spec.district].label.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-sm leading-relaxed text-gray-300">{project.description}</p>
              {project.architecture && (
                <div className="mt-4">
                  <div className="mb-1 text-[10px] tracking-[0.2em] text-white/40">ARCHITECTURE</div>
                  <p className="text-xs leading-relaxed text-gray-400">{project.architecture}</p>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {project.techStack && project.techStack.length > 0 && (
                <div>
                  <div className="mb-1.5 text-[10px] tracking-[0.2em] text-white/40">TECH STACK</div>
                  <div className="flex flex-wrap gap-1.5">
                    {project.techStack.map((tech) => (
                      <span key={tech} className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] text-gray-300">{tech}</span>
                    ))}
                  </div>
                </div>
              )}
              {project.endpoint && (
                <div>
                  <div className="mb-1 text-[10px] tracking-[0.2em] text-white/40">ENDPOINT</div>
                  <code className="text-xs text-neon-cyan">{project.endpoint}</code>
                </div>
              )}
              {(project.githubUrl || project.demoUrl) && (
                <div className="flex gap-2 font-sans">
                  {project.githubUrl && (
                    <a href={project.githubUrl} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded bg-white/10 py-2 text-xs text-white transition-colors hover:bg-white/20">
                      <GitBranch size={12} /> Source
                    </a>
                  )}
                  {project.demoUrl && (
                    <a href={project.demoUrl} target="_blank" rel="noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded border border-neon-cyan/50 bg-neon-cyan/10 py-2 text-xs text-neon-cyan transition-colors hover:bg-neon-cyan/20">
                      <ExternalLink size={12} /> Live Demo
                    </a>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.p key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-5 text-sm text-white/50">
            Courier dispatched. Project details appear here when it reaches its first landmark.
          </motion.p>
        )}
      </AnimatePresence>
    </section>
  );
}
