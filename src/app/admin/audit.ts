import type { Copy } from "./client";

export type Check = [string, boolean];

export function draftChecks(copy: Copy): Check[] {
  const title = copy.title.trim();
  const description = copy.description.trim();
  return [
    ["Title has 30–60 characters", title.length >= 30 && title.length <= 60],
    ["Description has 80–160 characters", description.length >= 80 && description.length <= 160],
  ];
}

async function inspect(origin: string, path: string) {
  const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.redirected) throw new Error("Page unavailable");
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const directives = [
    response.headers.get("x-robots-tag"),
    ...Array.from(doc.querySelectorAll<HTMLMetaElement>('meta[name="robots" i],meta[name="googlebot" i]'), m => m.content),
  ].join(" ");
  const links = doc.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]');
  const headings = doc.querySelectorAll("h1");
  const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
  const checks: Check[] = [
    ["Indexing allowed", !/\b(noindex|none)\b/i.test(directives)],
    ["One matching canonical URL", links.length === 1 && links[0].href === origin + path],
    ["One nonempty H1", headings.length === 1 && !!headings[0].textContent.trim()],
    ["All images have alt attributes", !doc.querySelector("img:not([alt])")],
    ["Structured data has context and type", !!scripts.length && scripts.every(script => {
      try {
        const value = JSON.parse(script.textContent);
        return !!(value["@context"] && value["@type"]);
      } catch { return false; }
    })],
    ["Open Graph title, description, image and URL", ["title","description","image","url"].every(key =>
      !!doc.querySelector<HTMLMetaElement>('meta[property="og:' + key + '"]')?.content.trim())],
  ];
  return {
    path, checks, title: doc.title.trim(),
    description: doc.querySelector<HTMLMetaElement>('meta[name="description"]')?.content.trim() || "",
  };
}

export async function scan(origin: string): Promise<Check[]> {
  const response = await fetch("/sitemap.xml", { cache: "no-store" });
  if (!response.ok) throw new Error("Sitemap unavailable");
  const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
  const paths = [...xml.querySelectorAll("url > loc")].map(node => {
    const url = new URL(node.textContent);
    if (url.origin !== origin || url.pathname.startsWith("//")) throw new Error("Unexpected sitemap URL");
    return url.pathname;
  });
  if (!paths.includes("/")) throw new Error("Missing homepage");
  const pages: Awaited<ReturnType<typeof inspect>>[] = [];
  for (let i = 0; i < paths.length; i += 4) {
    const batch = paths.slice(i, i + 4).map(path => inspect(origin, path).catch(() => ({
      path, title: "", description: "", checks: [["Page loads", false]] as Check[],
    })));
    pages.push(...await Promise.all(batch));
  }
  return pages.map(({ path, title, description, checks }) => {
    const failures = checks.filter(([,pass]) => !pass).map(([label]) => label);
    if (!title || pages.filter(p => p.title === title).length !== 1) failures.push("Missing or duplicate title");
    if (!description || pages.filter(p => p.description === description).length !== 1) failures.push("Missing or duplicate description");
    return [[path, ...failures].join(" / "), failures.length === 0];
  });
}
