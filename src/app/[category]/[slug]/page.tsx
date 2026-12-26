import BuildingPreview from "@/components/BuildingPreview";
﻿import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { categories, portfolioPages } from "@/lib/portfolio-pages";
import { readPortfolio } from "@/lib/storage";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = 300;
type Params = { category: string; slug: string };
type Props = { params: Promise<Params> };

export async function generateStaticParams() {
  return portfolioPages((await readPortfolio()).content).map(({ category, slug }) => ({ category, slug }));
}

const lookup = cache(async (category: string, slug: string) => {
  if (!Object.hasOwn(categories, category)) notFound();
  const { content } = await readPortfolio();
  const pages = portfolioPages(content);
  const entry = pages.find(p => p.category === category && p.slug === slug);
  if (!entry) notFound();
  const entries = category === "projects" ? content.projects : category === "experience" ? content.experience
    : category === "education" ? content.profile.education : content.volunteer ?? [];
  const index = entries.findIndex(item => item.id === entry.id);
  return { entry, pages, index, building: entries[index], author: content.profile.name, url: SITE_URL + entry.path };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, slug } = await params;
  const { entry: { title, description }, url } = await lookup(category, slug);
  const images = [{ url: SITE_URL + "/opengraph-image", width: 1200, height: 630, alt: SITE_NAME }];
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "website", title, description, url, siteName: SITE_NAME, images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function Detail({ params }: Props) {
  const { category, slug } = await params;
  const { entry, pages, index, building, author, url } = await lookup(category, slug);
  const label = categories[entry.category];
  const related = pages.filter(p => p.category === category && p !== entry).slice(0, 4);
  const person = { "@type": "Person", name: author, url: SITE_URL };
  const schema = {
    "@context": "https://schema.org", "@type": "WebPage",
    name: entry.title, description: entry.description, url, author: person,
    about: category === "projects"
      ? { "@type": "CreativeWork", name: entry.name, description: entry.paragraphs[0], creator: person,
          keywords: entry.technologies, url: entry.demo || url }
      : { "@type": category === "education" ? "EducationalOrganization" : "Organization", name: entry.name },
    breadcrumb: { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: author, item: SITE_URL },
      { "@type": "ListItem", position: 2, name: entry.name, item: url },
    ] },
  };
  return <main className="mx-auto w-full max-w-4xl px-6 py-10 md:py-16 wrap-break-word">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
    <nav className="flex flex-wrap justify-between gap-4 border-b border-white/15 pb-6 font-mono text-sm">
      <Link href={"/#" + category} className="text-neon-cyan">← {label}</Link>
      <Link href="/">{author}</Link>
    </nav>
    <article className="space-y-7 py-12 text-lg leading-relaxed text-gray-300">
      <header>
        <p className="text-sm uppercase tracking-widest text-neon-emerald">{label}</p>
        <h1 className="mt-4 text-4xl font-bold tracking-tight text-white md:text-6xl">{entry.name}</h1>
        <p className="mt-5 text-neon-cyan">{entry.subtitle}</p>
      </header>
      <BuildingPreview key={entry.path} category={entry.category} item={building} index={index} name={entry.name} />
      {entry.paragraphs.map((text,i) => <p key={i}>{text}</p>)}
      {entry.extra && <p className="whitespace-pre-line">{entry.extra}</p>}
      {entry.architecture && <section><h2 className="mb-3 text-2xl text-white">Architecture</h2>{entry.architecture}</section>}
      {!!entry.technologies?.length && <section>
        <h2 className="mb-3 text-2xl text-white">Technologies</h2>
        <ul className="flex flex-wrap gap-2">{entry.technologies.map((tech,i) =>
          <li className="rounded border border-white/15 px-3 py-1 font-mono text-sm" key={i}>{tech}</li>)}</ul>
      </section>}
      <div className="flex flex-wrap gap-6 text-base text-neon-emerald underline underline-offset-4">
        {entry.demo && <a href={entry.demo}>Visit project</a>}
        {entry.repo && <a href={entry.repo}>View source on GitHub</a>}
        <Link href="/#ping">Contact {author}</Link>
      </div>
    </article>
    {!!related.length && <section className="border-t border-white/15 pt-6">
      <h2 className="mb-4 text-xl">More from {author}</h2>
      {related.map(p => <Link className="block py-2 text-neon-cyan hover:underline" href={p.path} key={p.path}>{p.name} →</Link>)}
    </section>}
  </main>;
}
