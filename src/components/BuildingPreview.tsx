"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { MapPin, RotateCcw } from "lucide-react";
import type { Portfolio } from "@/lib/portfolio";
import type { categories } from "@/lib/portfolio-pages";

export type BuildingProps = {
  category: keyof typeof categories;
  index: number;
  item: Portfolio["projects"][number] | Portfolio["experience"][number] |
    Portfolio["profile"]["education"][number] | NonNullable<Portfolio["volunteer"]>[number];
};

const Model = dynamic(() => import("./city/BuildingModel"), {
  ssr: false, loading: () => <span className="text-sm text-gray-400">Loading city building…</span>,
});

class PreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p className="p-5 text-sm">3D preview unavailable. Check WebGL support in your browser.</p> : this.props.children;
  }
}

export default function BuildingPreview({ name, ...props }: BuildingProps & { name: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [reduced, setReduced] = useState(true);
  const [reset, setReset] = useState(0);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(motion.matches);
    update();
    motion.addEventListener("change", update);
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    observer.observe(frame.current!);
    return () => {
      motion.removeEventListener("change", update);
      observer.disconnect();
    };
  }, []);

  const query = new URLSearchParams({ category: props.category, building: props.item.id });
  return <figure className="overflow-hidden rounded-2xl border border-white/15 bg-[#060b16]">
    <div className="relative">
      <div ref={frame} aria-label={name + " city building"} className="grid h-[clamp(310px,48vh,450px)] place-items-center bg-[radial-gradient(ellipse_at_center,#112539,transparent_72%)]">
        <PreviewBoundary><Model {...props} active={active} reduced={reduced} reset={reset} /></PreviewBoundary>
      </div>
      <button type="button" onClick={() => setReset(n => n + 1)} aria-label="Reset building view"
        className="absolute right-4 top-4 rounded-full border border-white/20 bg-black/50 p-3 hover:text-neon-cyan">
        <RotateCcw size={16}/>
      </button>
    </div>
    <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-4 text-sm">
      <span>Drag to rotate the building</span>
      <a className="flex items-center gap-2 font-medium text-neon-cyan hover:underline" href={"/?" + query + "#topology"}>
        <MapPin size={16}/>Find in city
      </a>
    </figcaption>
  </figure>;
}
