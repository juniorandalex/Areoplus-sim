/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Airport, Plane } from './types';

export const AIRPORTS: Airport[] = [
  {
    code: 'JFK',
    name: 'John F. Kennedy International Airport',
    city: 'New York',
    country: 'United States',
    lat: 40.6413,
    lng: -73.7781,
    runwayHeading: 130,
    elevation: 13,
    description: 'The premier gateway to North America, sprawling over Jamaica Bay has a long coastal approach.'
  },
  {
    code: 'LHR',
    name: 'London Heathrow Airport',
    city: 'London',
    country: 'United Kingdom',
    lat: 51.4700,
    lng: -0.4543,
    runwayHeading: 270,
    elevation: 83,
    description: 'One of the busiest international airports in Europe, famous for persistent foggy approaches.'
  },
  {
    code: 'HND',
    name: 'Tokyo Haneda Airport',
    city: 'Tokyo',
    country: 'Japan',
    lat: 35.5494,
    lng: 139.7798,
    runwayHeading: 340,
    elevation: 21,
    description: 'Stunning approaches over Tokyo Bay with views of Mount Fuji on clear sunset departures.'
  },
  {
    code: 'CXI',
    name: 'Cassidy International Airport',
    city: 'Kiritimati / Christmas Island',
    country: 'Kiribati',
    lat: 1.9861,
    lng: -157.3794,
    runwayHeading: 80,
    elevation: 5,
    description: 'A remote Pacific coral atoll runway situated in Christmas Island, surrounded by beautiful azure waters and low-level ocean trade winds.'
  },
  {
    code: 'HEL',
    name: 'Helsinki-Vantaa Airport',
    city: 'Helsinki',
    country: 'Finland',
    lat: 60.3172,
    lng: 24.9633,
    runwayHeading: 220,
    elevation: 179,
    description: 'Surrounded by pristine evergreen forest grids and sub-arctic skies, challenging pilots with frosty, dense air and cross-wind gusts.'
  },
  {
    code: 'PBH',
    name: 'Paro International Airport',
    city: 'Paro',
    country: 'Bhutan',
    lat: 27.4032,
    lng: 89.4246,
    runwayHeading: 330,
    elevation: 7364,
    description: 'Located deep within a narrow, towering Himalayan river valley. Known as one of the world\'s most challenging manual approaches requiring hairpin visual canyon maneuvers!'
  },
  {
    code: 'SYD',
    name: 'Sydney Kingsford Smith Airport',
    city: 'Sydney',
    country: 'Australia',
    lat: -33.9461,
    lng: 151.1772,
    runwayHeading: 160,
    elevation: 21,
    description: 'An beautiful runway projecting directly into Botany Bay, providing incredible harbor views.'
  },
  {
    code: 'CAI',
    name: 'Cairo International Airport',
    city: 'Cairo',
    country: 'Egypt',
    lat: 30.1219,
    lng: 31.4056,
    runwayHeading: 50,
    elevation: 380,
    description: 'Surrounded by sweeping desert sands, offering views of the Giza Plateau during entry holding patterns.'
  },
  {
    code: 'GIG',
    name: 'Rio de Janeiro-Galeão International',
    city: 'Rio de Janeiro',
    country: 'Brazil',
    lat: -22.8100,
    lng: -43.2505,
    runwayHeading: 150,
    elevation: 28,
    description: 'Nestled between dramatic granite peaks and blue oceans of Guanabara Bay.'
  },
  {
    code: 'DXB',
    name: 'Dubai International Airport',
    city: 'Dubai',
    country: 'United Arab Emirates',
    lat: 25.2532,
    lng: 55.3657,
    runwayHeading: 120,
    elevation: 62,
    description: 'Featuring a massive luxury layout, surrounded by the towering Burj Khalifa skyline.'
  }
];

export const PLANES: Plane[] = [
  {
    id: 'cessna',
    name: 'Cessna 172 Skyhawk',
    type: 'propeller',
    maxSpeed: 140,
    minSpeed: 45,
    cruiseSpeed: 110,
    fuelCapacity: 2500,
    fuelBurnRate: 60,
    maneuverability: 4,
    climbRate: 700,
    weight: 1100,
    description: 'Single-engine high wing flight trainer. Slow, friendly, highly responsive, and stabilizes easily, making it the perfect craft to master landings.'
  },
  {
    id: 'b787',
    name: 'Boeing 787 Dreamliner',
    type: 'commercial',
    maxSpeed: 560, // Real-world max ground speed in knots
    minSpeed: 140,
    cruiseSpeed: 490, // Real-world cruise speed in knots
    fuelCapacity: 2500,
    fuelBurnRate: 1500,
    maneuverability: 2,
    climbRate: 2200,
    weight: 220000,
    description: 'Wide-body commercial airliner. High engine thrust, stable pitch, slow rolling rate. Extremely robust but requires early line-up alignments.'
  },
  {
    id: 'f22',
    name: 'F-22 Raptor Jet',
    type: 'fighter',
    maxSpeed: 1500, // Supersonic max speed in knots (Mach ~2.2)
    minSpeed: 130,
    cruiseSpeed: 980, // Supersonic cruise speed in knots (Mach ~1.5)
    fuelCapacity: 2500,
    fuelBurnRate: 400,
    maneuverability: 5,
    climbRate: 5000,
    weight: 197000,
    description: 'Tactical fighter jet equipped with twin thrust-vectoring turbofans. Hyperfast climb, extreme banking speed, immediate pitch authority.'
  },
  {
    id: 'solar',
    name: 'AeroGlider Solar Craft',
    type: 'glide',
    maxSpeed: 80,
    minSpeed: 25,
    cruiseSpeed: 55,
    fuelCapacity: 2500,
    fuelBurnRate: 0,
    maneuverability: 3,
    climbRate: 350,
    weight: 350,
    description: 'Ultra-light high-aspect ratio solar glider. Silent, hyper-efficient, engine-free gliding. Moves slowly but drifts elegantly on thermal wind lift.'
  },
  {
    id: 'a380',
    name: 'Airbus A380 Superjumbo',
    type: 'commercial',
    maxSpeed: 560, // Real-world max ground speed in knots
    minSpeed: 140,
    cruiseSpeed: 490, // Real-world cruise speed in knots
    fuelCapacity: 2500,
    fuelBurnRate: 3100,
    maneuverability: 1,
    climbRate: 1800,
    weight: 560000,
    description: 'The world\'s largest commercial passenger double-decker airliner. Possesses massive momentum and requires steady hand steering, solid lift margins, and long runways.'
  },
  {
    id: 'concorde',
    name: 'Concorde Supersonic SST',
    type: 'commercial',
    maxSpeed: 1340, // Concorde max speed in knots (Mach ~2.04)
    minSpeed: 160,
    cruiseSpeed: 1150, // Concorde cruise speed in knots (Mach ~1.75)
    fuelCapacity: 2500,
    fuelBurnRate: 4800,
    maneuverability: 3,
    climbRate: 3500,
    weight: 185000,
    description: 'Legendary turbojet-powered supersonic passenger airliner. Cruises fast, climbs aggressively, and features low-drag delta wing performance.'
  },
  {
    id: 'f16',
    name: 'F-16 Fighting Falcon',
    type: 'fighter',
    maxSpeed: 1350, // Supersonic max speed in knots (Mach ~2.0)
    minSpeed: 125,
    cruiseSpeed: 920, // Cruise speed in knots
    fuelCapacity: 2500,
    fuelBurnRate: 360,
    maneuverability: 5,
    climbRate: 6000,
    weight: 12000,
    description: 'Single-engine highly-maneuverable multirole fighter aircraft. Super light with exceptional thrust-to-weight. Pulls instant climbs and sharp turns.'
  },
  {
    id: 'piper',
    name: 'Piper PA-28 Cherokee',
    type: 'propeller',
    maxSpeed: 130,
    minSpeed: 42,
    cruiseSpeed: 102,
    fuelCapacity: 2500,
    fuelBurnRate: 7.5,
    maneuverability: 4,
    climbRate: 650,
    weight: 980,
    description: 'Reliable four-seat general aviation prop plane. Very stable, has excellent low-speed cruising handling, and floats gracefully for standard runways.'
  }
];

// Haversine formula to compute great circle distance in nautical miles (NM)
export function getHaversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3440.065; // Earth radius in nautical miles
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Map coordinates bearing calculation (0 - 359 degrees)
export function getBearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rLat1 = (lat1 * Math.PI) / 180;
  const rLat2 = (lat2 * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const y = Math.sin(dLng) * Math.cos(rLat2);
  const x = Math.cos(rLat1) * Math.sin(rLat2) - Math.sin(rLat1) * Math.cos(rLat2) * Math.cos(dLng);
  let brng = (Math.atan2(y, x) * 180) / Math.PI;
  brng = (brng + 360) % 360;
  return brng;
}

// Generate weather conditions and flight advisory
export function getWeatherAdvisory(weather: string) {
  switch (weather) {
    case 'windy':
      return 'Warning: Heavy gusts at 22 knots from 280°. Expect horizontal drifting on approach.';
    case 'stormy':
      return 'Extreme Hazard: Active electrical thunderheads. Flight controls compromised by heavy rain shearing lines.';
    case 'foggy':
      return 'ILS CAT III Active: Near-zero runway visibility. Depend on autopilot approach guides.';
    default:
      return 'Normal: Calm skies at 4 knots. Perfect flying conditions.';
  }
}

// Intermediate places along popular world paths to provide custom geographic landmarks in cruise
export const LANDMARKS: { [key: string]: { name: string; lat: number; lng: number; description: string }[] } = {
  'JFK-LHR': [
    { name: 'Boston Harbor', lat: 42.3601, lng: -71.0589, description: 'Massachusetts coastal port, rich with New England history.' },
    { name: 'Nova Scotia Coastline', lat: 45.0, lng: -63.0, description: 'Rugged Canadian peninsulas stretching into the cold North Atlantic.' },
    { name: 'Mid-Atlantic Trench', lat: 50.0, lng: -35.0, description: 'Vast oceanic ocean depths where plates slide under the ocean.' },
    { name: 'Emerald Cliffs of Ireland', lat: 52.0, lng: -10.0, description: 'Incredible sheer green cliffs rising above foaming Atlantic ocean breakers.' },
    { name: 'Bristol Channel', lat: 51.3, lng: -3.0, description: 'The grand estuary dividing Cardiff, Wales from the English countryside.' }
  ],
  'JFK-HEL': [
    { name: 'Nova Scotia Coastline', lat: 45.0, lng: -63.0, description: 'Rugged Canadian peninsulas stretching into the cold North Atlantic.' },
    { name: 'Icelandic Volcanic Ridge', lat: 64.0, lng: -18.0, description: 'Majestic sub-arctic snow glaciers and steam plumes expanding below.' },
    { name: 'Norwegian Fjord Inlets', lat: 60.0, lng: 5.0, description: 'Breathtaking narrow sea trenches framed by towering green cliffs.' },
    { name: 'Swedish Baltic Archipelagos', lat: 59.3, lng: 18.0, description: 'Thousands of rocky islands scattered like pearls across the Baltic Sea.' }
  ],
  'PBH-HND': [
    { name: 'Himalayan Ridge Line', lat: 28.0, lng: 95.0, description: 'The absolute roof of the world, with Mount Everest visible on polar cloud gaps.' },
    { name: 'Yangtze River Gorge', lat: 30.0, lng: 110.0, description: 'Immense winding canyons of China\'s historic shipping artery.' },
    { name: 'Yellow Sea Marine Basin', lat: 34.0, lng: 124.0, description: 'Shallow silt-enriched emerald oceanic tides separating continents.' },
    { name: 'Mount Fuji Caldera', lat: 35.3606, lng: 138.7274, description: 'The grand symmetric snow-clad volcano of Japan rising into the sky.' }
  ],
  'JFK-CXI': [
    { name: 'Bahamas Coral Belt', lat: 24.0, lng: -77.0, description: 'Luminous light-blue shallow banks and turquoise reefs of the Caribbean.' },
    { name: 'Panama Canal Locks', lat: 9.0, lng: -79.8, description: 'The engineering wonder linking two colossal world oceans.' },
    { name: 'Galapagos Marine Sanctuary', lat: -0.5, lng: -90.5, description: 'Pacific volcanic islands harboring ancient prehistoric ocean life.' },
    { name: 'Equatorial Calm doldrums', lat: 1.0, lng: -130.0, description: 'The glassy windless oceans of the equatorial atmospheric belt.' }
  ],
  'LHR-HND': [
    { name: 'Beautiful Baltic Sea Route', lat: 55.0, lng: 20.0, description: 'Brackish inland ocean dividing Northern Europe from the Scandinavian Shield.' },
    { name: 'Ural Mountain Range', lat: 60.0, lng: 60.0, description: 'The high timberline spine traditionally dividing Europe from Asia.' },
    { name: 'Siberian Frozen Plains', lat: 60.0, lng: 100.0, description: 'Vast, desolate forest wilderness capped in crystalline snow under the subarctic sky.' },
    { name: 'Sea of Japan Waters', lat: 40.0, lng: 135.0, description: 'The turbulent marine pass isolating the Japanese archipelago.' }
  ]
};

// Find default intermediate descriptors if no exact route match exists
export function getInterpolatedLandmark(lat1: number, lng1: number, lat2: number, lng2: number, progressProgress: number) {
  // Linearly interpolate coordinates
  const lat = lat1 + (lat2 - lat1) * progressProgress;
  const lng = lng1 + (lng2 - lng1) * progressProgress;

  // Let's offer some global terrain tags based on geography
  if (lat > 50 && lng < -10) {
    return { name: 'North Atlantic Ocean Drift', description: 'Deep, freezing stormy rollers of the Atlantic, guided by strong polar jets.' };
  } else if (lat < -10 && lat > -40 && lng > 110) {
    return { name: 'Australian Outback Deserts', description: 'Arid crimson dirt and desert dust expanding for thousands of kilometers below.' };
  } else if (lat > 20 && lat < 35 && lng > 10 && lng < 45) {
    return { name: 'Great Saharan Dunes', description: 'Endless golden waves of soft sub-tropical sands under scorching desert thermals.' };
  } else if (lat < 10 && lat > -30 && lng > -60 && lng < -35) {
    return { name: 'Amazon River Canopy', description: 'Dense, breathing emerald rainforest extending across the immense Amazonian basin.' };
  } else if (lat > 30 && lat < 45 && lng > -122 && lng < -115) {
    return { name: 'Mojave Dry Deserts', description: 'Dry wind-swept basins and jagged scrub mountains framing beautiful desert flats.' };
  } else if (lat > 35 && lat < 55 && lng > -5 && lng < 15) {
    return { name: 'European Foothills', description: 'Lush checkerboard valleys, historic river basins, and scattered ancient forests.' };
  }
  return { name: 'International Shared Airspace', description: 'Soaring high above state borders, cruising easily in thin high-altitude air.' };
}

export function getPlaneSpeedFactor(planeId: string): number {
  return 1.0;
}
