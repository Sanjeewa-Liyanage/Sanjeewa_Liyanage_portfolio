'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal, X, Save, Plus, Trash2, Upload, Download } from 'lucide-react';
import { useRouter } from 'next/navigation';
import portfolioDataJson from '../../data/portfolio.json';
import LandmarkEditor from './LandmarkEditor';
import CompanyBuildingEditor from './CompanyBuildingEditor';

export default function AdminOverlay() {
  const [isOpen, setIsOpen] = useState(false);
  const [passkey, setPasskey] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');

  const [portfolioData, setPortfolioData] = useState<any>(portfolioDataJson);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'projects' | 'skills' | 'experience'>('profile');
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
                <div className="space-y-6">
                  <div className="flex justify-between items-center mb-2">
                    <h3 className="text-neon-emerald">JSON_DATA_EDITOR</h3>
                    <div className="flex gap-2">
                      <input
                        type="file"
                        accept=".json"
                        id="json-upload"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (e) => {
                              try {
                                const json = JSON.parse(e.target?.result as string);
                                setPortfolioData(json);
                              } catch (err) {
                                alert('Invalid JSON file');
                              }
                            };
                            reader.readAsText(file);
                          }
                        }}
                      />
                      <button
                        onClick={() => document.getElementById('json-upload')?.click()}
                        className="flex items-center gap-2 px-4 py-2 bg-neon-cyan/10 text-neon-cyan border border-neon-cyan/50 rounded hover:bg-neon-cyan/20 transition-colors"
                      >
                        <Upload size={16} />
                        UPLOAD JSON
                      </button>
                      <button
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(portfolioData, null, 2)], { type: 'application/json' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'portfolio.json';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-neon-cyan/10 text-neon-cyan border border-neon-cyan/50 rounded hover:bg-neon-cyan/20 transition-colors"
                      >
                        <Download size={16} />
                        DOWNLOAD JSON
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="flex items-center gap-2 px-4 py-2 bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/50 rounded hover:bg-neon-cyan/30 transition-colors disabled:opacity-50"
                      >
                        <Save size={16} />
                        {isSaving ? 'SAVING...' : 'COMMIT CHANGES'}
                      </button>
                    </div>
                  </div>

                  {portfolioData && (
                    <>
                      <div className="flex border-b border-white/10 mb-6 overflow-x-auto">
                        <button 
                          className={`px-4 py-2 transition-colors whitespace-nowrap ${activeTab === 'profile' ? 'border-b-2 border-neon-cyan text-neon-cyan' : 'text-gray-500 hover:text-white border-b-2 border-transparent'}`}
                          onClick={() => setActiveTab('profile')}
                        >
                          /profile
                        </button>
                        <button 
                          className={`px-4 py-2 transition-colors whitespace-nowrap ${activeTab === 'projects' ? 'border-b-2 border-neon-cyan text-neon-cyan' : 'text-gray-500 hover:text-white border-b-2 border-transparent'}`}
                          onClick={() => setActiveTab('projects')}
                        >
                          /projects
                        </button>
                        <button 
                          className={`px-4 py-2 transition-colors whitespace-nowrap ${activeTab === 'skills' ? 'border-b-2 border-neon-cyan text-neon-cyan' : 'text-gray-500 hover:text-white border-b-2 border-transparent'}`}
                          onClick={() => setActiveTab('skills')}
                        >
                          /skills
                        </button>
                        <button 
                          className={`px-4 py-2 transition-colors whitespace-nowrap ${activeTab === 'experience' ? 'border-b-2 border-neon-cyan text-neon-cyan' : 'text-gray-500 hover:text-white border-b-2 border-transparent'}`}
                          onClick={() => setActiveTab('experience')}
                        >
                          /experience
                        </button>
                      </div>

                      <div className="space-y-8">
                        {/* Profile Editor */}
                        {activeTab === 'profile' && portfolioData.profile && (
                          <div className="space-y-6">
                            <div className="grid grid-cols-2 gap-4">
                              {[['Name','name'],['Title','title'],['Location','location'],['Email','email'],['Phone','phone'],['GitHub','github'],['LinkedIn','linkedin']].map(([label, field]) => (
                                <div key={field} className={field === 'github' || field === 'linkedin' ? 'col-span-2' : ''}>
                                  <label className="block text-xs text-gray-500 mb-1">{label}</label>
                                  <input
                                    className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                    value={portfolioData.profile[field] || ''}
                                    onChange={e => setPortfolioData({ ...portfolioData, profile: { ...portfolioData.profile, [field]: e.target.value } })}
                                  />
                                </div>
                              ))}
                              <div className="col-span-2">
                                <label className="block text-xs text-gray-500 mb-1">About</label>
                                <textarea
                                  className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none h-20 resize-none"
                                  value={portfolioData.profile.about || ''}
                                  onChange={e => setPortfolioData({ ...portfolioData, profile: { ...portfolioData.profile, about: e.target.value } })}
                                />
                              </div>
                            </div>

                            {/* Education CRUD */}
                            <div>
                              <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-2">
                                <span className="text-xs text-gray-400">Education</span>
                                <button
                                  onClick={() => {
                                    const newEdu = { id: `edu${Date.now()}`, institution: 'New Institution', type: 'SCHOOL', color: '#00f3ff', year: '2024' };
                                    const updated = { ...portfolioData, profile: { ...portfolioData.profile, education: [newEdu, ...(portfolioData.profile.education || [])] } };
                                    setPortfolioData(updated);
                                  }}
                                  className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs"
                                >
                                  <Plus size={14} /> ADD_EDUCATION
                                </button>
                              </div>
                              <div className="space-y-3">
                                {(portfolioData.profile.education || []).map((edu: any, ei: number) => (
                                  <div key={edu.id} className="p-3 border border-white/5 bg-white/5 rounded relative">
                                    <button
                                      onClick={() => {
                                        const newEdu = (portfolioData.profile.education || []).filter((_: any, i: number) => i !== ei);
                                        setPortfolioData({ ...portfolioData, profile: { ...portfolioData.profile, education: newEdu } });
                                      }}
                                      className="absolute top-3 right-3 text-red-500/50 hover:text-red-500"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                    <div className="grid grid-cols-2 gap-3 pr-8">
                                      <div className="col-span-2">
                                        <label className="block text-xs text-gray-500 mb-1">Institution</label>
                                        <input className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none" value={edu.institution}
                                          onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],institution:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }} />
                                      </div>
                                      <div className="col-span-2">
                                        <label className="block text-xs text-gray-500 mb-1">Area of Study (Degree/Diploma)</label>
                                        <input className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none" value={edu.areaOfStudy || ''} placeholder="e.g. B.Sc. in Computer Science"
                                          onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],areaOfStudy:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }} />
                                      </div>
                                      <div>
                                        <label className="block text-xs text-gray-500 mb-1">Type</label>
                                        <select className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none" value={edu.type}
                                          onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],type:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }}>
                                          <option value="SCHOOL">SCHOOL</option>
                                          <option value="DIPLOMA">DIPLOMA</option>
                                          <option value="DEGREE">DEGREE</option>
                                          <option value="UNIVERSITY">UNIVERSITY</option>
                                          <option value="CERTIFICATE">CERTIFICATE</option>
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-xs text-gray-500 mb-1">Year</label>
                                        <input className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none" value={edu.year}
                                          onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],year:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }} />
                                      </div>
                                      <div>
                                        <label className="block text-xs text-gray-500 mb-1">Color</label>
                                        <div className="flex gap-2 items-center">
                                          <input type="color" className="w-8 h-7 rounded border border-white/10 bg-transparent cursor-pointer" value={edu.color}
                                            onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],color:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }} />
                                          <input className="flex-1 bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none" value={edu.color}
                                            onChange={e => { const arr = [...(portfolioData.profile.education||[])]; arr[ei]={...arr[ei],color:e.target.value}; setPortfolioData({...portfolioData,profile:{...portfolioData.profile,education:arr}}); }} />
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Projects Editor */}
                        {activeTab === 'projects' && (
                          <div>
                            <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                              <h4 className="text-white hidden">/projects</h4>
                              <button
                                onClick={() => {
                                  const newProj = { id: `p${Date.now()}`, title: 'New Project', description: '', architecture: '', techStack: [], githubUrl: '', method: 'GET', endpoint: '/api/v1/new', status: 'ongoing', type: 'project' };
                                  setPortfolioData({ ...portfolioData, projects: [newProj, ...portfolioData.projects] });
                                }}
                                className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs ml-auto"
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
                                    <div>
                                      <label className="block text-xs text-gray-500 mb-1">Status</label>
                                      <select
                                        className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                        value={proj.status || 'completed'}
                                        onChange={e => {
                                          const newProjs = [...portfolioData.projects];
                                          newProjs[index].status = e.target.value;
                                          setPortfolioData({ ...portfolioData, projects: newProjs });
                                        }}
                                      >
                                        <option value="completed">completed</option>
                                        <option value="ongoing">ongoing</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-xs text-gray-500 mb-1">Type</label>
                                      <select
                                        className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                        value={proj.type || 'project'}
                                        onChange={e => {
                                          const newProjs = [...portfolioData.projects];
                                          newProjs[index].type = e.target.value;
                                          setPortfolioData({ ...portfolioData, projects: newProjs });
                                        }}
                                      >
                                        <option value="project">project</option>
                                        <option value="research">research</option>
                                      </select>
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
                                          newProjs[index].techStack = e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean);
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
                                    <LandmarkEditor
                                      project={proj}
                                      onChange={landmark => {
                                        const newProjs = [...portfolioData.projects];
                                        const next = { ...newProjs[index] };
                                        delete next.landmark;
                                        newProjs[index] = landmark ? { ...next, landmark } : next;
                                        setPortfolioData({ ...portfolioData, projects: newProjs });
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Skills Editor */}
                        {activeTab === 'skills' && (
                          <div>
                            <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                              <h4 className="text-white hidden">/skills</h4>
                              <button
                                onClick={() => {
                                  const newSkill = { id: `s${Date.now()}`, name: 'New Skill', category: 'Frontend', level: 'Intermediate' };
                                  setPortfolioData({ ...portfolioData, skills: [newSkill, ...portfolioData.skills] });
                                }}
                                className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs ml-auto"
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
                                      <select
                                        className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                        value={skill.category}
                                        onChange={e => {
                                          const newSkills = [...portfolioData.skills];
                                          newSkills[index].category = e.target.value;
                                          setPortfolioData({ ...portfolioData, skills: newSkills });
                                        }}
                                      >
                                        <option value="Frontend">Frontend</option>
                                        <option value="Backend">Backend</option>
                                        <option value="Language">Language</option>
                                        <option value="Languages">Languages</option>
                                        <option value="Database">Database</option>
                                        <option value="BackendService">BackendService</option>
                                        <option value="DevOps">DevOps</option>
                                        <option value="Other">Other</option>
                                      </select>
                                    </div>
                                    <div className="col-span-2">
                                      <label className="block text-xs text-gray-500 mb-1">Level</label>
                                      <select
                                        className="w-full bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-xs focus:border-neon-cyan outline-none"
                                        value={skill.level || 'Intermediate'}
                                        onChange={e => {
                                          const newSkills = [...portfolioData.skills];
                                          newSkills[index].level = e.target.value;
                                          setPortfolioData({ ...portfolioData, skills: newSkills });
                                        }}
                                      >
                                        <option value="Poor">Poor</option>
                                        <option value="Intermediate">Intermediate</option>
                                        <option value="Excellent">Excellent</option>
                                        <option value="Expert">Expert</option>
                                      </select>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Experience Editor */}
                        {activeTab === 'experience' && (
                          <div>
                            <div className="flex items-center justify-between mb-4 border-b border-white/10 pb-2">
                              <h4 className="text-white hidden">/experience</h4>
                              <button
                                onClick={() => {
                                  const newExp = { id: `e${Date.now()}`, timestamp: 'Present', organization: 'New Org', role: 'Role', breakdown: [] };
                                  setPortfolioData({ ...portfolioData, experience: [newExp, ...portfolioData.experience] });
                                }}
                                className="text-emerald-400 hover:text-emerald-300 flex items-center gap-1 text-xs ml-auto"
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
                                    <CompanyBuildingEditor
                                      exp={exp}
                                      onChange={({ buildingType, buildingColor }) => {
                                        const newExp = [...portfolioData.experience];
                                        const next = { ...newExp[index] };
                                        delete next.buildingType;
                                        delete next.buildingColor;
                                        if (buildingType) next.buildingType = buildingType;
                                        if (buildingColor) next.buildingColor = buildingColor;
                                        newExp[index] = next;
                                        setPortfolioData({ ...portfolioData, experience: newExp });
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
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
