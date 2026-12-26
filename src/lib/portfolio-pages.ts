import type { Portfolio } from "./portfolio";

export const categories = {
  projects: "Projects", experience: "Work experience", education: "Education", volunteering: "Volunteering",
};
type Category = keyof typeof categories;
type Entry = {
  category: Category;
  name: string;
  subtitle: string;
  paragraphs: string[];
  architecture?: string;
  technologies?: string[];
  demo?: string;
  repo?: string;
  extra?: string;
};

function external(raw?: string) {
  if (!raw?.trim()) return;
  try {
    const url = new URL(raw.includes(":") ? raw : "https://" + raw.trim());
    if (["https:", "http:"].includes(url.protocol)) return url.href;
  } catch { return; }
}

function slugify(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function summary(value: string) {
  const clean = value.trim().replace(/\s+/g, " ");
  return clean.length <= 160 ? clean : clean.slice(0, 158).replace(/\s+\S*$/, "") + "…";
}

export function portfolioPages(data: Portfolio) {
  const used = new Set<string>();
  const author = data.profile.name;
  function page(entry: Entry, raw: { id: string; [key: string]: unknown }) {
    const name = entry.name.trim();
    const base = slugify(name) || slugify(raw.id) || "entry";
    let slug = base;
    for (let n = 2; used.has(entry.category + "/" + slug); n++) slug = base + "-" + n;
    const path = "/" + entry.category + "/" + slug;
    used.add(path.slice(1));
    const extra = typeof raw.details === "string" ? raw.details.trim() : "";
    const description = entry.category === "projects"
      ? name + " by " + author + ". " + entry.paragraphs[0]
      : [author, categories[entry.category], name, entry.subtitle, ...entry.paragraphs, extra].filter(Boolean).join(" · ");
    return { ...entry, id: raw.id, name, extra, slug, path, title: name + " | " + author, description: summary(description) };
  }
  return [
    ...data.projects.filter(p => p.title.trim() && p.description.trim() && !/coming soon/i.test(p.title)).map(p =>
      page({ category: "projects", name: p.title, subtitle: p.status === "completed" ? "Completed project" : "In progress",
        paragraphs: [p.description], architecture: p.architecture, technologies: p.techStack.filter(Boolean),
        demo: external(p.demoUrl), repo: external(p.githubUrl) }, p)),
    ...data.experience.filter(e => e.organization.trim() && e.role.trim()).map(e =>
      page({ category: "experience", name: e.organization, subtitle: [e.role,e.timestamp].filter(Boolean).join(" · "),
        paragraphs: e.breakdown.filter(Boolean) }, e)),
    ...data.profile.education.filter(e => e.institution.trim() && (e.areaOfStudy?.trim() || e.year.trim())).map(e =>
      page({ category: "education", name: e.institution, subtitle: [e.areaOfStudy || e.type,e.year].filter(Boolean).join(" · "),
        paragraphs: [] }, e)),
    ...(data.volunteer ?? []).filter(v => v.organization.trim() && (v.roles?.length || v.highlights?.length)).map(v =>
      page({ category: "volunteering", name: v.organization, subtitle: v.shortName || "Volunteer experience",
        paragraphs: [...(v.roles ?? []).map(r => [r.title,r.period].filter(Boolean).join(" · ")), ...(v.highlights ?? [])] }, v)),
  ];
}
