/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Airport {
  name: string;
  code: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  runwayHeading: number; // 0 - 360
  elevation: number; // feet
  description: string;
}

export type PlaneType = 'commercial' | 'fighter' | 'propeller' | 'glide';

export interface Plane {
  id: string;
  name: string;
  type: PlaneType;
  maxSpeed: number; // knots
  minSpeed: number; // knots
  cruiseSpeed: number; // knots
  fuelCapacity: number; // gallons
  fuelBurnRate: number; // gallons per hour under cruising
  maneuverability: number; // 1 to 5
  climbRate: number; // standard climb strength
  weight: number; // kg
  description: string;
}

export type WeatherType = 'clear' | 'windy' | 'stormy' | 'foggy';
export type TimeOfDayType = 'morning' | 'noon' | 'sunset' | 'night';

export type FlightStageType = 'menu' | 'brief' | 'takeoff' | 'cruise' | 'landing' | 'debrief' | 'flight';

export interface CoPilotComment {
  id: string;
  timestamp: string;
  speaker: 'copilot' | 'atc' | 'system';
  message: string;
}

export interface FlightLog {
  id: string;
  date: string;
  origin: string;
  destination: string;
  planeName: string;
  distance: number; // nautical miles
  timeElapsed: number; // seconds
  landingRating: string;
  crashed: boolean;
}
