'use client';

import { useState } from 'react';
import { Send, Terminal } from 'lucide-react';
import clsx from 'clsx';

export default function ApiTester({ profile }: { profile: any }) {
  const [payload, setPayload] = useState({
    sender: '',
    email: '',
    message: ''
  });
  const [status, setStatus] = useState<'IDLE' | 'SENDING' | 'SUCCESS' | 'ERROR'>('IDLE');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('SENDING');
    
    // Simulate network latency
    setTimeout(() => {
      setStatus('SUCCESS');
      setPayload({ sender: '', email: '', message: '' });
      
      setTimeout(() => setStatus('IDLE'), 3000);
    }, 1200);
  };

  return (
    <div className="flex flex-col md:flex-row gap-4">
      {/* Request Form */}
      <div className="w-full md:w-1/2 glass-panel p-6 relative overflow-hidden">
        <div className="flex items-center justify-between text-xs font-mono text-gray-500 mb-6 pb-2 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400">POST</span>
            <span>/api/v1/contact/send</span>
          </div>
          <div className="flex gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500/50" />
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-500/50" />
            <span className="w-2.5 h-2.5 rounded-full bg-green-500/50" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 font-mono text-sm relative z-10">
          <div>
            <label className="block text-gray-400 mb-1">"sender_name":</label>
            <input 
              required
              type="text"
              className="w-full bg-black/50 border border-white/10 rounded px-3 py-2 text-emerald-300 focus:outline-none focus:border-neon-cyan transition-colors placeholder-white/20"
              placeholder='"John Doe"'
              value={payload.sender}
              onChange={e => setPayload({...payload, sender: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-gray-400 mb-1">"reply_to":</label>
            <input 
              required
              type="email"
              className="w-full bg-black/50 border border-white/10 rounded px-3 py-2 text-emerald-300 focus:outline-none focus:border-neon-cyan transition-colors placeholder-white/20"
              placeholder='"john@example.com"'
              value={payload.email}
              onChange={e => setPayload({...payload, email: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-gray-400 mb-1">"payload":</label>
            <textarea 
              required
              rows={4}
              className="w-full bg-black/50 border border-white/10 rounded px-3 py-2 text-emerald-300 focus:outline-none focus:border-neon-cyan transition-colors placeholder-white/20 resize-none"
              placeholder='"Your message here..."'
              value={payload.message}
              onChange={e => setPayload({...payload, message: e.target.value})}
            />
          </div>
          
          <button 
            type="submit"
            disabled={status === 'SENDING'}
            className="w-full flex items-center justify-center gap-2 bg-neon-cyan/10 hover:bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30 rounded px-4 py-3 transition-colors disabled:opacity-50 mt-4"
          >
            {status === 'SENDING' ? (
              <div className="w-4 h-4 border-2 border-neon-cyan border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send size={16} />
            )}
            {status === 'SENDING' ? 'TRANSMITTING...' : 'EXECUTE REQUEST'}
          </button>
        </form>
      </div>

      {/* Response View */}
      <div className="w-full md:w-1/2 glass-panel p-6 font-mono text-sm">
        <div className="flex items-center gap-2 text-gray-500 mb-6 pb-2 border-b border-white/10">
          <Terminal size={14} />
          <span>RESPONSE_CONSOLE</span>
        </div>
        
        {status === 'IDLE' && (
          <div className="text-gray-500">
            &gt; Waiting for payload...<br/>
            &gt; Direct email: <a href={`mailto:${profile.email}`} className="text-neon-cyan hover:underline">{profile.email}</a>
          </div>
        )}
        
        {status === 'SENDING' && (
          <div className="text-neon-amber animate-pulse">
            &gt; POST /api/v1/contact/send<br/>
            &gt; Content-Type: application/json<br/>
            &gt; Establishing connection...<br/>
            &gt; Transferring payload...
          </div>
        )}
        
        {status === 'SUCCESS' && (
          <div className="text-emerald-400">
            &gt; HTTP/1.1 200 OK<br/>
            &gt; Date: {new Date().toUTCString()}<br/>
            &gt; Content-Type: application/json<br/>
            <br/>
            {'{'}<br/>
            &nbsp;&nbsp;"status": "success",<br/>
            &nbsp;&nbsp;"message": "Payload delivered to inbox."<br/>
            {'}'}
          </div>
        )}
      </div>
    </div>
  );
}
