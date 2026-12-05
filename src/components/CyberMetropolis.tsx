'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContributionSkyline } from '@/lib/github';
import type { CourierEvent } from './city/Courier';
import CourierLog from './CourierLog';
import type { VolunteerEntry } from './city/Community';

const UnifiedCity = dynamic(() => import('./UnifiedCity'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[600px] items-center justify-center bg-[#020205] font-mono text-sm text-neon-cyan">
      <span className="animate-pulse">BOOTING CYBER_METROPOLIS...</span>
    </div>
  ),
});

type RenderQuality = 'low' | 'high';

interface CyberMetropolisProps {
  projects?: unknown[];
  experiences?: unknown[];
  skills?: unknown[];
  education?: unknown[];
  volunteer?: VolunteerEntry[];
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
          {...props}
          isActive={isVisible && isDocumentVisible}
          quality={quality}
          reducedMotion={reducedMotion}
          courierPaused={courierPaused}
          courierSkip={courierSkip}
          onCourierEvent={handleCourierEvent}
        />
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-sm text-white/50">
          CYBER_METROPOLIS STANDBY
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
