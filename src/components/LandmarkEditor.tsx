'use client';

import { createElement } from 'react';
import { EMBLEM_ICONS } from '@/lib/emblem-icons';
import { ARCHETYPES, DISTRICTS, EMBLEMS, MODULES, resolveLandmark } from '@/lib/landmarks';
import type { ArchetypeId, DistrictId, LandmarkConfig, LandmarkProject, ModuleId } from '@/lib/landmarks';

const MAX_SVG_BYTES = 20_000;
const fieldClass = 'w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none';

export function EmblemPreview({ name, svg }: { name: string; svg?: string }) {
  if (svg) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt="" className="h-7 w-7" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />;
  }
  const nodes = EMBLEM_ICONS[name] ?? [];
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 text-neon-cyan" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      {nodes.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
}

/** Removes empty overrides so projects without customisation stay fully automatic. */
function clean(config: LandmarkConfig): LandmarkConfig | undefined {
  const next: LandmarkConfig = {};
  if (config.archetype) next.archetype = config.archetype;
  if (config.district) next.district = config.district;
  if (config.emblem) next.emblem = config.emblem;
  if (config.emblemSvg) next.emblemSvg = config.emblemSvg;
  if (Array.isArray(config.modules)) next.modules = config.modules;
  return Object.keys(next).length > 0 ? next : undefined;
}

export default function LandmarkEditor({ project, onChange }: {
  project: LandmarkProject;
  onChange: (landmark: LandmarkConfig | undefined) => void;
}) {
  const config = project.landmark ?? {};
  const spec = resolveLandmark(project);
  const { inferred } = spec;
  const update = (patch: Partial<LandmarkConfig>) => onChange(clean({ ...config, ...patch }));
  const manualModules = Array.isArray(config.modules);

  const handleSvgUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_SVG_BYTES) {
      alert(`SVG is too large (${Math.round(file.size / 1024)} KB). Keep emblems under 20 KB.`);
      return;
    }
    const text = await file.text();
    if (!/^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text)) {
      alert('That file is not an SVG.');
      return;
    }
    update({ emblemSvg: text.replace(/^\s*<\?xml[^>]*>\s*/i, '') });
  };

  return (
    <div className="col-span-2 rounded border border-neon-cyan/20 bg-neon-cyan/5 p-3">
      <div className="mb-3 flex items-center gap-3">
        <EmblemPreview name={spec.emblem} svg={spec.emblemSvg} />
        <div>
          <div className="text-[10px] tracking-[0.2em] text-neon-cyan">CITY LANDMARK</div>
          <div className="text-xs text-gray-300">
            {ARCHETYPES[spec.archetype].label}
            {spec.modules.length > 0 && ` + ${spec.modules.map((id) => MODULES[id].label).join(', ')}`}
            {spec.ongoing && ' + construction site'}
            {' · '}
            {DISTRICTS[spec.district].label}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="mb-1 block text-xs text-gray-500">Building</label>
          <select className={fieldClass} value={config.archetype ?? ''} onChange={(e) => update({ archetype: (e.target.value || undefined) as ArchetypeId | undefined })}>
            <option value="">Auto ({ARCHETYPES[inferred.archetype].label})</option>
            {(Object.keys(ARCHETYPES) as ArchetypeId[]).map((id) => (
              <option key={id} value={id}>{ARCHETYPES[id].label}: {ARCHETYPES[id].hint}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">District</label>
          <select className={fieldClass} value={config.district ?? ''} onChange={(e) => update({ district: (e.target.value || undefined) as DistrictId | undefined })}>
            <option value="">Auto ({DISTRICTS[inferred.district].label})</option>
            {(Object.keys(DISTRICTS) as DistrictId[]).map((id) => (
              <option key={id} value={id}>{DISTRICTS[id].label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">Emblem</label>
          <select className={fieldClass} value={config.emblem ?? ''} disabled={Boolean(config.emblemSvg)} onChange={(e) => update({ emblem: e.target.value || undefined })}>
            <option value="">Auto ({inferred.emblem})</option>
            {EMBLEMS.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <div className="mt-1 flex items-center gap-2 text-[10px]">
            <label className="cursor-pointer text-neon-cyan hover:underline">
              {config.emblemSvg ? 'Replace SVG' : 'Upload SVG'}
              <input type="file" accept=".svg,image/svg+xml" className="hidden" onChange={(e) => { handleSvgUpload(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {config.emblemSvg && (
              <button type="button" className="text-red-400 hover:underline" onClick={() => update({ emblemSvg: undefined })}>Remove SVG</button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3">
        <label className="mb-1 flex items-center gap-2 text-xs text-gray-500">
          <input
            type="checkbox"
            checked={!manualModules}
            onChange={(e) => update({ modules: e.target.checked ? undefined : [...inferred.modules] })}
          />
          Modules: pick automatically from description & tech stack
        </label>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(MODULES) as ModuleId[]).map((id) => {
            const active = spec.modules.includes(id);
            return (
              <button
                key={id}
                type="button"
                title={MODULES[id].hint}
                disabled={!manualModules}
                onClick={() => {
                  const current = config.modules ?? [];
                  update({ modules: active ? current.filter((item) => item !== id) : [...current, id] });
                }}
                className={`rounded border px-1.5 py-0.5 text-[10px] transition-colors ${active ? 'border-neon-cyan/60 bg-neon-cyan/15 text-neon-cyan' : 'border-white/10 text-gray-500'} ${manualModules ? 'hover:border-neon-cyan/60' : 'cursor-default opacity-80'}`}
              >
                {MODULES[id].label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
