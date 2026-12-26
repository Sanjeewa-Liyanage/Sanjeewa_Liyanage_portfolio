import type { Copy } from "./client";

export type Check = [string, boolean];

export function draftChecks(copy: Copy): Check[] {
  const title = copy.title.trim();
  const description = copy.description.trim();
  // The sitemap contains only the homepage, so every nonempty value is unique.
  return [
    ["Title has 30–60 characters", title.length >= 30 && title.length <= 60],
    ["Description has 80–160 characters", description.length >= 80 && description.length <= 160],
    ["Unique title across 1 page", !!title],
    ["Unique description across 1 page", !!description],
  ];
}

export async function scan(origin: string): Promise<Check[]> {
  const response = await fetch("/", { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.redirected) throw new Error("Homepage unavailable");
  const doc = new DOMParser().parseFromString(await response.text(), "text/html");
  const directives = [
    response.headers.get("x-robots-tag"),
    ...Array.from(doc.querySelectorAll<HTMLMetaElement>('meta[name="robots" i],meta[name="googlebot" i]'), m => m.content),
  ].join(" ");
  const links = doc.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]');
  const headings = doc.querySelectorAll("h1");
  const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')];
  return [
    ["Indexing allowed", !/\b(noindex|none)\b/i.test(directives)],
    ["One matching canonical URL", links.length === 1 && links[0].href === origin + "/"],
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
}
