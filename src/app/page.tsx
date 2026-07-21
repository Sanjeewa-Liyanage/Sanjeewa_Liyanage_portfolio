import HeroScene from '@/components/HeroScene';
import SkillsRegistry from '@/components/SkillsRegistry';
import ProjectExplorer from '@/components/ProjectExplorer';
import EventLog from '@/components/EventLog';
import ApiTester from '@/components/ApiTester';
import { getPortfolioData } from '@/lib/storage';

export default async function Home() {
  const data = await getPortfolioData();

  if (!data) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <div className="glass-panel p-8 text-center text-neon-cyan font-mono animate-pulse">
          SYSTEM ERROR: UNABLE TO LOAD PORTFOLIO_DATA.JSON
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto space-y-16">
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
        <nav className="hidden md:flex gap-6 font-mono text-sm text-gray-400">
          <a href="#topology" className="hover:text-neon-cyan transition-colors">/topology</a>
          <a href="#registry" className="hover:text-neon-cyan transition-colors">/registry</a>
          <a href="#pipeline" className="hover:text-neon-cyan transition-colors">/pipeline</a>
          <a href="#logs" className="hover:text-neon-cyan transition-colors">/logs</a>
          <a href="#ping" className="hover:text-neon-cyan transition-colors">/ping</a>
        </nav>
      </header>

      {/* HERO SECTION */}
      <section id="topology" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> NETWORK_TOPOLOGY
        </h2>
        <HeroScene />
      </section>

      {/* SKILLS SECTION */}
      <section id="registry" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> MICROSERVICE_REGISTRY
        </h2>
        <SkillsRegistry skills={data.skills} />
      </section>

      {/* PROJECTS SECTION */}
      <section id="pipeline" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> API_DATA_PIPELINE
        </h2>
        <ProjectExplorer projects={data.projects} />
      </section>

      {/* EXPERIENCE SECTION */}
      <section id="logs" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> SYSTEM_EVENT_LOG
        </h2>
        <EventLog experiences={data.experience} />
      </section>

      {/* CONTACT SECTION */}
      <section id="ping" className="space-y-4">
        <h2 className="text-xl font-mono text-gray-300">
          <span className="text-neon-cyan">#</span> PING_ENDPOINT
        </h2>
        <ApiTester profile={data.profile} />
      </section>
      
      {/* FOOTER */}
      <footer className="py-8 text-center text-xs font-mono text-gray-500 border-t border-white/10 mt-16">
        <p>SYSTEM UPTIME: <span className="text-neon-emerald">99.99%</span></p>
        <p className="mt-2 text-gray-600 cursor-default" title="Press Ctrl+Shift+A">SUDO ACCESS_RESTRICTED</p>
      </footer>
    </main>
  );
}
