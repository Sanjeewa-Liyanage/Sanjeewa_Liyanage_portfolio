import Link from "next/link";
import { categories, portfolioPages } from "@/lib/portfolio-pages";
import AdminShortcut from "@/components/AdminShortcut";
import CyberMetropolis from '@/components/CyberMetropolis';
import ProfileCard from '@/components/ProfileCard';
import ApiTester from '@/components/ApiTester';
import { getContributionSkyline, githubUsernameFromUrl } from '@/lib/github';
import { getHomeSeo, SITE_NAME, SITE_URL } from '@/lib/site';
import type { VolunteerEntry } from '@/components/city/Community';
import { readPortfolio } from '@/lib/storage';

export const revalidate = 300;

export async function generateMetadata(): Promise<import('next').Metadata> {
  const seo = await getHomeSeo();
  return {
    ...seo,
    alternates: { canonical: SITE_URL },
    openGraph: { ...seo, type: 'website', url: SITE_URL, siteName: SITE_NAME, locale: 'en_US' },
    twitter: { ...seo, card: 'summary_large_image' },
  };
}

export default async function Home() {
  const [seo, { content: data }] = await Promise.all([getHomeSeo(), readPortfolio()]);
  const pages = portfolioPages(data);
  const skyline = await getContributionSkyline(githubUsernameFromUrl(data.profile?.github));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": data.profile.name,
    "alternateName": ["Prabath Sanjeewa", "Prabath Liyanage", "Prabath Sanjeewa Liyanage"],
    "jobTitle": data.profile.title,
    "url": SITE_URL,
    "mainEntityOfPage": SITE_URL,
    "image": `${SITE_URL}/sanjeewa_pro.png`,
    "description": seo.description,
    "email": data.profile.email,
    "sameAs": [data.profile.github, data.profile.linkedin],
    "knowsAbout": data.skills.map((skill) => skill.name),
    "alumniOf": data.profile.education.map(entry => ({
      "@type": "EducationalOrganization",
      "name": entry.institution,
    })),
    "memberOf": (data.volunteer ?? []).map((entry) => ({
      "@type": "Organization",
      "name": entry.organization
    })),
  };

  return (
    <main className="min-h-screen p-4 md:p-8 max-w-[1600px] w-full mx-auto space-y-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      {/* HEADER */}
      <header className="flex items-center justify-between py-4 border-b border-white/10">
        <div className="flex flex-col">
          <h1 className="text-2xl font-bold tracking-tighter text-white glow-text-cyan">
            {data.profile.name}
          </h1>
          <p className="text-sm font-mono text-neon-emerald">
            &gt; {data.profile.title}
          </p>
        </div>


      </header>

      {/* PROFILE SECTION */}
      <section id="profile" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> OPERATOR_PROFILE
        </h2>
        <ProfileCard profile={data.profile} />
      </section>

      {/* UNIFIED CITY SECTION */}
      <section id="topology" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300 flex justify-between items-center">
          <span><span className="text-neon-cyan">#</span> CYBER_METROPOLIS</span>
          <span className="text-xs text-neon-emerald/50 animate-pulse">SYSTEM_OPTIMIZED</span>
        </h2>
        <CyberMetropolis projects={data.projects} experiences={data.experience} skills={data.skills} education={data.profile.education} volunteer={data.volunteer as VolunteerEntry[]} skyline={skyline} profileName={data.profile.name} />
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        {Object.entries(categories).map(([category,label]) => {
          const entries = pages.filter(p => p.category === category);
          if (!entries.length) return null;
          return <section key={category} aria-labelledby={category}>
            <h2 id={category} className="mb-4 text-xl font-mono text-gray-300">
              <span className="text-neon-cyan">#</span> {label}
            </h2>
            <ul>{entries.map(entry => <li key={entry.path} className="border-b border-white/10 py-3">
              <Link href={entry.path} prefetch={false} className="text-neon-cyan hover:underline">{entry.name} &rarr;</Link>
              <p className="mt-1 text-sm text-gray-400">{entry.subtitle}</p>
              {entry.category === "projects" && <details className="mt-2 text-gray-300">
                <summary className="cursor-pointer text-sm">Project summary</summary>
                <p>{entry.paragraphs[0]}</p>
              </details>}
            </li>)}</ul>
          </section>;
        })}
      </div>

      {/* CONTACT SECTION */}
      <section id="ping" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> PING_ENDPOINT
        </h2>
        <ApiTester profile={data.profile} />
      </section>

      <AdminShortcut />
      {/* FOOTER */}
      <footer className="py-8 text-center text-xs font-mono text-gray-500 border-t border-white/10 mt-16">
        <p>SYSTEM UPTIME: <span className="text-neon-emerald">99.99%</span></p>
        <p className="mt-2 text-gray-600 cursor-default" title="Press Ctrl+Shift+A">MARKETING HUB</p>
      </footer>
    </main>
  );
}
