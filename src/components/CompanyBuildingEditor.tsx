'use client';

import { COMPANY_KINDS, companyKind, inferredCompanyKind } from './city/Institutions';
import type { CompanyKind, ExperienceEntry } from './city/Institutions';

const fieldClass = 'w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export interface CompanyBuildingConfig {
  buildingType?: CompanyKind;
  buildingColor?: string;
}

/** Lets a work experience pick its city building style and accent colour; empty means automatic. */
export default function CompanyBuildingEditor({ exp, onChange }: {
  exp: ExperienceEntry;
  onChange: (config: CompanyBuildingConfig) => void;
}) {
  const kind = companyKind(exp);
  const inferred = inferredCompanyKind(exp);
  const customColor = exp.buildingColor && HEX_COLOR.test(exp.buildingColor) ? exp.buildingColor : undefined;
  const update = (patch: CompanyBuildingConfig) => onChange({ buildingType: exp.buildingType, buildingColor: exp.buildingColor, ...patch });

  return (
    <div className="col-span-2 rounded border border-neon-cyan/20 bg-neon-cyan/5 p-3">
      <div className="mb-3">
        <div className="text-[10px] tracking-[0.2em] text-neon-cyan">CITY BUILDING</div>
        <div className="text-xs text-gray-300">
          {COMPANY_KINDS[kind].label}
          {' · '}
          {customColor ? `custom colour ${customColor}` : 'district colour'}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs text-gray-500">Building style</label>
          <select
            className={fieldClass}
            value={exp.buildingType ?? ''}
            onChange={(e) => update({ buildingType: (e.target.value || undefined) as CompanyKind | undefined })}
          >
            <option value="">Auto ({COMPANY_KINDS[inferred].label})</option>
            {(Object.keys(COMPANY_KINDS) as CompanyKind[]).map((id) => (
              <option key={id} value={id}>{COMPANY_KINDS[id].label}: {COMPANY_KINDS[id].hint}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">Accent colour</label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Building accent colour"
              className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-black/50"
              value={customColor ?? '#00f3ff'}
              onChange={(e) => update({ buildingColor: e.target.value })}
            />
            {customColor ? (
              <button type="button" className="text-[10px] text-red-400 hover:underline" onClick={() => update({ buildingColor: undefined })}>
                Use district colour
              </button>
            ) : (
              <span className="text-[10px] text-gray-500">Auto (district colour)</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
