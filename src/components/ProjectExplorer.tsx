'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Terminal, Play, GitBranch, ExternalLink, X } from 'lucide-react';
import clsx from 'clsx';

export default function ProjectExplorer({ projects }: { projects: any[] }) {
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [isFetching, setIsFetching] = useState(false);

  const handleSelect = (project: any) => {
    setIsFetching(true);
    setSelectedProject(project);
    // Simulate network latency
    setTimeout(() => {
      setIsFetching(false);
    }, 600);
  };

  return (
    <div className="flex flex-col md:flex-row gap-4 h-[600px]">
      {/* Endpoint List */}
      <div className="w-full md:w-1/3 glass-panel overflow-y-auto p-4 flex flex-col gap-2">
        <div className="text-xs font-mono text-gray-500 mb-2 border-b border-white/10 pb-2">AVAILABLE_ENDPOINTS</div>
        {projects.map(project => (
          <button
            key={project.id}
            onClick={() => handleSelect(project)}
            className={clsx(
              "flex items-center gap-2 p-2 rounded text-left font-mono text-sm transition-colors",
              selectedProject?.id === project.id 
                ? "bg-white/10 border border-neon-cyan/50 text-neon-cyan shadow-[inset_2px_0_0_#00f3ff]" 
                : "hover:bg-white/5 border border-transparent text-gray-300"
            )}
          >
            <span className={clsx("text-xs px-1.5 py-0.5 rounded", project.method === 'GET' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-blue-500/20 text-blue-400')}>
              {project.method || 'GET'}
            </span>
            <span className="truncate">{project.endpoint || `/api/v1/projects/${project.id}`}</span>
          </button>
        ))}
      </div>

      {/* Response / Details Panel */}
      <div className="w-full md:w-2/3 glass-panel relative overflow-hidden flex flex-col">
        {selectedProject ? (
          <>
            <div className="flex items-center justify-between p-3 border-b border-white/10 bg-black/40 font-mono text-sm">
              <div className="flex items-center gap-3">
                <Terminal size={14} className="text-gray-400" />
                <span className="text-gray-300">HTTP/1.1 200 OK</span>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-neon-emerald text-xs">24ms</span>
                <span className="text-neon-emerald text-xs">1.2kb</span>
                <button onClick={() => setSelectedProject(null)} className="text-gray-500 hover:text-white transition-colors">
                  <X size={16} />
                </button>
              </div>
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto font-mono text-sm text-gray-300 relative">
              <AnimatePresence mode="wait">
                {isFetching ? (
                  <motion.div
                    key="loading"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 flex flex-col items-center justify-center text-neon-cyan"
                  >
                    <div className="w-6 h-6 border-2 border-neon-cyan border-t-transparent rounded-full animate-spin mb-4" />
                    FETCHING_PAYLOAD...
                  </motion.div>
                ) : (
                  <motion.div
                    key="content"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <div>
                      <span className="text-pink-400">const</span> response <span className="text-blue-400">=</span> {'{'}
                    </div>
                    
                    <div className="pl-4 space-y-2">
                      <div>
                        <span className="text-yellow-200">"id"</span>: <span className="text-emerald-300">"{selectedProject.id}"</span>,
                      </div>
                      <div>
                        <span className="text-yellow-200">"title"</span>: <span className="text-emerald-300">"{selectedProject.title}"</span>,
                      </div>
                      <div>
                        <span className="text-yellow-200">"description"</span>: <span className="text-emerald-300">"{selectedProject.description}"</span>,
                      </div>
                      <div>
                        <span className="text-yellow-200">"architecture"</span>: <span className="text-emerald-300">"{selectedProject.architecture}"</span>,
                      </div>
                      <div>
                        <span className="text-yellow-200">"techStack"</span>: [
                        <div className="pl-4 text-emerald-300">
                          {selectedProject.techStack.map((tech: string, i: number) => (
                            <div key={tech}>"{tech}"{i < selectedProject.techStack.length - 1 ? ',' : ''}</div>
                          ))}
                        </div>
                        ],
                      </div>
                    </div>
                    
                    <div>{'}'};</div>

                    {/* Action Buttons */}
                    <div className="flex gap-4 pt-6 border-t border-white/5 mt-6 font-sans">
                      {selectedProject.githubUrl && (
                        <a href={selectedProject.githubUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-4 py-2 rounded bg-white/5 hover:bg-white/10 transition-colors text-white border border-white/10">
                          <GitBranch size={16} /> Repository
                        </a>
                      )}
                      {selectedProject.demoUrl && (
                        <a href={selectedProject.demoUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-4 py-2 rounded bg-neon-cyan/10 hover:bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30 transition-colors">
                          <ExternalLink size={16} /> Live Demo
                        </a>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-500 font-mono text-sm opacity-50">
            <Play size={32} className="mb-4" />
            SELECT AN ENDPOINT TO INITIATE REQUEST
          </div>
        )}
      </div>
    </div>
  );
}
