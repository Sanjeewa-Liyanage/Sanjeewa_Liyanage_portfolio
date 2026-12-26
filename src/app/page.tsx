import AdminOverlay from "@/components/AdminOverlay";
import CyberMetropolis from '@/components/CyberMetropolis';
import ProfileCard from '@/components/ProfileCard';
import ApiTester from '@/components/ApiTester';
import { getContributionSkyline, githubUsernameFromUrl } from '@/lib/github';
import { getHomeSeo, SITE_NAME, SITE_URL } from '@/lib/site';
import type { VolunteerEntry } from '@/components/city/Community';
import data from '../../data/portfolio.json';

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
  const seo = await getHomeSeo();
  const skyline = await getContributionSkyline(githubUsernameFromUrl(data.profile?.github));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": "Sanjeewa Liyanage",
    "alternateName": ["Prabath Sanjeewa", "Prabath Liyanage", "Prabath Sanjeewa Liyanage"],
    "jobTitle": "Full-Stack Developer",
    "url": SITE_URL,
    "mainEntityOfPage": SITE_URL,
    "image": `${SITE_URL}/sanjeewa_pro.png`,
    "description": seo.description,
    "email": data.profile.email,
    "sameAs": [data.profile.github, data.profile.linkedin],
    "knowsAbout": data.skills.map((skill) => skill.name),
    "alumniOf": [
      {
        "@type": "CollegeOrUniversity",
        "name": "Uva Wellassa University of Sri Lanka"
      },
      {
        "@type": "CollegeOrUniversity",
        "name": "Esoft Metro College Jaela"
      }
    ],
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

      <section aria-labelledby="projects" className="space-y-4">
        <h2 id="projects" className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> Selected projects
        </h2>
        {data.projects.filter(project => project.status === 'completed').map(project => (
          <details key={project.id} className="border-b border-white/10 pb-3">
            <summary className="cursor-pointer text-neon-cyan">{project.title.trim()}</summary>
            <p className="mt-2 text-gray-300">{project.description}</p>
          </details>
        ))}
        <a href="#ping" className="text-neon-emerald underline">Contact Sanjeewa about a project</a>
      </section>

      {/* CONTACT SECTION */}
      <section id="ping" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> PING_ENDPOINT
        </h2>
        <ApiTester profile={data.profile} />
      </section>

      <AdminOverlay />
      {/* FOOTER */}
      <footer className="py-8 text-center text-xs font-mono text-gray-500 border-t border-white/10 mt-16">
        <p>SYSTEM UPTIME: <span className="text-neon-emerald">99.99%</span></p>
        <p className="mt-2 text-gray-600 cursor-default" title="Press Ctrl+Shift+A">SUDO ACCESS_RESTRICTED</p>
      </footer>
    </main>
  );
}
