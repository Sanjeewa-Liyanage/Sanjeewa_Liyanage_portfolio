'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal, X, Save, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function AdminOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const [passkey, setPasskey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');

  const [portfolioData, setPortfolioData] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen && isAuthenticated && !portfolioData) {
      fetch('/api/portfolio')
        .then(res => res.json())
        .then(data => setPortfolioData(data))
        .catch(err => console.error(err));
    }
  }, [isOpen, isAuthenticated, portfolioData]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passkey === 'sudo' || passkey === process.env.NEXT_PUBLIC_ADMIN_PASSKEY) {
      setIsAuthenticated(true);
      setAuthError('');
    } else {
      setAuthError('ACCESS_DENIED: Invalid Passkey');
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${passkey}`
        },
        body: JSON.stringify(portfolioData)
      });

      if (res.ok) {
        alert('SYSTEM UPDATED');
        router.refresh();
      } else {
        alert('UPDATE FAILED');
      }
    } catch (error) {
      console.error(error);
      alert('UPDATE FAILED');
    }
    setIsSaving(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            className="w-full max-w-4xl max-h-[90vh] glass-panel bg-[#0a0a0a] border-neon-cyan/50 flex flex-col shadow-[0_0_30px_rgba(0,243,255,0.15)]"
          >
            <div className="flex items-center justify-between p-4 border-b border-white/10">
              <div className="flex items-center gap-2 text-neon-cyan font-mono text-sm">
                <Terminal size={16} />
                <span>ROOT_ACCESS_TERMINAL</span>
              </div>
              <button onClick={() => setIsOpen(false)} className="text-gray-500 hover:text-white">
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 font-mono text-sm">
              {!isAuthenticated ? (
                <form onSubmit={handleLogin} className="max-w-md mx-auto mt-20 space-y-6">
                  <div className="text-center text-gray-400 mb-8">
                    AUTHENTICATION REQUIRED TO MODIFY SYSTEM ARCHITECTURE
                  </div>
                  <div>
                    <input
                      type="password"
                      autoFocus
                      placeholder="Enter Root Passkey"
                      className="w-full bg-black/50 border border-white/10 rounded px-4 py-3 text-white text-center tracking-widest focus:outline-none focus:border-neon-cyan transition-colors"
                      value={passkey}
                      onChange={e => setPasskey(e.target.value)}
                    />
                    {authError && <div className="text-red-500 mt-2 text-center text-xs">{authError}</div>}
                  </div>
                  <button type="submit" className="w-full py-3 bg-neon-cyan/10 text-neon-cyan border border-neon-cyan/30 rounded hover:bg-neon-cyan/20 transition-colors">
                    AUTHENTICATE
                  </button>
                </form>
              ) : (
                <div className="space-y-8">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-neon-emerald">JSON_DATA_EDITOR</h3>
                    <button
                      onClick={handleSave}
                      disabled={isSaving}
                      className="flex items-center gap-2 px-4 py-2 bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/50 rounded hover:bg-neon-cyan/30 transition-colors disabled:opacity-50"
                    >
                      <Save size={16} />
                      {isSaving ? 'SAVING...' : 'COMMIT CHANGES'}
                    </button>
                  </div>

                  {portfolioData && (
                    <div className="space-y-8">
                      {/* Projects Editor */}
                      <div>
                        <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                          <h4 className="text-white">/projects</h4>
                          <button
                            onClick={() => {
                              const newProj = { id: `p${Date.now()}`, title: 'New Project', description: '', architecture: '', techStack: [], githubUrl: '', method: 'GET', endpoint: '/api/v1/new' };
                              setPortfolioData({ ...portfolioData, projects: [...portfolioData.projects, newProj] });
                            }}
                            className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                          >
                            <Plus size={14} /> ADD_PROJECT
                          </button>
                        </div>
                        <div className="space-y-4">
                          {portfolioData.projects.map((proj: any, index: number) => (
                            <div key={proj.id} className="p-4 border border-white/5 bg-white/5 rounded relative group">
                              <button
                                onClick={() => {
                                  const newProjects = portfolioData.projects.filter((_: any, i: number) => i !== index);
                                  setPortfolioData({ ...portfolioData, projects: newProjects });
                                }}
                                className="absolute top-4 right-4 text-red-500/50 hover:text-red-500 transition-colors"
                              >
                                <Trash2 size={16} />
                              </button>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Title</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={proj.title}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].title = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Endpoint</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={proj.endpoint}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].endpoint = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-xs text-gray-500 mb-1">Description</label>
                                  <textarea
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none h-16 resize-none"
                                    value={proj.description}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].description = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-xs text-gray-500 mb-1">Architecture</label>
                                  <textarea
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none h-12 resize-none"
                                    value={proj.architecture || ''}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].architecture = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-xs text-gray-500 mb-1">Tech Stack (comma separated)</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={proj.techStack ? proj.techStack.join(', ') : ''}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].techStack = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">GitHub URL</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={proj.githubUrl || ''}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].githubUrl = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Demo URL</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={proj.demoUrl || ''}
                                    onChange={e => {
                                      const newProjs = [...portfolioData.projects];
                                      newProjs[index].demoUrl = e.target.value;
                                      setPortfolioData({ ...portfolioData, projects: newProjs });
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Skills Editor */}
                      <div>
                        <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2 mt-12">
                          <h4 className="text-white">/skills</h4>
                          <button
                            onClick={() => {
                              const newSkill = { id: `s${Date.now()}`, name: 'New Skill', category: 'Frontend', status: 'HEALTHY', metrics: 'Usage: Low' };
                              setPortfolioData({ ...portfolioData, skills: [...portfolioData.skills, newSkill] });
                            }}
                            className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                          >
                            <Plus size={14} /> ADD_SKILL
                          </button>
                        </div>
                        <div className="space-y-4">
                          {portfolioData.skills.map((skill: any, index: number) => (
                            <div key={skill.id} className="p-4 border border-white/5 bg-white/5 rounded relative group">
                              <button
                                onClick={() => {
                                  const newSkills = portfolioData.skills.filter((_: any, i: number) => i !== index);
                                  setPortfolioData({ ...portfolioData, skills: newSkills });
                                }}
                                className="absolute top-4 right-4 text-red-500/50 hover:text-red-500 transition-colors"
                              >
                                <Trash2 size={16} />
                              </button>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Name</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={skill.name}
                                    onChange={e => {
                                      const newSkills = [...portfolioData.skills];
                                      newSkills[index].name = e.target.value;
                                      setPortfolioData({ ...portfolioData, skills: newSkills });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Category</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={skill.category}
                                    onChange={e => {
                                      const newSkills = [...portfolioData.skills];
                                      newSkills[index].category = e.target.value;
                                      setPortfolioData({ ...portfolioData, skills: newSkills });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Status</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={skill.status}
                                    onChange={e => {
                                      const newSkills = [...portfolioData.skills];
                                      newSkills[index].status = e.target.value;
                                      setPortfolioData({ ...portfolioData, skills: newSkills });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Metrics</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={skill.metrics}
                                    onChange={e => {
                                      const newSkills = [...portfolioData.skills];
                                      newSkills[index].metrics = e.target.value;
                                      setPortfolioData({ ...portfolioData, skills: newSkills });
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Experience Editor */}
                      <div>
                        <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2 mt-12">
                          <h4 className="text-white">/experience</h4>
                          <button
                            onClick={() => {
                              const newExp = { id: `e${Date.now()}`, timestamp: 'Present', organization: 'New Org', role: 'Role', breakdown: [] };
                              setPortfolioData({ ...portfolioData, experience: [...portfolioData.experience, newExp] });
                            }}
                            className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                          >
                            <Plus size={14} /> ADD_EXPERIENCE
                          </button>
                        </div>
                        <div className="space-y-4">
                          {portfolioData.experience.map((exp: any, index: number) => (
                            <div key={exp.id} className="p-4 border border-white/5 bg-white/5 rounded relative group">
                              <button
                                onClick={() => {
                                  const newExp = portfolioData.experience.filter((_: any, i: number) => i !== index);
                                  setPortfolioData({ ...portfolioData, experience: newExp });
                                }}
                                className="absolute top-4 right-4 text-red-500/50 hover:text-red-500 transition-colors"
                              >
                                <Trash2 size={16} />
                              </button>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Organization</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={exp.organization}
                                    onChange={e => {
                                      const newExp = [...portfolioData.experience];
                                      newExp[index].organization = e.target.value;
                                      setPortfolioData({ ...portfolioData, experience: newExp });
                                    }}
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-gray-500 mb-1">Role</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={exp.role}
                                    onChange={e => {
                                      const newExp = [...portfolioData.experience];
                                      newExp[index].role = e.target.value;
                                      setPortfolioData({ ...portfolioData, experience: newExp });
                                    }}
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-xs text-gray-500 mb-1">Timestamp</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={exp.timestamp}
                                    onChange={e => {
                                      const newExp = [...portfolioData.experience];
                                      newExp[index].timestamp = e.target.value;
                                      setPortfolioData({ ...portfolioData, experience: newExp });
                                    }}
                                  />
                                </div>
                                <div className="col-span-2">
                                  <label className="block text-xs text-gray-500 mb-1">Breakdown (One bullet per line)</label>
                                  <textarea
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none h-24 resize-none"
                                    value={exp.breakdown.join('\n')}
                                    onChange={e => {
                                      const newExp = [...portfolioData.experience];
                                      newExp[index].breakdown = e.target.value.split('\n');
                                      setPortfolioData({ ...portfolioData, experience: newExp });
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
