/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { Plane, WeatherType } from '../types';
import { Compass, Gauge, AlertCircle, RefreshCw, Anchor, Navigation } from 'lucide-react';

interface CockpitDashboardProps {
  plane: Plane;
  altitude: number;
  speed: number;
  pitch: number;
  roll: number;
  heading: number;
  verticalSpeed: number;
  fuelRemaining: number;
  throttle: number;
  flaps: number;
  gearDeployed: boolean;
  brakesApplied: boolean;
  onSetThrottle: (val: number) => void;
  onSetFlaps: (val: number) => void;
  onToggleGear: () => void;
  onToggleBrakes: () => void;
  weather: WeatherType;
  headingOffset?: number;
  lightsOn: boolean;
  onToggleLights: () => void;
  toiletUrgency: number;
  toiletOverFlowCounter?: number;
  onTakeToiletBreak: () => void;
  timeOfDay?: 'morning' | 'noon' | 'sunset' | 'night';
}

export const CockpitDashboard: React.FC<CockpitDashboardProps> = ({
  plane,
  altitude,
  speed,
  pitch,
  roll,
  heading,
  verticalSpeed,
  fuelRemaining,
  throttle,
  flaps,
  gearDeployed,
  brakesApplied,
  onSetThrottle,
  onSetFlaps,
  onToggleGear,
  onToggleBrakes,
  weather,
  headingOffset,
  lightsOn,
  onToggleLights,
  toiletUrgency,
  toiletOverFlowCounter = 0,
  onTakeToiletBreak,
  timeOfDay = 'noon'
}) => {
  const pfdRef = useRef<HTMLCanvasElement>(null);

  // Redraw the glass-cockpit Attitude Indicator on state ticks
  useEffect(() => {
    const canvas = pfdRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.45;

    ctx.clearRect(0, 0, w, h);

    // Draw bezel masking ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // 1. SKY AND LAND DIVIDER BACKGROUND
    // Offset center cy based on pitch (nose up pulls sky down, nose down pulls land up)
    const pitchOffset = pitch * 2.2; 
    const rollRad = (roll * Math.PI) / 180;

    ctx.translate(cx, cy);
    ctx.rotate(-rollRad);

    // Sky top
    ctx.fillStyle = '#1d4ed8'; // glass cobalt blue
    ctx.fillRect(-w, -h * 2 + pitchOffset, w * 2, h * 2 - pitchOffset);

    // Land ground bottom
    ctx.fillStyle = '#78350f'; // rich brown soil
    ctx.fillRect(-w, pitchOffset, w * 2, h * 2 - pitchOffset);

    // Ground horizon dividers line
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, pitchOffset);
    ctx.lineTo(r * 1.5, pitchOffset);
    ctx.stroke();

    // 2. PITCH LADDER BARS (e.g., -15, -10, -5, +5, +10, +15 degrees markers)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.font = '8px monospace';
    ctx.lineWidth = 1.2;

    const pitchTicks = [-20, -15, -10, -5, 5, 10, 15, 20];
    pitchTicks.forEach(tick => {
      const yPos = -tick * 2.2 + pitchOffset;
      if (yPos > -r && yPos < r) {
        ctx.beginPath();
        ctx.moveTo(-15, yPos);
        ctx.lineTo(15, yPos);
        ctx.stroke();

        ctx.fillText(`${tick}°`, 20, yPos + 3);
        ctx.fillText(`${tick}°`, -35, yPos + 3);
      }
    });

    ctx.restore();

    // 3. SECURE STATIONARY AIRCRAFT RETICLE ICON OVERLAY (representing plane)
    ctx.strokeStyle = '#f59e0b'; // glowing amber
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    // Left stationary wing
    ctx.moveTo(cx - r * 0.5, cy);
    ctx.lineTo(cx - r * 0.18, cy);
    ctx.lineTo(cx - r * 0.08, cy + 6);
    // Center point marker dot
    ctx.moveTo(cx, cy - 1);
    ctx.arc(cx, cy, 1.5, 0, Math.PI * 2);
    // Right stationary wing
    ctx.moveTo(cx + r * 0.5, cy);
    ctx.lineTo(cx + r * 0.18, cy);
    ctx.lineTo(cx + r * 0.08, cy + 6);
    ctx.stroke();

    // Top roll dial markings
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, Math.PI, Math.PI * 2);
    ctx.stroke();

    // 4. BEZEL HOOD GLASS CONTAINER RING
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Digital readout tags
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.fillRect(cx - 30, cy + r - 15, 60, 12);
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(heading)}° HDG`, cx, cy + r - 6);
    ctx.textAlign = 'left';
  }, [pitch, roll, heading]);

  const fuelPercent = Math.max(0, Math.min(100, (fuelRemaining / plane.fuelCapacity) * 100));
  const isDark = timeOfDay === 'night';

  return (
    <div id="cockpit-panel" className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm p-5 md:p-6 shadow-2xl relative select-none overflow-hidden">
      
      {/* 🌌 Pitch black cabin shroud overlay */}
      {isDark && !lightsOn && (
        <div id="cabin-darkness-shroud" className="absolute inset-0 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-6 z-30 transition-all duration-500 border border-amber-500/20">
          <span className="text-4xl mb-3 animate-pulse">🌌</span>
          <h4 className="font-mono text-xs font-bold tracking-[0.2em] text-amber-500 uppercase">
            FLIGHT DECK IN PITCH BLACK
          </h4>
          <p className="max-w-md text-[11px] text-slate-300 font-sans mt-2.5 leading-relaxed">
            The flight environment is dark. Without cockpit avionics lighting, your Attitude Indicator, glass-cockpit PFD systems, speeds tapes, altitude scales, and navigation displays are completely invisible.
          </p>
          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <button
              onClick={onToggleLights}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-mono text-xs font-bold uppercase tracking-wider rounded-sm transition border border-amber-400 shadow-lg shadow-amber-500/20 animate-pulse select-none"
            >
              💡 Engage Cockpit Lights (L key)
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        
        {/* INSTRUMENTS: ATTITUDE INDICATOR PFD */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-white/10 pb-5 lg:pb-0 lg:pr-5">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono mb-3 flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-500" style={{ animationDuration: '6s' }} />
            Attitude Indicator PFD
          </span>
          <div className="relative bg-black rounded-sm p-2.5 border border-white/10 shadow-[0_0_15px_rgba(0,0,0,0.5)]">
            <canvas ref={pfdRef} width={150} height={150} className="rounded-sm" />
            
            {/* Compass strip at top */}
            <div className="absolute top-1 left-1.5 right-1.5 h-4 flex justify-between px-3 text-[8px] font-mono text-slate-400 select-none pointer-events-none">
              <span>N</span>
              <span>E</span>
              <span>S</span>
              <span>W</span>
            </div>
          </div>
        </div>

        {/* METRICS HUD TAPES */}
        <div className="lg:col-span-5 grid grid-cols-3 gap-3 md:gap-4 font-mono text-center">
          
          {/* Airspeed */}
          <div id="gauge-speed" className="bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10 flex flex-col justify-between h-[110px]">
            <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-[0.15em] flex items-center justify-center gap-1">
              <Gauge className="w-3.5 h-3.5 text-emerald-400" />
              Airspeed
            </span>
            <div className="text-2xl font-bold text-white tracking-tight my-1 font-mono">
              {speed} <span className="text-xs text-slate-400 font-mono font-normal">KTS</span>
            </div>
            <div className="text-[9px] text-slate-500 uppercase tracking-widest">
              LIMIT: {plane.maxSpeed}
            </div>
          </div>

          {/* Altitude */}
          <div id="gauge-altitude" className="bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10 flex flex-col justify-between h-[110px]">
            <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-[0.15em] flex items-center justify-center gap-1">
              <Compass className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
              Altitude
            </span>
            <div className="text-2xl font-bold text-emerald-400 tracking-tight my-1 font-mono">
              {Math.max(0, altitude).toLocaleString()} <span className="text-xs font-mono font-normal">FT</span>
            </div>
            <div className="text-[9px] text-slate-500 uppercase tracking-widest">
              VSI: {verticalSpeed > 0 ? '+' : ''}{verticalSpeed}
            </div>
          </div>

          {/* Heading Compass */}
          <div id="gauge-heading" className="bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10 flex flex-col justify-between h-[110px]">
            <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-[0.15em] flex items-center justify-center gap-1">
              <Navigation className="w-3.5 h-3.5 text-amber-500" />
              Heading
            </span>
            <div className="text-2xl font-bold text-amber-400 tracking-tight my-1 font-mono">
              {heading}°
            </div>
            <div className="text-[9px] text-slate-500 uppercase tracking-widest">
              {heading >= 338 || heading < 22 ? 'N' : heading >= 22 && heading < 67 ? 'NE' : heading >= 67 && heading < 112 ? 'E' : heading >= 112 && heading < 157 ? 'SE' : heading >= 157 && heading < 202 ? 'S' : heading >= 202 && heading < 247 ? 'SW' : heading >= 247 && heading < 292 ? 'W' : 'NW'}
            </div>
          </div>

          {/* Fuel / Eco */}
          <div id="fuel-gauge" className="col-span-3 bg-slate-900/40 rounded-sm p-4 border border-white/5 text-left">
            <div className="flex justify-between text-xs text-slate-400 mb-2">
              <span className="font-semibold uppercase tracking-wider text-[10px] flex items-center gap-1.5 font-mono">
                <Anchor className="w-3.5 h-3.5 text-emerald-500" />
                Avionics Fuel & Power Status
              </span>
              <span className="font-mono text-xs">{`${Math.round(fuelRemaining)} PU / ${Math.round(fuelPercent)}%`}</span>
            </div>
            <div className="w-full bg-slate-950 rounded-sm h-1.5 overflow-hidden border border-white/5">
              <div
                className={`h-full transition-all duration-300 ${fuelPercent < 20 ? 'bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]' : fuelPercent < 45 ? 'bg-amber-500 shadow-[0_0_8px_#f59e0b]' : 'bg-emerald-500 shadow-[0_0_8px_#10b981]'}`}
                style={{ width: `${fuelPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* PHYSICAL THROTTLE & SLIDERS CONTROLS */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          
          {/* Throttle slider */}
          <div className="bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10">
            <div className="flex justify-between items-center text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-400 mb-2">
              <span>Engines Thrust</span>
              {throttle < 0 ? (
                <span className="text-amber-500 font-bold text-xs animate-pulse">REV {Math.abs(throttle)}% (REVERSE)</span>
              ) : throttle === 0 ? (
                <span className="text-slate-500 font-bold text-xs">IDLE 0%</span>
              ) : (
                <span className="text-emerald-400 font-bold text-xs">FWD {throttle}%</span>
              )}
            </div>
            <input
              type="range"
              min="-30"
              max="100"
              value={throttle}
              onChange={(e) => onSetThrottle(parseInt(e.target.value))}
              className="w-full h-1 bg-slate-950 rounded-sm appearance-none cursor-pointer accent-emerald-500 border border-white/5"
            />
          </div>

          {/* Toggle buttons grid */}
          <div className="grid grid-cols-2 gap-2">
            
            {/* Flaps positioning */}
            <button
              onClick={() => onSetFlaps((flaps + 1) % 3)}
              className="bg-slate-900 hover:bg-slate-800/80 border border-white/10 p-2.5 rounded-sm flex flex-col items-center justify-center font-mono hover:border-emerald-500/30 transition text-center"
            >
              <span className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold">Flaps Config</span>
              <span className="text-[10px] font-bold text-slate-200 mt-1">
                {flaps === 0 ? 'RETRACT (0°)' : flaps === 1 ? 'STAGE 1 (15°)' : 'FULL (30°)'}
              </span>
            </button>

            {/* Gear Lever */}
            <button
              onClick={onToggleGear}
              className={`border p-2.5 rounded-sm flex flex-col items-center justify-center font-mono transition text-center ${gearDeployed ? 'bg-emerald-950/20 border-emerald-500 text-emerald-400' : 'bg-slate-900 border-white/10 text-slate-500 hover:border-slate-700'}`}
            >
              <span className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold">Landing Gear</span>
              <span className={`text-[10px] font-bold mt-1 ${gearDeployed ? 'text-emerald-400 shadow-[0_0_8px_#10b981]' : 'text-slate-500'}`}>
                {gearDeployed ? 'EXTENDED (DN)' : 'RETRACTED (UP)'}
              </span>
            </button>

            {/* Parking Brakes */}
            <button
              onClick={onToggleBrakes}
              className={`border p-2.5 rounded-sm flex flex-col items-center justify-center font-mono transition text-center ${brakesApplied ? 'border-red-600 text-red-400 bg-red-950/10' : 'border-white/10 text-slate-400 bg-slate-900 hover:border-slate-700'}`}
            >
              <span className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold">Brakes Mode</span>
              <span className="text-[10px] font-bold mt-1 uppercase">
                {brakesApplied ? 'LOCKED' : 'COAST'}
              </span>
            </button>

            {/* Cockpit Cabin Lights */}
            <button
              onClick={onToggleLights}
              className={`border p-2.5 rounded-sm flex flex-col items-center justify-center font-mono transition text-center ${lightsOn ? 'border-amber-500 text-amber-400 bg-amber-950/20' : 'border-white/10 text-slate-500 bg-slate-900 hover:border-slate-700'}`}
            >
              <span className="text-[9px] text-slate-400 uppercase tracking-wider font-semibold">Cockpit Lights</span>
              <span className={`text-[10px] font-bold mt-1 uppercase ${lightsOn ? 'text-amber-400 shadow-[0_0_8px_#f59e0b]' : 'text-slate-500'}`}>
                {lightsOn ? 'ON (+0.07/M)' : 'OFF (0.00/M)'}
              </span>
            </button>

          </div>

          {/* Restroom Biological Urgency Module */}
          <div className="bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10 flex flex-col gap-2.5 text-left">
            <div className="flex justify-between items-center text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-400">
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${toiletUrgency > 80 ? 'bg-red-500 animate-ping' : toiletUrgency > 55 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
                Pilot Biological Urgency
              </span>
              <span className={`font-mono text-xs font-bold ${toiletUrgency > 80 ? 'text-red-400 animate-pulse' : toiletUrgency > 55 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {Math.round(toiletUrgency)}%
              </span>
            </div>

            {/* Urgency Progress Bar */}
            <div className="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden border border-white/5">
              <div 
                className={`h-full transition-all duration-300 ${toiletUrgency > 80 ? 'bg-red-500 animate-pulse' : toiletUrgency > 55 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${toiletUrgency}%` }}
              />
            </div>

            {/* Lavatory Break Trigger button */}
            <button
              onClick={onTakeToiletBreak}
              className={`w-full py-2 rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition border ${
                toiletUrgency >= 100 
                  ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white animate-bounce shadow-lg shadow-rose-500/20' 
                  : toiletUrgency > 70 
                    ? 'bg-amber-600 hover:bg-amber-500 border-amber-400 text-white animate-pulse'
                    : 'bg-slate-950 hover:bg-slate-900 border-white/10 text-slate-300 hover:text-white font-semibold'
              }`}
            >
              {toiletUrgency >= 100 
                ? `🚨 PILOT EMERGENCY: ACCIDENT IN ${Math.max(0, 15 - toiletOverFlowCounter)}S!` 
                : toiletUrgency > 50 
                  ? '🚽 USE RESTROOM IMMEDIATELY' 
                  : '🧻 TAKE TOILET BREAK (T)'}
            </button>
            
            {toiletUrgency >= 100 && (
              <p className="text-[9px] text-red-500 font-bold font-mono text-center uppercase tracking-wide leading-normal animate-pulse">
                ⚠️ BLADDER FAILURE WARNING: RELEASE WITHIN {Math.max(0, 15 - toiletOverFlowCounter)} SECONDS!
              </p>
            )}
          </div>
        </div>

        {/* Runway localizer bar */}
        {headingOffset !== undefined && (
          <div className="col-span-12 bg-slate-900/60 backdrop-blur-sm rounded-sm p-3.5 border border-white/10 font-mono">
            <div className="flex justify-between items-center text-[9px] text-slate-400 uppercase tracking-widest font-bold mb-2">
              <span className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 bg-sky-400 rounded-full animate-ping"></span>
                ILS Runway Alignment Localizer
              </span>
              <span className={Math.abs(headingOffset) < 15 ? 'text-emerald-400 font-bold text-xs' : 'text-amber-500 font-bold text-xs'}>
                {Math.abs(headingOffset) < 5 ? 'ON GLIDEPATH' : headingOffset > 0 ? `DEVIATION: ${Math.round(headingOffset)}m LEFT` : `DEVIATION: ${Math.round(Math.abs(headingOffset))}m RIGHT`}
              </span>
            </div>
            
            {/* Visual Alignment bar */}
            <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
              <span className="text-slate-500 font-bold text-[9px]">L</span>
              <div className="flex-1 bg-slate-950 h-6 rounded-sm relative flex items-center justify-center overflow-hidden border border-white/10">
                {/* Grid ticks */}
                <div className="absolute inset-x-0 h-full flex justify-between px-4 text-[9px] text-slate-700/80 font-mono pointer-events-none select-none leading-6">
                  <span>•</span>
                  <span>•</span>
                  <span>|</span>
                  <span>•</span>
                  <span>•</span>
                </div>
                {/* Highlighted center target zone */}
                <div className="absolute w-12 h-full bg-emerald-500/10 border-x border-emerald-500/20"></div>
                
                {/* Indicator slider */}
                {(() => {
                  const pct = 50 + Math.max(-45, Math.min(45, (headingOffset / 190) * 45));
                  return (
                    <div 
                      className={`absolute w-1.5 h-4.5 rounded-sm transition-all duration-150 ${Math.abs(headingOffset) < 15 ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]' : 'bg-amber-505 bg-amber-500 shadow-[0_0_8px_#f59e0b]'}`}
                      style={{ left: `${pct}%` }}
                    ></div>
                  );
                })()}
              </div>
              <span className="text-slate-500 font-bold text-[9px]">R</span>
            </div>
            
            <p className="text-[10px] text-slate-400 font-sans tracking-wide mt-2 text-center leading-normal">
              {Math.abs(headingOffset) < 15 ? "🟢 Perfectly aligned with asphalt runway lanes. Keep stick centered." : headingOffset > 0 ? "⚠️ STEER RIGHT (D key) to realign aircraft center on glideplane path." : "⚠️ STEER LEFT (A key) to realign aircraft center on glideplane path."}
            </p>
          </div>
        )}

      </div>
      
      {/* Keyboard Shortcuts Guide footer banner */}
      <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap gap-x-4 gap-y-1.5 justify-center text-[10px] text-slate-500 font-mono tracking-wider uppercase">
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">W</kbd>/<kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">S</kbd> Pitch</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">A</kbd>/<kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">D</kbd> Roll</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">E</kbd>/<kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">Q</kbd> Fwd/Rev Thrust</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">Space</kbd> Max Thrust</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">G</kbd> Gear</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">F</kbd> Flaps</div>
        <div><kbd className="px-1.5 py-0.5 bg-slate-900 border border-white/10 rounded-sm text-slate-300">B</kbd> Brake</div>
      </div>
    </div>
  );
};
