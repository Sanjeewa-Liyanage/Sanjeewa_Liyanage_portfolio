import UnifiedCity from '@/components/UnifiedCity';
import ProfileCard from '@/components/ProfileCard';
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
    <main className="min-h-screen p-4 md:p-8 max-w-[1600px] w-full mx-auto space-y-16">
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
          <a href="#pipeline" className="hover:text-neon-cyan transition-colors">/pipeline</a>
          <a href="#ping" className="hover:text-neon-cyan transition-colors">/ping</a>
        </nav>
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
        <UnifiedCity projects={data.projects} experiences={data.experience} skills={data.skills} />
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
