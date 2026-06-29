/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Airport, Plane, CoPilotComment } from '../types';
import { Radio, Send, Activity, HelpCircle, ArrowRight, PlaneTakeoff, ShieldAlert } from 'lucide-react';

interface CoPilotChatProps {
  plane: Plane;
  origin: Airport;
  destination: Airport;
  altitude: number;
  speed: number;
  progress: number;
  currentLocationName: string;
  weather: string;
  comments: CoPilotComment[];
  onAddComment: (comment: CoPilotComment) => void;
  radioSpeechEnabled?: boolean;
  onToggleRadioSpeech?: () => void;
}

export const CoPilotChat: React.FC<CoPilotChatProps> = ({
  plane,
  origin,
  destination,
  altitude,
  speed,
  progress,
  currentLocationName,
  weather,
  comments,
  onAddComment,
  radioSpeechEnabled = false,
  onToggleRadioSpeech
}) => {
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to lowest message channel
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments]);

  const sendPromptQuery = async (msg: string) => {
    if (!msg.trim()) return;
    setLoading(true);
    
    // Add user question to timeline immediately
    const userMsgId = Math.random().toString();
    onAddComment({
      id: userMsgId,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      speaker: 'system', // representing user entry in ATC logs
      message: msg
    });

    try {
      // Post request to full stack server
      const response = await fetch('/api/copilot/comment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          plane: plane.name,
          origin: origin.code,
          destination: destination.code,
          altitude,
          speed,
          progress,
          currentLocationName,
          weather,
          userMessage: msg,
          history: comments.slice(-8) // grab last few statements for conversational memory!
        })
      });

      const data = await response.json();
      if (data.success) {
        onAddComment({
          id: Math.random().toString(),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          speaker: data.speaker || 'copilot',
          message: data.message
        });
      } else {
        throw new Error(data.message || 'Failure loading commentary');
      }
    } catch (err: any) {
      console.log('Co-pilot backend connection using local transmitter fallback:', err.message || err);
      onAddComment({
        id: Math.random().toString(),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        speaker: 'copilot',
        message: `Radio interference experienced: "Sorry Cap, couldn't quite copy that communication. Let's monitor our altitude of ${altitude} ft."`
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;
    const msg = inputValue;
    setInputValue('');
    sendPromptQuery(msg);
  };

  // Pre-configured emergency or descriptive queries
  const quickQuestions = [
    { label: 'HOW TO LAND', prompt: 'Provide step-by-step instructions on how to approach and safety land the aircraft on the runway.' },
    { label: 'POSITION REPORT', prompt: `Tell me a fun regional geographical or historical fact about the coordinates we are flying over right now, which is ${currentLocationName} while flying from ${origin.code} to ${destination.code}.` },
    { label: 'PREFLIGHT CHECKLIST', prompt: 'Tell me the essential take-off checklists and flap settings for this plane.' }
  ];

  return (
    <div id="atc-chat-terminal" className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm flex flex-col h-[400px] shadow-2xl overflow-hidden font-mono">
      
      {/* HEADER RADIO BEACON */}
      <div className="bg-slate-950 border-b border-white/10 p-3.5 flex items-center justify-between select-none">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
          <span className="text-[10px] font-bold uppercase text-slate-200 tracking-[0.15em] flex items-center gap-2 leading-none">
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            ATC / CO-PILOT RADIO (118.90 MHZ)
          </span>
        </div>
        {onToggleRadioSpeech ? (
          <button
            id="radio-voice-toggle"
            onClick={onToggleRadioSpeech}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-sm border uppercase font-mono text-[9px] font-semibold transition tracking-wider ${
              radioSpeechEnabled 
                ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.2)]' 
                : 'bg-slate-900 border-white/5 text-slate-500 hover:border-white/15'
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${radioSpeechEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`}></span>
            {radioSpeechEnabled ? '🎙️ Radio Audio ON' : '🎙️ Radio Audio OFF'}
          </button>
        ) : (
          <div className="text-[9px] text-slate-500 font-mono tracking-wider uppercase">
            SQ: AUTO | COM1
          </div>
        )}
      </div>

      {/* TIMELINE COMMENTARY STREAMS */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 min-h-0 bg-slate-950/20">
        {comments.map((cmt) => (
          <div
            key={cmt.id}
            className={`flex flex-col max-w-[85%] rounded-sm p-3 text-xs text-left border ${
              cmt.speaker === 'system'
                ? 'self-end bg-slate-900/60 border-white/10 text-slate-100 rounded-tr-none'
                : cmt.speaker === 'atc'
                ? 'self-start bg-amber-950/15 border-amber-900/30 text-amber-300 rounded-tl-none'
                : 'self-start bg-emerald-950/5 border-emerald-500/20 text-slate-200 rounded-tl-none'
            }`}
          >
            <div className="flex items-center gap-1.5 mb-1.5 text-[8px] font-bold tracking-widest uppercase">
              <span className={cmt.speaker === 'system' ? 'text-blue-400' : cmt.speaker === 'atc' ? 'text-amber-400' : 'text-emerald-400'}>
                {cmt.speaker === 'system' ? 'CAPTAIN (YOU)' : cmt.speaker === 'atc' ? 'ATC CENTER' : `${plane.name.toUpperCase()} FIRST OFFICER`}
              </span>
              <span className="text-slate-500 font-normal">{cmt.timestamp}</span>
            </div>
            <p className="leading-relaxed font-sans">{cmt.message}</p>
          </div>
        ))}
        {loading && (
          <div className="self-start bg-slate-900/60 border border-white/5 rounded-sm rounded-tl-none p-3 max-w-[80%] flex items-center gap-2 text-xs text-emerald-400 font-mono">
            <Activity className="w-3.5 h-3.5 animate-pulse text-emerald-400" />
            <span className="uppercase tracking-widest text-[9px]">buffering transmission...</span>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* QUICK SUGGESTIONS BARS */}
      <div className="px-3 py-1.5 bg-slate-950 border-t border-white/5 flex gap-1.5 overflow-x-auto scrollbar-none select-none">
        {quickQuestions.map((q, idx) => (
          <button
            key={`quick-q-${idx}`}
            onClick={() => sendPromptQuery(q.prompt)}
            disabled={loading}
            className="whitespace-nowrap bg-slate-900 hover:bg-slate-800 border border-white/10 text-[9px] text-slate-400 px-2.5 py-1.5 rounded-sm transition disabled:opacity-50 font-mono uppercase tracking-wider"
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* CHAT INPUT BAR */}
      <form onSubmit={handleSubmit} className="p-3 bg-slate-950 border-t border-white/10 flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="ENTER RADIO COMMAND MESSAGE..."
          disabled={loading}
          className="flex-1 bg-slate-900 border border-white/10 rounded-sm px-3.5 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-emerald-500 font-mono tracking-wide placeholder:text-slate-600 uppercase disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={loading || !inputValue.trim()}
          className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-sm transition disabled:opacity-40"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>

    </div>
  );
};
