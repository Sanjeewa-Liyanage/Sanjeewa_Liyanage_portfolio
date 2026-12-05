'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { Mail, MapPin, Phone, ExternalLink, Download } from 'lucide-react';

/** The CV in the public folder (the space in the file name is URL-encoded). */
const CV_PATH = '/Sanjeewa%20CV.pdf';

function GithubIcon({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
    </svg>
  );
}

function LinkedinIcon({ size = 14, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
    </svg>
  );
}

interface Education {
  id: string;
  institution: string;
  type: string;
  color: string;
  year: string;
  areaOfStudy?: string;
}

interface Profile {
  name: string;
  title: string;
  location: string;
  email: string;
  phone?: string;
  github: string;
  linkedin: string;
  about: string;
  education: Education[];
}

function TypingText({ text, speed = 45 }: { text: string; speed?: number }) {
  const [displayed, setDisplayed] = useState('');

  useEffect(() => {
    let currentIdx = 0;
    let currentText = '';
    
    const t = setInterval(() => {
      if (currentIdx < text.length) {
        currentText += text.charAt(currentIdx);
        setDisplayed(currentText);
        currentIdx++;
      } else {
        clearInterval(t);
      }
    }, speed);

    return () => clearInterval(t);
  }, [text, speed]);

  return (
    <span>
      {displayed}
      {displayed.length < text.length && (
        <span className="inline-block w-0.5 h-4 bg-neon-cyan ml-0.5 animate-pulse" />
      )}
    </span>
  );
}

export default function ProfileCard({ profile }: { profile: Profile }) {
  const education = profile.education || [];

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-white/10 bg-[#020208] shadow-[0_0_60px_rgba(0,0,0,0.8)]">
      {/* CRT scanline overlay */}
      <div className="absolute inset-0 pointer-events-none z-10 bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.15)_50%)] bg-[length:100%_4px] opacity-40" />

      {/* Background gradient blobs */}
      <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-neon-cyan/5 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-purple-500/5 blur-3xl pointer-events-none" />

      <div className="relative z-20 p-8 md:p-12 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-10 md:gap-16 items-start">

        {/* ── LEFT: Avatar Panel ── */}
        <div className="flex flex-col items-center gap-5">
          {/* Rounded avatar with neon ring */}
          <div className="relative">
            {/* Outer animated glow ring */}
            <div className="absolute inset-0 rounded-full animate-spin-slow"
              style={{ background: 'conic-gradient(#00f3ff, #9d00ff, #ff0099, #00f3ff)', padding: 3, borderRadius: '9999px' }}>
              <div className="w-full h-full rounded-full bg-[#020208]" />
            </div>
            {/* Inner ring */}
            <div className="absolute inset-1 rounded-full border border-neon-cyan/30" />
            {/* Photo */}
            <div className="relative w-66 h-66 rounded-full overflow-hidden border-4 border-[#020208]">
              <Image
                src="/sanjeewa_pro.png"
                alt={profile.name}
                fill
                sizes="264px"
                className="object-cover object-top scale-[1.25]"
                priority
              />
            </div>
          </div>


          {/* Social links */}
          <div className="flex flex-col gap-2 w-full">
            <a
              href={profile.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 px-4 py-2.5 rounded border border-white/10 bg-white/5 hover:border-neon-cyan/50 hover:bg-neon-cyan/5 transition-all group font-mono text-xs text-gray-400 hover:text-white"
            >
              <GithubIcon size={14} className="text-neon-cyan group-hover:scale-110 transition-transform shrink-0" />
              <span>GitHub</span>
              <ExternalLink size={10} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
            </a>
            <a
              href={profile.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 px-4 py-2.5 rounded border border-white/10 bg-white/5 hover:border-blue-400/50 hover:bg-blue-400/5 transition-all group font-mono text-xs text-gray-400 hover:text-white"
            >
              <LinkedinIcon size={14} className="text-blue-400 group-hover:scale-110 transition-transform shrink-0" />
              <span>LinkedIn</span>
              <ExternalLink size={10} className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
            </a>
            <a
              href={`mailto:${profile.email}`}
              className="flex items-center gap-3 px-4 py-2.5 rounded border border-white/10 bg-white/5 hover:border-pink-500/50 hover:bg-pink-500/5 transition-all group font-mono text-xs text-gray-400 hover:text-white"
            >
              <Mail size={14} className="text-pink-500 group-hover:scale-110 transition-transform shrink-0" />
              <span className="truncate">{profile.email}</span>
            </a>
            {profile.phone && (
              <div className="flex items-center gap-3 px-4 py-2.5 rounded border border-white/10 bg-white/5 font-mono text-xs text-gray-400">
                <Phone size={14} className="text-neon-emerald shrink-0" />
                <span>{profile.phone}</span>
              </div>
            )}
            <div className="flex items-center gap-3 px-4 py-2.5 rounded border border-white/10 bg-white/5 font-mono text-xs text-gray-400">
              <MapPin size={14} className="text-yellow-400 shrink-0" />
              <span>{profile.location}</span>
            </div>
            <a
              href={CV_PATH}
              download="Sanjeewa Liyanage CV.pdf"
              className="flex items-center gap-3 px-4 py-2.5 rounded border border-neon-cyan/40 bg-neon-cyan/10 hover:border-neon-cyan hover:bg-neon-cyan/20 hover:shadow-[0_0_18px_rgba(0,243,255,0.35)] transition-all group font-mono text-xs text-neon-cyan hover:text-white"
            >
              <Download size={14} className="shrink-0 group-hover:translate-y-0.5 transition-transform" />
              <span className="tracking-[0.15em]">DOWNLOAD CV</span>
              <span className="ml-auto text-[10px] text-neon-cyan/60 group-hover:text-white/70">PDF</span>
            </a>
          </div>
        </div>

        {/* ── RIGHT: Info Panel ── */}
        <div className="space-y-8">
          {/* Name & Title */}
          <div>
            <div className="text-xs font-mono text-neon-cyan/60 tracking-[0.3em] mb-2 uppercase">
              &gt; sys.identify()
            </div>
            <h3 className="text-4xl md:text-5xl font-black tracking-tighter text-white mb-2 drop-shadow-[0_0_20px_rgba(0,243,255,0.3)]">
              {profile.name}
            </h3>
            <p className="text-lg font-mono text-neon-emerald">
              <TypingText text={`> ${profile.title}`} speed={40} />
            </p>
          </div>

          {/* About */}
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="h-px flex-1 bg-gradient-to-r from-neon-cyan/50 to-transparent" />
              <span className="text-xs font-mono text-neon-cyan/60 tracking-widest">ABOUT</span>
              <div className="h-px flex-1 bg-gradient-to-l from-neon-cyan/50 to-transparent" />
            </div>
            <p className="text-sm text-gray-300 leading-relaxed font-mono bg-white/3 border border-white/5 rounded-lg p-4">
              {profile.about}
            </p>
          </div>

          {/* Education */}
          {education.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px flex-1 bg-gradient-to-r from-neon-cyan/50 to-transparent" />
                <span className="text-xs font-mono text-neon-cyan/60 tracking-widest">EDUCATION</span>
                <div className="h-px flex-1 bg-gradient-to-l from-neon-cyan/50 to-transparent" />
              </div>
              <div className="space-y-3">
                {education.map((edu) => (
                  <div
                    key={edu.id}
                    className="flex items-center gap-4 p-3 rounded-lg border border-white/5 bg-white/3 hover:bg-white/5 transition-colors group"
                    style={{ borderLeftColor: edu.color, borderLeftWidth: 2 }}
                  >
                    {/* Color dot */}
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: edu.color, boxShadow: `0 0 8px ${edu.color}` }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white font-semibold truncate">{edu.institution}</p>
                      {edu.areaOfStudy && <p className="text-xs text-neon-cyan/80 font-mono truncate mb-1">{edu.areaOfStudy}</p>}
                      <p className="text-xs text-gray-500 font-mono">{edu.year}</p>
                    </div>
                    <span
                      className="text-[10px] font-mono px-2 py-0.5 rounded border shrink-0"
                      style={{ color: edu.color, borderColor: `${edu.color}55`, backgroundColor: `${edu.color}11` }}
                    >
                      {edu.type}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Corner accent lines */}
      <div className="absolute top-0 left-0 w-16 h-16 border-t-2 border-l-2 border-neon-cyan/40 rounded-tl-xl pointer-events-none z-20" />
      <div className="absolute bottom-0 right-0 w-16 h-16 border-b-2 border-r-2 border-neon-cyan/40 rounded-br-xl pointer-events-none z-20" />
    </div>
  );
}
