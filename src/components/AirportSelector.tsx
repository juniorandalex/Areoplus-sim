/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Airport } from '../types';
import { AIRPORTS, getHaversineDistance, getBearing } from '../data';
import { MapPin, PlaneTakeoff, Navigation, ArrowRight, HelpCircle, Sun, CloudRain } from 'lucide-react';

interface AirportSelectorProps {
  selectedOrigin: Airport;
  selectedDestination: Airport;
  onSelectOrigin: (airport: Airport) => void;
  onSelectDestination: (airport: Airport) => void;
}

export const AirportSelector: React.FC<AirportSelectorProps> = ({
  selectedOrigin,
  selectedDestination,
  onSelectOrigin,
  onSelectDestination
}) => {
  const mapCanvasRef = useRef<HTMLCanvasElement>(null);
  
  // Compute distance and bearing
  const distance = getHaversineDistance(
    selectedOrigin.lat,
    selectedOrigin.lng,
    selectedDestination.lat,
    selectedDestination.lng
  );

  const bearing = getBearing(
    selectedOrigin.lat,
    selectedOrigin.lng,
    selectedDestination.lat,
    selectedDestination.lng
  );

  // Redraw global navigation routing map on canvas
  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Clear and draw grid lines
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#020617'; // Midnight void oceans
    ctx.fillRect(0, 0, w, h);

    // Draw longitude/latitude coordinates system grid
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.05)';
    ctx.lineWidth = 0.5;
    const gridSize = 35;
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // High fidelity Mercator-like map coordinate projection
    // Mercator mapping scale factor:
    // Left boundary long = -180, Right boundary long = +180
    // Top boundary lat = 80, Bottom boundary lat = -55
    const getProjectionCoords = (lat: number, lng: number) => {
      const x = ((lng + 180) / 360) * w;
      // Convert latitude to approx Mercator projection offset
      const y = h / 2 - (lat / 135) * h; 
      return { x, y };
    };

    // Draw simulated continents outlines
    ctx.fillStyle = '#090e1a'; // Tactical slate regions
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.25)'; // Emerald radar outline
    ctx.lineWidth = 0.9;

    // Drawing simplfied coordinates polygons of broad world regions for aesthetics
    const drawLandmass = (pts: Array<{lat: number; lng: number}>) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      const first = getProjectionCoords(pts[0].lat, pts[0].lng);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < pts.length; i++) {
        const p = getProjectionCoords(pts[i].lat, pts[i].lng);
        ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    // North America
    drawLandmass([
      { lat: 70, lng: -160 }, { lat: 70, lng: -60 }, { lat: 45, lng: -45 },
      { lat: 25, lng: -80 }, { lat: 10, lng: -80 }, { lat: 15, lng: -105 },
      { lat: 30, lng: -125 }, { lat: 55, lng: -130 }
    ]);

    // South America
    drawLandmass([
      { lat: 10, lng: -80 }, { lat: 5, lng: -50 }, { lat: -20, lng: -40 },
      { lat: -50, lng: -65 }, { lat: -50, lng: -75 }, { lat: -15, lng: -75 }
    ]);

    // Eurasia / Africa
    drawLandmass([
      { lat: 70, lng: 10 }, { lat: 70, lng: 170 }, { lat: 35, lng: 140 },
      { lat: 20, lng: 120 }, { lat: 5, lng: 100 }, { lat: 10, lng: 80 },
      { lat: 25, lng: 60 }, { lat: 10, lng: 45 }, { lat: -30, lng: 30 },
      { lat: -30, lng: 15 }, { lat: 5, lng: 10 }, { lat: 30, lng: 35 },
      { lat: 50, lng: 0 }
    ]);

    // Australia
    drawLandmass([
      { lat: -15, lng: 115 }, { lat: -12, lng: 140 }, { lat: -35, lng: 150 },
      { lat: -38, lng: 145 }, { lat: -33, lng: 115 }
    ]);

    // Draw list of airports markers
    AIRPORTS.forEach(airport => {
      const isOrigin = airport.code === selectedOrigin.code;
      const isDest = airport.code === selectedDestination.code;
      const { x, y } = getProjectionCoords(airport.lat, airport.lng);

      // Red/blue pulsing pins
      ctx.fillStyle = isOrigin ? '#3b82f6' : isDest ? '#10b981' : '#475569';
      ctx.beginPath();
      ctx.arc(x, y, isOrigin || isDest ? 6 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Text marker labels
      ctx.fillStyle = isOrigin || isDest ? '#fff' : '#64748b';
      ctx.font = isOrigin || isDest ? 'bold 10px monospace' : '9px monospace';
      ctx.fillText(airport.code, x + 8, y + 3);
    });

    // Draw Great Circle curved routing path line between Origin & Destination
    const origCoords = getProjectionCoords(selectedOrigin.lat, selectedOrigin.lng);
    const destCoords = getProjectionCoords(selectedDestination.lat, selectedDestination.lng);

    ctx.strokeStyle = '#10b981'; // Symmetrical emerald green dotted route
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(origCoords.x, origCoords.y);
    // Draw Bezier curves to simulate global Great Circle path curvature
    const midX = (origCoords.x + destCoords.x) / 2;
    const midY = (origCoords.y + destCoords.y) / 2 - 35; // pull up slightly
    ctx.quadraticCurveTo(midX, midY, destCoords.x, destCoords.y);
    ctx.stroke();
    ctx.setLineDash([]); // Reset line dash

    // Draw glowing plane overlay indicator hovering along center
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(midX, midY + 12, 3, 0, Math.PI * 2);
    ctx.fill();
  }, [selectedOrigin, selectedDestination]);

  return (
    <div id="route-planner" className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm p-5 md:p-6 shadow-2xl relative">
      <h2 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono mb-4 flex items-center gap-1.5 border-b border-white/10 pb-3">
        <Navigation className="w-4 h-4 text-emerald-500 animate-pulse" />
        Navigation Flight Planner (Real Place Database)
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        
        {/* INTERACTIVE COORDINATES WORLD MAP CANVAS */}
        <div className="md:col-span-7 flex flex-col justify-center">
          <div className="relative border border-white/10 rounded-sm overflow-hidden select-none bg-[#020617]">
            <canvas ref={mapCanvasRef} width={550} height={250} className="w-full h-[220px] sm:h-[250px] block" />
            <div className="absolute bottom-2 left-2 bg-slate-950/90 border border-white/10 text-[8px] font-mono text-slate-400 px-2 py-1.5 rounded-sm flex gap-3 uppercase tracking-wider">
              <div><span className="inline-block w-2 h-2 bg-blue-500 rounded-full mr-1" /> Origin</div>
              <div><span className="inline-block w-2 h-2 bg-emerald-500 rounded-full mr-1" /> Dest</div>
              <div><span className="inline-block w-3 h-0.5 border-t border-dashed border-emerald-500 mr-1" /> Path</div>
            </div>
          </div>
        </div>

        {/* SELECTORS FORM PANEL */}
        <div className="md:col-span-5 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-4">
            
            {/* Origin */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[9px] font-semibold text-slate-400 uppercase tracking-[0.15em] flex items-center gap-1 font-mono">
                <MapPin className="w-3.5 h-3.5 text-blue-500" />
                Origin Airport
              </label>
              <select
                value={selectedOrigin.code}
                onChange={(e) => {
                  const check = AIRPORTS.find(a => a.code === e.target.value);
                  if (check) onSelectOrigin(check);
                }}
                className="w-full bg-slate-900/80 backdrop-blur-md border border-white/10 rounded-sm p-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
              >
                {AIRPORTS.map(airport => (
                  <option
                    key={`orig-${airport.code}`}
                    value={airport.code}
                    disabled={airport.code === selectedDestination.code}
                    className="bg-slate-950 text-slate-100"
                  >
                    {airport.code} - {airport.city} ({airport.country})
                  </option>
                ))}
              </select>
            </div>

            {/* Destination */}
            <div className="flex flex-col gap-1.5">
              <label className="text-[9px] font-semibold text-slate-400 uppercase tracking-[0.15em] flex items-center gap-1 font-mono">
                <PlaneTakeoff className="w-3.5 h-3.5 text-emerald-500" />
                Destination Airport
              </label>
              <select
                value={selectedDestination.code}
                onChange={(e) => {
                  const check = AIRPORTS.find(a => a.code === e.target.value);
                  if (check) onSelectDestination(check);
                }}
                className="w-full bg-slate-900/80 backdrop-blur-md border border-white/10 rounded-sm p-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500 font-medium"
              >
                {AIRPORTS.map(airport => (
                  <option
                    key={`dest-${airport.code}`}
                    value={airport.code}
                    disabled={airport.code === selectedOrigin.code}
                    className="bg-slate-950 text-slate-100"
                  >
                    {airport.code} - {airport.city} ({airport.country})
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* TELEMETRY PATH SUMMARY CARDS */}
          <div className="bg-slate-900/40 backdrop-blur-sm p-4 rounded-sm border border-white/5 flex flex-col gap-2.5 font-mono text-xs text-slate-300">
            <div className="flex justify-between border-b border-white/5 pb-1.5">
              <span className="text-slate-400 font-semibold uppercase tracking-wider text-[9px]">Route Path</span>
              <span className="font-bold flex items-center gap-1 text-slate-200">
                {selectedOrigin.code} <ArrowRight className="w-3 h-3 text-emerald-500 animate-pulse" /> {selectedDestination.code}
              </span>
            </div>
            
            <div className="flex justify-between">
              <span className="text-slate-400 uppercase tracking-wider text-[9px]">Great Circle Distance</span>
              <span className="font-bold text-white font-mono">{Math.round(distance).toLocaleString()} NM</span>
            </div>

            <div className="flex justify-between">
              <span className="text-slate-400 uppercase tracking-wider text-[9px]">Initial Bearing</span>
              <span className="font-bold text-emerald-400 font-mono">{Math.round(bearing)}° (TRUE)</span>
            </div>

            <p className="text-[10px] leading-relaxed text-slate-400 mt-2 italic bg-slate-950/40 p-2 rounded-sm border border-white/5 font-sans">
              {selectedDestination.description}
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
