'use client';

import dynamic from 'next/dynamic';
import { Map as MapIcon, Play, Radio } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContributionSkyline } from '@/lib/github';
import type { CourierEvent } from './city/Courier';
import CourierLog from './CourierLog';

const UnifiedCity = dynamic(() => import('./UnifiedCity'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[600px] items-center justify-center bg-[#020205] font-mono text-sm text-neon-cyan">
      <span className="animate-pulse">BOOTING CYBER_METROPOLIS...</span>
    </div>
  ),
});

type RenderQuality = 'low' | 'high';
type EntryMode = 'welcome' | 'tour' | 'free';

interface CyberMetropolisProps {
  projects?: unknown[];
  experiences?: unknown[];
  skills?: unknown[];
  education?: unknown[];
  skyline?: ContributionSkyline | null;
  profileName?: string;
}

export default function CyberMetropolis(props: CyberMetropolisProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const [quality, setQuality] = useState<RenderQuality>('high');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [entryMode, setEntryMode] = useState<EntryMode>('welcome');
  const [courierEvent, setCourierEvent] = useState<CourierEvent | null>(null);
  const [courierArrivedId, setCourierArrivedId] = useState<string | null>(null);
  const [courierPaused, setCourierPaused] = useState(false);
  const [courierSkip, setCourierSkip] = useState(0);

  const handleCourierEvent = useCallback((event: CourierEvent) => {
    setCourierEvent(event);
    if (event.phase === 'arrived') setCourierArrivedId(event.id);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreferences = () => {
      const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
      const constrainedDevice =
        window.innerWidth < 768 ||
        (navigator.hardwareConcurrency ?? 8) <= 4 ||
        deviceMemory <= 4;

      setReducedMotion(media.matches);
      setQuality(constrainedDevice ? 'low' : 'high');
    };

    updatePreferences();
    media.addEventListener('change', updatePreferences);
    window.addEventListener('resize', updatePreferences);

    return () => {
      media.removeEventListener('change', updatePreferences);
      window.removeEventListener('resize', updatePreferences);
    };
  }, []);

  useEffect(() => {
    const target = viewportRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
        if (entry.isIntersecting) setHasEnteredViewport(true);
      },
      { rootMargin: '300px 0px', threshold: 0.01 },
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleVisibility = () => setIsDocumentVisible(!document.hidden);
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  return (
    <div>
    <div
      ref={viewportRef}
      className="relative h-[80vh] min-h-[600px] w-full overflow-hidden rounded-xl border border-white/5 bg-[#020205] shadow-[0_0_50px_rgba(0,243,255,0.05)]"
    >
      {hasEnteredViewport ? (
        <UnifiedCity
          key={entryMode}
          {...props}
          isActive={isVisible && isDocumentVisible}
          quality={quality}
          reducedMotion={reducedMotion}
          initialExperienceMode={entryMode === 'welcome' ? 'free' : entryMode}
          courierPaused={courierPaused}
          courierSkip={courierSkip}
          onCourierEvent={handleCourierEvent}
        />
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-sm text-white/50">
          CYBER_METROPOLIS STANDBY
        </div>
      )}

      {hasEnteredViewport && entryMode === 'welcome' && (
        <div className="absolute inset-0 z-[600] flex items-center justify-center bg-[#020205]/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-neon-cyan/40 bg-[#05050b]/95 p-6 shadow-[0_0_60px_rgba(0,243,255,0.16)] md:p-8">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-neon-cyan to-transparent" />
            <div className="mb-5 flex items-center gap-3 font-mono text-sm tracking-[0.2em] text-neon-cyan">
              <Radio size={18} className="animate-pulse" />
              MISSION CONTROL
            </div>
            <h3 className="mb-3 text-3xl font-black tracking-tight text-white md:text-4xl">
              Enter the Cyber Metropolis
            </h3>
            <p className="mb-8 max-w-lg text-base leading-relaxed text-gray-300">
              Follow a guided flight through the project core, career transit, and skill power grid—or take direct control of the city.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                onClick={() => setEntryMode('tour')}
                className="flex items-center justify-center gap-3 rounded-lg border border-neon-cyan bg-neon-cyan/10 px-5 py-3 font-mono text-sm font-bold text-neon-cyan transition hover:bg-neon-cyan/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan"
              >
                <Play size={16} /> START GUIDED TOUR
              </button>
              <button
                onClick={() => setEntryMode('free')}
                className="flex items-center justify-center gap-3 rounded-lg border border-white/15 bg-white/5 px-5 py-3 font-mono text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <MapIcon size={16} /> FREE EXPLORE
              </button>
            </div>
            <p className="mt-5 text-center font-mono text-xs text-white/40">
              TIP: press / at any time to open command navigation
            </p>
          </div>
        </div>
      )}
    </div>

    {hasEnteredViewport && (
      <CourierLog
        event={courierEvent}
        arrivedId={courierArrivedId}
        projects={(props.projects ?? []) as Parameters<typeof CourierLog>[0]['projects']}
        paused={courierPaused}
        onTogglePause={() => setCourierPaused((value) => !value)}
        onSkip={() => setCourierSkip((value) => value + 1)}
      />
    )}
    </div>
  );
}
