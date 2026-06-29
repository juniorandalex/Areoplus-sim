/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Airport, Plane, WeatherType, TimeOfDayType, FlightStageType, CoPilotComment, FlightLog } from './types';
import { AIRPORTS, PLANES, getHaversineDistance } from './data';
import { FlightCanvas } from './components/FlightCanvas';
import { CockpitDashboard } from './components/CockpitDashboard';
import { AirportSelector } from './components/AirportSelector';
import { CoPilotChat } from './components/CoPilotChat';
import { 
  Plane as PlaneIcon, 
  MapPin, 
  Calendar, 
  Sun, 
  Sunset, 
  Cloud, 
  Moon, 
  Wind, 
  CloudLightning, 
  CheckCircle, 
  XCircle, 
  FileText, 
  User, 
  Volume2, 
  HelpCircle,
  Play,
  RotateCcw,
  Sliders,
  Award,
  Clock,
  Compass,
  ShieldAlert,
  Youtube
} from 'lucide-react';

export default function App() {
  // 1. GAME VIEW STATE
  const [stage, setStage] = useState<FlightStageType>('menu');
  const [selectedPlane, setSelectedPlane] = useState<Plane>(PLANES[0]);
  const [origin, setOrigin] = useState<Airport>(AIRPORTS[0]); // JFK
  const [destination, setDestination] = useState<Airport>(AIRPORTS[1]); // LHR
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayType>('noon');

  // Emergency flight stops & mid-air refueling variables
  const [isDiverted, setIsDiverted] = useState<boolean>(false);
  const [originalDestinationCode, setOriginalDestinationCode] = useState<string>('');

  const handleRefuelAndContinue = () => {
    if (!originalDestinationCode) return;
    
    const targetAirport = AIRPORTS.find(a => a.code === originalDestinationCode);
    if (!targetAirport) return;

    // Reset refueling state
    const stopoverAirportName = destination.city;
    const currentApt = destination;
    
    setOrigin(currentApt); // Current landing airport becomes new takeoff origin
    setDestination(targetAirport); // Reset target back to final destination
    setIsDiverted(false);
    setOriginalDestinationCode('');

    // Trigger standard active launch sequence
    const dateStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setComments([
      {
        id: `refuel-init-1`,
        timestamp: dateStr,
        speaker: 'atc',
        message: `Radio ATC: "Aero-${selectedPlane.name.substring(0,3).toUpperCase()}, refueling stopover at ${stopoverAirportName} completed. Tanks verified at 100% capacity. Cleared for takeoff. Winds light, safe second-leg Captain!"`
      },
      {
        id: `refuel-init-2`,
        timestamp: dateStr,
        speaker: 'copilot',
        message: `First Officer: "Perfect stopover captain. Tanks are topped up with clean avgas. Main engine cylinders check green. Parking brake is set. Ready to throttle up whenever you are!"`
      }
    ]);

    setTelemetry({
      altitude: currentApt.elevation,
      speed: 0,
      pitch: 0,
      roll: 0,
      heading: currentApt.runwayHeading,
      verticalSpeed: 0,
      fuelRemaining: selectedPlane.fuelCapacity,
      progress: 0,
      currentLocation: currentApt.city,
      isCrashed: false,
      crashReason: '',
      isLanded: false,
      activePhase: 'takeoff',
      headingOffset: 0
    });

    setThrottle(15);
    setFlaps(1);
    setGearDeployed(true);
    setBrakesApplied(true);
    setAutopilotActive(false);

    setStage('flight');
  };

  // 2. PHYSICAL CONTROLS & HUD telemetry state
  const [throttle, setThrottle] = useState<number>(0);
  const [flaps, setFlaps] = useState<number>(0);
  const [gearDeployed, setGearDeployed] = useState<boolean>(true);
  const [brakesApplied, setBrakesApplied] = useState<boolean>(true);
  const [autopilotActive, setAutopilotActive] = useState<boolean>(false);

  // High-frequency telemetry synced from the canvas game loop
  const [telemetry, setTelemetry] = useState({
    altitude: 0,
    speed: 0,
    pitch: 0,
    roll: 0,
    heading: 0,
    verticalSpeed: 0,
    fuelRemaining: 0,
    progress: 0,
    currentLocation: '',
    isCrashed: false,
    crashReason: '',
    isLanded: false,
    activePhase: 'takeoff' as 'takeoff' | 'cruise' | 'landing',
    headingOffset: 0
  });

  // Toggle for browser text-to-speech Voice Synthesis on Radio transmissions
  const [radioSpeechEnabled, setRadioSpeechEnabled] = useState<boolean>(false);

  // Cockpit lights and toilet simulation states & refs
  const [lightsOn, setLightsOn] = useState<boolean>(true);
  const [toiletUrgency, setToiletUrgency] = useState<number>(0);
  const [isGoingToToilet, setIsGoingToToilet] = useState<boolean>(false);
  const [toiletOverFlowCounter, setToiletOverFlowCounter] = useState<number>(0);

  // Open World pilot points & dynamic next flight leg selection states
  const [pilotPoints, setPilotPoints] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('pilot_points');
      return saved ? parseInt(saved, 10) : 0;
    } catch {
      return 0;
    }
  });
  const [lastPointsEarned, setLastPointsEarned] = useState<number>(0);
  const [lastPointsBreakdown, setLastPointsBreakdown] = useState<{ base: number; distanceBonus: number; weatherBonus: number; total: number } | null>(null);
  const [selectingNextLeg, setSelectingNextLeg] = useState<boolean>(false);

  const takeToiletBreakRef = useRef<() => void>(() => {});
  const toggleLightsRef = useRef<() => void>(() => {});

  // Joystick steer outputs
  const [targetPitch, setTargetPitch] = useState<number>(0);
  const [targetRoll, setTargetRoll] = useState<number>(0);

  // 3. RADIO COMMUNICATION AND CO-PILOT CHAT log
  const [comments, setComments] = useState<CoPilotComment[]>([]);

  // Vocalize radio message helper
  const speakMessage = (message: string, speaker: 'copilot' | 'atc' | 'system') => {
    if (!('speechSynthesis' in window)) return;
    
    // Stop preceding speaking if any to avoid stacking delay fatigue
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1.05; // slightly faster/clearer
    if (speaker === 'atc') {
      utterance.pitch = 0.85; // serious air traffic controller voice
    } else if (speaker === 'copilot') {
      utterance.pitch = 1.15; // friendly junior co-pilot first officer voice
    } else {
      utterance.pitch = 1.0;
    }
    
    window.speechSynthesis.speak(utterance);
  };

  // Speak the newest radio comments automatically if speech synthesis is active
  useEffect(() => {
    if (!radioSpeechEnabled || comments.length === 0) return;
    const lastComment = comments[comments.length - 1];
    
    // Clean prefix or suffix words
    const msg = lastComment.message.replace(/^(Radio ATC:|First Officer:|Co-pilot:)/i, '').trim();
    speakMessage(msg, lastComment.speaker);
  }, [comments, radioSpeechEnabled]);

  // 4. PILOT LOGBOOK (Persisted in LocalStorage)
  const [logbook, setLogbook] = useState<FlightLog[]>([]);

  // Sound active effect
  const [audioActive, setAudioActive] = useState(false);

  // Mobile yoke drag coordinates track
  const yokeContainerRef = useRef<HTMLDivElement>(null);
  const [isDraggingYoke, setIsDraggingYoke] = useState(false);

  // Load pilots logbook from LocalStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem('pilots_logbook');
      if (stored) {
        setLogbook(JSON.parse(stored));
      }
    } catch (e) {
      console.error('Failed to load flight logs:', e);
    }
  }, []);

  // Keyboard controls listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // If user typing inside chat inputs, do not steer!
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }

      switch (e.key.toLowerCase()) {
        case 'arrowup':
        case 'w':
          e.preventDefault();
          setTargetPitch(prev => Math.min(18, prev + 3)); // pull nose up (climb)
          break;
        case 'arrowdown':
        case 's':
          e.preventDefault();
          setTargetPitch(prev => Math.max(-18, prev - 3)); // push nose down (dive)
          break;
        case 'arrowleft':
        case 'a':
          e.preventDefault();
          setTargetRoll(prev => Math.max(-30, prev - 4)); // bank left
          break;
        case 'arrowright':
        case 'd':
          e.preventDefault();
          setTargetRoll(prev => Math.min(30, prev + 4)); // bank right
          break;
        case 'g':
          setGearDeployed(prev => !prev);
          break;
        case 'f':
          setFlaps(prev => (prev + 1) % 3);
          break;
        case 'b':
          setBrakesApplied(prev => !prev);
          break;
        case 'q':
        case 'control':
          e.preventDefault();
          setThrottle(prev => Math.max(-30, prev - 5));
          break;
        case 'e':
        case 'shift':
          e.preventDefault();
          setThrottle(prev => Math.min(100, prev + 5));
          break;
        case ' ':
          e.preventDefault();
          setThrottle(100); // Max power shortcut
          break;
        case 't':
          e.preventDefault();
          takeToiletBreakRef.current();
          break;
        case 'l':
          e.preventDefault();
          toggleLightsRef.current();
          break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      
      const key = e.key.toLowerCase();
      // Spring back yoke automatically on release
      if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
        setTargetRoll(0);
      }
      if (['arrowup', 'arrowdown', 'w', 's'].includes(key)) {
        setTargetPitch(0);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Keep takeToiletBreakRef and toggleLightsRef updated on every render
  takeToiletBreakRef.current = () => {
    handleTakeToiletBreak();
  };
  toggleLightsRef.current = () => {
    setLightsOn(prev => !prev);
  };

  const copilotStateRef = useRef({
    selectedPlane,
    origin,
    destination,
    telemetry,
    weather,
    comments
  });

  // Keep copilotStateRef synced on any state update
  useEffect(() => {
    copilotStateRef.current = {
      selectedPlane,
      origin,
      destination,
      telemetry,
      weather,
      comments
    };
  }, [selectedPlane, origin, destination, telemetry, weather, comments]);

  // Co-pilot periodic updater while cruising
  useEffect(() => {
    if (stage !== 'flight') return;

    // Trigger a co-pilot radio transmit once every 24 seconds to narrate the places they fly over!
    const interval = setInterval(async () => {
      const { selectedPlaneState, originState, destinationState, telemetryState, weatherState, commentsState } = {
        selectedPlaneState: copilotStateRef.current.selectedPlane,
        originState: copilotStateRef.current.origin,
        destinationState: copilotStateRef.current.destination,
        telemetryState: copilotStateRef.current.telemetry,
        weatherState: copilotStateRef.current.weather,
        commentsState: copilotStateRef.current.comments
      };

      if (telemetryState.isCrashed || telemetryState.isLanded) return;

      try {
        const response = await fetch('/api/copilot/comment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            plane: selectedPlaneState.name,
            origin: originState.code,
            destination: destinationState.code,
            altitude: telemetryState.altitude,
            speed: telemetryState.speed,
            progress: telemetryState.progress,
            currentLocationName: telemetryState.currentLocation || originState.city,
            weather: weatherState,
            history: commentsState.slice(-4)
          })
        });

        const data = await response.json();
        if (data.success) {
          setComments(prev => [
            ...prev,
            {
              id: Math.random().toString(),
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              speaker: data.speaker,
              message: data.message
            }
          ]);
        }
      } catch (err) {
        console.log('Using local fallback flight communications due to connection status:', err);
        
        // Generate dynamic local commentary based on flight telemetry
        const altitudeInt = Math.round(telemetryState.altitude || 5000);
        const speedInt = Math.round(telemetryState.speed || 120);
        const progressInt = Math.round(telemetryState.progress || 0);
        const currLoc = telemetryState.currentLocation || originState.city;
        
        const offlineComments = [
          {
            speaker: 'copilot',
            message: `Looking out the window, we are currently flying above ${currLoc}. Current airspeed is steady at ${speedInt} knots.`
          },
          {
            speaker: 'atc',
            message: `Control: "AeroPlus, maintain current heading. Report passing flight level ${Math.round(altitudeInt / 100)}."`
          },
          {
            speaker: 'copilot',
            message: `Cap, we are currently ${progressInt}% of the way on our flight plan from ${originState.city} to ${destinationState.city}.`
          },
          {
            speaker: 'copilot',
            message: `System diagnostics show fuel pressure is nominal and current altitude is stable at ${altitudeInt} feet.`
          }
        ];
        
        // Pick one at random
        const chosen = offlineComments[Math.floor(Math.random() * offlineComments.length)];
        
        setComments(prev => [
          ...prev,
          {
            id: Math.random().toString(),
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            speaker: chosen.speaker,
            message: chosen.message
          }
        ]);
      }
    }, 24000);

    return () => clearInterval(interval);
  }, [stage]);

  // Handle telemetry modifications to capture landing success or crashed endpoints
  const handleUpdateTelemetry = (t: typeof telemetry) => {
    setTelemetry(prev => ({ ...prev, ...t }));

    // Capture crash trigger
    if (t.isCrashed && stage !== 'debrief') {
      saveFlightToLogbook(false, t.crashReason);
      setStage('debrief');
    }

    // Capture safe rollout landing conclusion
    if (t.isLanded && t.speed === 0 && stage !== 'debrief') {
      const distanceVal = getHaversineDistance(origin.lat, origin.lng, destination.lat, destination.lng);
      const basePts = 1000;
      const distanceBonus = Math.round(distanceVal * 1.5);
      const weatherBonus = weather === 'stormy' ? 500 : (weather === 'windy' || weather === 'rainy' ? 250 : 0);
      const totalAwarded = basePts + distanceBonus + weatherBonus;
      
      setLastPointsEarned(totalAwarded);
      setLastPointsBreakdown({
        base: basePts,
        distanceBonus,
        weatherBonus,
        total: totalAwarded
      });
      
      setPilotPoints(prev => {
        const next = prev + totalAwarded;
        try {
          localStorage.setItem('pilot_points', next.toString());
        } catch (e) {
          console.error('Failed to save pilot points:', e);
        }
        return next;
      });

      saveFlightToLogbook(true, 'Butter Landing! Safe touchdown.');
      setStage('debrief');
    }
  };

  // Convert game status to written log records
  const saveFlightToLogbook = (success: boolean, rating: string) => {
    const distanceVal = getHaversineDistance(origin.lat, origin.lng, destination.lat, destination.lng);
    const newRecord: FlightLog = {
      id: Math.random().toString(),
      date: new Date().toLocaleDateString(),
      origin: origin.code,
      destination: destination.code,
      planeName: selectedPlane.name,
      distance: Math.round(distanceVal),
      timeElapsed: Math.round(Math.random() * 120 + 300), // simulated flight span
      landingRating: rating,
      crashed: !success
    };

    const updated = [newRecord, ...logbook];
    setLogbook(updated);
    try {
      localStorage.setItem('pilots_logbook', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  // Clear log logs
  const handleClearLogbook = () => {
    setLogbook([]);
    try {
      localStorage.removeItem('pilots_logbook');
    } catch (e) {}
  };

  // Start active takeoff run on our continuous flight path!
  const handleLaunchFlight = () => {
    // Set takeoff configurations: Brakes engaged on runway, engines down, gear down
    setThrottle(15);
    setFlaps(1); // 15 degrees flaps for takeoff lift
    setGearDeployed(true);
    setBrakesApplied(true);
    setAutopilotActive(false);
    
    // Clear previous chat items, initialize introductory radio call
    const dateStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setComments([
      {
        id: 'init-1',
        timestamp: dateStr,
        speaker: 'atc',
        message: `Radio ATC: "Aero-${selectedPlane.name.substring(0,3).toUpperCase()}, cleared for takeoff Runway 13 Left. Wind is light. Clear skies forward. Climb restricted to FL085."`
      },
      {
        id: 'init-2',
        timestamp: dateStr,
        speaker: 'copilot',
        message: `First Officer: "Integrated Continuous Flight initialized, captain. Set fuel to full capacity. Parking brake is set. Ready to advance throttle to 100% when you are."`
      }
    ]);

    setTelemetry({
      altitude: origin.elevation,
      speed: 0,
      pitch: 0,
      roll: 0,
      heading: origin.runwayHeading,
      verticalSpeed: 0,
      fuelRemaining: selectedPlane.fuelCapacity,
      progress: 0,
      currentLocation: origin.city,
      isCrashed: false,
      crashReason: '',
      isLanded: false,
      activePhase: 'takeoff',
      headingOffset: 0
    });

    setStage('flight');
  };

  const handleStartNextLeg = (nextDestination: Airport) => {
    // Save current destination as the new takeoff origin airfield
    const transitionOrigin = destination;
    setOrigin(transitionOrigin);
    setDestination(nextDestination);
    setSelectingNextLeg(false);
    
    // Fully reset physical cockpit settings & parameters
    setThrottle(15);
    setFlaps(1);
    setGearDeployed(true);
    setBrakesApplied(true);
    setAutopilotActive(false);

    // Dynamic initial radio transmission
    const dateStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setComments([
      {
        id: `next-leg-${Date.now()}-1`,
        timestamp: dateStr,
        speaker: 'atc',
        message: `Radio ATC: "Aero-${selectedPlane.name.substring(0,3).toUpperCase()}, cleared for takeoff Runway 27 Right. Climb authorized straight in route direct to ${nextDestination.city} (${nextDestination.code}). Winds favorable."`
      },
      {
        id: `next-leg-${Date.now()}-2`,
        timestamp: dateStr,
        speaker: 'copilot',
        message: `First Officer: "Transitioning to our next open-world destination. Fuel cell is at 100%. Flight instruments stabilized, gear ready. Clear for takeoff, CAP!"`
      }
    ]);

    setTelemetry({
      altitude: transitionOrigin.elevation,
      speed: 0,
      pitch: 0,
      roll: 0,
      heading: transitionOrigin.runwayHeading,
      verticalSpeed: 0,
      fuelRemaining: selectedPlane.fuelCapacity,
      progress: 0,
      currentLocation: transitionOrigin.city,
      isCrashed: false,
      crashReason: '',
      isLanded: false,
      activePhase: 'takeoff',
      headingOffset: 0
    });

    setStage('flight');
  };

  const addCopilotComment = (msg: string) => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setComments(prev => [
      ...prev,
      {
        id: `copilot-chat-${Date.now()}-${Math.random()}`,
        timestamp: timeStr,
        speaker: 'copilot',
        message: msg
      }
    ]);
  };

  const triggerToiletCrash = () => {
    const reason = "Biological Spill: Bladder emergency limits exceeded! The pilot unfortunately passed out due to agonising distress, slumped forward onto the yoke, and short-circuited instrumentation panel controls.";
    saveFlightToLogbook(false, reason);
    setTelemetry(prev => ({
      ...prev,
      isCrashed: true,
      crashReason: reason
    }));
    setStage('debrief');
  };

  // Strong scope restriction: Autopilot is ONLY permitted during the cruise phase when in the air.
  useEffect(() => {
    if ((stage !== 'flight' || telemetry.activePhase !== 'cruise') && autopilotActive) {
      setAutopilotActive(false);
    }
  }, [stage, telemetry.activePhase, autopilotActive]);

  const handleTakeToiletBreak = () => {
    if (isGoingToToilet || stage !== 'flight' || telemetry.isCrashed || telemetry.isLanded) return;
    
    if (telemetry.activePhase !== 'cruise') {
      addCopilotComment("First Officer: \"Captain, we cannot leave the cockpit or engage autopilot during takeoff roll or landing approach. Autopilot automation is strictly restricted to mid-flight cruising in the air!\"");
      return;
    }

    setIsGoingToToilet(true);
    // Auto-engage autopilot to keep aircraft flying beautifully while pilot is in the lavatory
    setAutopilotActive(true);

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setComments(prev => [
      ...prev,
      {
        id: Math.random().toString(),
        timestamp: timeStr,
        speaker: 'copilot',
        message: `First Officer: "Captain, copy that. I've engaged the digital autopilot hold while you use the flight deck lavatory. Go freshen up, we've got the controls!"`
      }
    ]);

    setTimeout(() => {
      setIsGoingToToilet(false);
      setToiletUrgency(0);
      setToiletOverFlowCounter(0);
      
      const doneTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setComments(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          timestamp: doneTimeStr,
          speaker: 'copilot',
          message: `First Officer: "Welcome back Captain! Systems flush complete, hands-on control ready whenever you are."`
        }
      ]);
    }, 3000);
  };

  // Biological Toilet breaks system: urgency increases from 0% to 100% over 2.5 minutes (150 seconds)
  useEffect(() => {
    if (stage !== 'flight' || telemetry.isCrashed || telemetry.isLanded || isGoingToToilet) {
      if (!isGoingToToilet) {
        setToiletOverFlowCounter(0);
      }
      return;
    }

    const toiletInterval = setInterval(() => {
      let isCriticalEmergency = false;
      setToiletUrgency(prev => {
        const nextUrgency = prev + (100 / 150); // scales to 100% over 2.5 minutes
        const targetUrgency = Math.min(100, nextUrgency);
        if (targetUrgency >= 100) {
          isCriticalEmergency = true;
        }

        // Add chatter warning prompts
        const prevRound = Math.round(prev);
        const nextRound = Math.round(targetUrgency);
        if (prevRound < 50 && nextRound >= 50) {
          addCopilotComment("First Officer: \"Captain, just a heads up, empty restroom is waiting if you need it. Autopilot can lock down key wings hold!\"");
        } else if (prevRound < 80 && nextRound >= 80) {
          addCopilotComment("First Officer: \"Urgency levels are flashing yellow! Recommend using the facilities (T / Use Restroom) soon so we avoid structural cabin hazards!\"");
        } else if (prevRound < 95 && nextRound >= 95) {
          addCopilotComment("First Officer: \"Commander, those warning lights are red hot. Please hit the head immediately before the instruments get wet!\"");
        }

        return targetUrgency;
      });

      if (isCriticalEmergency) {
        setToiletOverFlowCounter(c => {
          const nextC = c + 1;
          if (nextC >= 15) { // 15 seconds limit
            clearInterval(toiletInterval);
            triggerToiletCrash();
          }
          return nextC;
        });
      } else {
        setToiletOverFlowCounter(0);
      }
    }, 1000);

    return () => clearInterval(toiletInterval);
  }, [stage, telemetry.isCrashed, telemetry.isLanded, isGoingToToilet]);

  const handleInitiateDiversion = (divertAirport: Airport) => {
    if (stage !== 'flight' || telemetry.isCrashed || telemetry.isLanded) return;
    
    // Set diversion state
    if (!isDiverted) {
      setOriginalDestinationCode(destination.code); // Remember final goal!
      setIsDiverted(true);
    }
    
    setDestination(divertAirport);

    // Trigger pilot audio comments
    const dateStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setComments(prev => [
      ...prev,
      {
        id: `divert-atc-${Date.now()}`,
        timestamp: dateStr,
        speaker: 'atc',
        message: `Radio ATC: "Aero-${selectedPlane.name.substring(0,3).toUpperCase()}, copy your flight plan change request. Cleared direct to ${divertAirport.name} (${divertAirport.code}). Main runway heading ${divertAirport.runwayHeading}°. Prepare for immediate final approach."`
      },
      {
        id: `divert-copilot-${Date.now()}`,
        timestamp: dateStr,
        speaker: 'copilot',
        message: `First Officer: "Understood CAPTAIN. Diverting enroute course immediately towards emergency landing field at ${divertAirport.city}. Fast-forwarding navigation lines for visual runway touchdown alignment. Flaps and Gear prep is active!"`
      }
    ]);
  };

  // Convert local flights logged to Licensing Rank titles
  const getPilotRank = () => {
    if (pilotPoints === 0) return { title: 'Trainee Cadet', color: 'text-slate-400', desc: 'Complete a successful flight landing to acquire your pilot license.' };
    if (pilotPoints < 2500) return { title: 'Junior Private Pilot', color: 'text-sky-400', desc: 'Possesses legal clearance to navigate single-engine trainers in clear visual weather. Earned by exploring regional flight corridors.' };
    if (pilotPoints < 6000) return { title: 'Commercial Captain', color: 'text-purple-400', desc: 'Certified to pilot heavy multi-engine wide-bodies in challenging IFR storms. Earned by racking up significant regional flight points.' };
    return { title: 'Airliner Flight Commander', color: 'text-amber-500 animate-pulse', desc: 'Aviation Ace. Mastered all intercontinental wind shearing and emergency runway approaches. Highly earned over immense intercontinental flights.' };
  };

  const rank = getPilotRank();

  // Handle touch control drag for mobile yoke steering
  const handleYokeTouchStart = (e: React.TouchEvent) => {
    setIsDraggingYoke(true);
    handleYokeMove(e.touches[0]);
  };

  const handleYokeTouchMove = (e: React.TouchEvent) => {
    if (!isDraggingYoke) return;
    handleYokeMove(e.touches[0]);
  };

  const handleYokeTouchEnd = () => {
    setIsDraggingYoke(false);
    // Spring yoke back to level flight automatically
    setTargetPitch(0);
    setTargetRoll(0);
  };

  // Mouse emulation for yoke dragging (click and drag)
  const handleYokeMouseDown = (e: React.MouseEvent) => {
    setIsDraggingYoke(true);
    handleYokeMove(e);
  };

  const handleYokeMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingYoke) return;
    handleYokeMove(e);
  };

  const handleYokeMouseUp = () => {
    setIsDraggingYoke(false);
    setTargetPitch(0);
    setTargetRoll(0);
  };

  const handleYokeMove = (clientCoords: { clientX: number; clientY: number }) => {
    const container = yokeContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dx = clientCoords.clientX - cx;
    const dy = clientCoords.clientY - cy;

    // Normalise offsets to ratios between -1 and 1
    const halfW = rect.width / 2;
    const halfH = rect.height / 2;
    const nx = Math.min(1, Math.max(-1, dx / halfW));
    const ny = Math.min(1, Math.max(-1, dy / halfH));

    // Map yoke coordinate displacement to pitch and roll limits
    // Dragging yoke down means pulling nose up (Pitch +)
    setTargetPitch(ny * 16);
    setTargetRoll(nx * 32);
  };

  // --- REAL-TIME GREAT CIRCLE NAVIGATION & EMERGENCY DIVERSION CALCULATIONS ---
  const currentLat = origin.lat + (destination.lat - origin.lat) * (telemetry.progress / 100);
  const currentLng = origin.lng + (destination.lng - origin.lng) * (telemetry.progress / 100);

  const totalDistanceNM = getHaversineDistance(origin.lat, origin.lng, destination.lat, destination.lng);
  const remainingDistanceNM = Math.max(0, totalDistanceNM * (1 - telemetry.progress / 100));

  // Great-circle navigation and flight-deck ETE calculations based on direct, non-scaled speedometer speed
  const activeSpeedForCalc = telemetry.speed > 25 ? telemetry.speed : selectedPlane.cruiseSpeed;
  const realEteHoursDecimal = remainingDistanceNM / activeSpeedForCalc;
  const realEteMins = Math.round(realEteHoursDecimal * 60);
  const realEteMinsFormatted = realEteMins % 60;
  const realEteHoursFormatted = Math.floor(realEteMins / 60);

  // Real-time en-route timers (no time compression)
  const simEteSecondsLeft = Math.max(0, Math.round(realEteHoursDecimal * 3600));
  const simEteHours = Math.floor(simEteSecondsLeft / 3600);
  const simEteMins = Math.floor((simEteSecondsLeft % 3600) / 60);
  const simEteSecs = Math.round(simEteSecondsLeft % 60);

  // Projected wall-clock arrival
  const calculatedEta = new Date();
  calculatedEta.setMinutes(calculatedEta.getMinutes() + realEteMins);
  const etaStringStr = calculatedEta.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  // Calculate nearby emergency airstrips sorted by current distances
  const sortedEmergencyAirstrips = AIRPORTS
    .filter(a => a.code !== origin.code && a.code !== destination.code)
    .map(a => {
      const dist = getHaversineDistance(currentLat, currentLng, a.lat, a.lng);
      const divEteDecimal = dist / activeSpeedForCalc;
      const divEteMinsTotal = Math.round(divEteDecimal * 60);
      return { airport: a, distance: dist, eteMins: divEteMinsTotal };
    })
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3); // top 3 closest fields

  const isFuelCritical = (telemetry.fuelRemaining / selectedPlane.fuelCapacity) < 0.35 && selectedPlane.type !== 'glide';

  return (
    <div id="app" className="min-h-screen bg-[#020617] text-slate-100 flex flex-col font-sans transition-colors selection:bg-emerald-600/30">
      
      {/* GLOBAL HEADER BAR */}
      <header className="border-b border-white/10 bg-slate-950/85 backdrop-blur-md px-6 py-4 flex justify-between items-center z-20">
        <div className="flex items-center gap-2.5">
          <div className="bg-gradient-to-tr from-emerald-600 to-sky-500 p-2 rounded-sm text-white shadow-lg shadow-emerald-500/10">
            <PlaneIcon className="w-6 h-6 rotate-45" />
          </div>
          <div>
            <h1 className="text-md font-bold tracking-tight text-white flex items-center gap-1.5 font-mono uppercase">
              AeroPlus Sim
              <span className="text-[8px] font-mono tracking-widest uppercase bg-emerald-950/60 text-emerald-400 border border-emerald-800/60 px-1.5 py-0.5 rounded-sm leading-none">
                MADE BY ENGLOO1904
              </span>
            </h1>
            <p className="text-[9px] text-slate-500 font-mono uppercase tracking-wider">Precision Flight Deck • Made by engloo1904</p>
          </div>
        </div>

        {/* Top telemetry quickbar when flying */}
        {stage !== 'menu' && stage !== 'brief' && stage !== 'debrief' && (
          <div className="hidden sm:flex items-center gap-4 font-mono text-center text-xs select-none">
            <div className="px-3 border-r border-white/10 uppercase font-mono tracking-wider text-[10px]">
              <div className="text-[8px] text-slate-500">POS</div>
              <div className="font-bold text-white max-w-[120px] truncate">{telemetry.currentLocation}</div>
            </div>
            <div className="px-3 border-r border-white/10 uppercase font-mono tracking-wider text-[10px]">
              <div className="text-[8px] text-slate-500">SPD</div>
              <div className="font-bold text-sky-400">{telemetry.speed} KT</div>
            </div>
            <div className="px-3 uppercase font-mono tracking-wider text-[10px]">
              <div className="text-[8px] text-slate-500">ALT</div>
              <div className="font-bold text-emerald-400">{telemetry.altitude.toLocaleString()} FT</div>
            </div>
          </div>
        )}

        {stage !== 'menu' && (
          <button
            onClick={() => setStage('menu')}
            className="text-[10px] bg-slate-900/60 hover:bg-slate-900 border border-white/10 px-3.5 py-1.5 rounded-sm font-mono text-slate-300 transition hover:text-white uppercase tracking-wider flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            HANGAR DASHBOARD
          </button>
        )}
      </header>

      {/* CORE BODY WORKSPACE CONTAINER */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 flex flex-col justify-center">

        {/* ----------------- SCREEN 1: PRE-FLIGHT HANGAR MENU ----------------- */}
        {stage === 'menu' && (
          <div id="hangar-selection-screen" className="flex flex-col gap-8 animate-fade-in">
            
            {/* HERO INTRODUCTION PLATFORM */}
            <div className="bg-slate-950/85 backdrop-blur-md p-6 rounded-sm border border-white/10 text-center relative overflow-hidden flex flex-col items-center shadow-2xl">
              <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-40" />
              <div className="w-12 h-12 bg-emerald-950/40 border border-emerald-700/60 rounded-full flex items-center justify-center text-emerald-400 mb-3 animate-pulse">
                <Award className="w-6 h-6" />
              </div>
              <p className="text-[8px] uppercase font-mono tracking-[0.2em] text-emerald-400 font-semibold mb-1">
                FAA Certified Pilot Status
              </p>
              <h2 className={`text-lg font-bold font-mono uppercase tracking-wider ${rank.color} mb-1.5`}>
                {rank.title}
              </h2>
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed mb-4 font-sans">
                {rank.desc}
              </p>
              <div className="flex flex-wrap gap-4 justify-center text-[9px] font-mono text-slate-500 uppercase tracking-widest">
                <div>LOGGED LANDINGS: <span className="font-bold text-emerald-400">{logbook.filter(l => !l.crashed).length}</span></div>
                <div className="bg-amber-950/40 border border-amber-900/60 px-2 py-0.5 rounded-sm"><span className="text-amber-500 font-extrabold text-[10px]">🏆 {pilotPoints.toLocaleString()} PILOT POINTS</span></div>
                <div>CRASH HISTORIES: <span className="font-bold text-rose-500">{logbook.filter(l => l.crashed).length}</span></div>
              </div>
            </div>

            {/* FLIGHT PATH PLANNER COMPONENT */}
            <AirportSelector
              selectedOrigin={origin}
              selectedDestination={destination}
              onSelectOrigin={setOrigin}
              onSelectDestination={setDestination}
            />

            {/* AIRCRAFT SELECTOR HANGAR BOARD */}
            <div className="flex flex-col gap-4">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono mb-1 flex items-center gap-1.5 border-b border-white/10 pb-3">
                <Sliders className="w-4 h-4 text-emerald-400" />
                Select Aircraft (Hangar Lounge fleet)
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {PLANES.map(plane => (
                  <button
                    key={`plane-${plane.id}`}
                    onClick={() => setSelectedPlane(plane)}
                    className={`text-left p-4 rounded-sm border flex flex-col justify-between transition group h-[210px] select-none ${plane.id === selectedPlane.id ? 'bg-[#090e1a] border-emerald-500/50 shadow-emerald-950/40 shadow-xl' : 'bg-slate-900/40 border-white/10 hover:border-white/20'}`}
                  >
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-500">{plane.type}</span>
                        <PlaneIcon className={`w-3.5 h-3.5 transition ${plane.id === selectedPlane.id ? 'text-emerald-400 rotate-45 scale-110' : 'text-slate-600 group-hover:text-slate-400'}`} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-100 mb-1.5 font-sans leading-none">{plane.name}</h4>
                      <p className="text-[10px] text-slate-400 leading-relaxed font-sans line-clamp-3">{plane.description}</p>
                    </div>

                    {/* Plane Stats indicator meters */}
                    <div className="mt-4 pt-3 border-t border-white/5 flex flex-col gap-1 text-[9px] font-mono text-slate-500 uppercase tracking-wide">
                      <div className="flex justify-between">
                        <span>VMAX SPEED</span> 
                        <span className="font-bold text-slate-300">{plane.maxSpeed} KT</span>
                      </div>
                      <div className="flex justify-between">
                        <span>FUEL CAP</span> 
                        <span className="font-bold text-slate-300">{plane.type === 'glide' ? 'SOLAR-∞' : `${plane.fuelCapacity} G`}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>CONTROLS</span> 
                        <span className="font-bold text-emerald-500 font-mono">{'★'.repeat(plane.maneuverability)}{'☆'.repeat(5-plane.maneuverability)}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* ATMOSPHERIC ENVIRONMENT AND WEATHER CUSTOMISERS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-6 select-none">
              
              {/* Weather setting */}
              <div className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm p-5 flex flex-col gap-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono">
                  Atmospheric weather controls
                </span>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => setWeather('clear')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${weather === 'clear' ? 'bg-emerald-950/20 border-emerald-500 text-emerald-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Sun className="w-4 h-4" />
                    <span className="font-mono text-[8px]">Clear</span>
                  </button>
                  <button
                    onClick={() => setWeather('windy')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${weather === 'windy' ? 'bg-sky-950/20 border-sky-500 text-sky-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Wind className="w-4 h-4 animate-pulse" />
                    <span className="font-mono text-[8px]">Draft</span>
                  </button>
                  <button
                    onClick={() => setWeather('stormy')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${weather === 'stormy' ? 'bg-rose-950/20 border-rose-500 text-rose-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <CloudLightning className="w-4 h-4 text-rose-400 animate-bounce" />
                    <span className="font-mono text-[8px]">Storm</span>
                  </button>
                  <button
                    onClick={() => setWeather('foggy')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${weather === 'foggy' ? 'bg-slate-800 border-slate-505 text-slate-300' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Cloud className="w-4 h-4" />
                    <span className="font-mono text-[8px]">Foggy</span>
                  </button>
                </div>
              </div>

              {/* Time of Day Customizer */}
              <div className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm p-5 flex flex-col gap-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono">
                  Solar chronosphere (Time Of Day)
                </span>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => setTimeOfDay('morning')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${timeOfDay === 'morning' ? 'bg-indigo-950/25 border-indigo-500 text-indigo-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Sunset className="w-4 h-4 text-indigo-400" />
                    <span className="font-mono text-[8px]">Morning</span>
                  </button>
                  <button
                    onClick={() => setTimeOfDay('noon')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${timeOfDay === 'noon' ? 'bg-emerald-950/20 border-emerald-500 text-emerald-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Sun className="w-4 h-4 text-amber-400" />
                    <span className="font-mono text-[8px]">Noonday</span>
                  </button>
                  <button
                    onClick={() => setTimeOfDay('sunset')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${timeOfDay === 'sunset' ? 'bg-orange-950/20 border-orange-500 text-orange-400' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Sunset className="w-4 h-4 text-orange-400" />
                    <span className="font-mono text-[8px]">Sunset</span>
                  </button>
                  <button
                    onClick={() => setTimeOfDay('night')}
                    className={`p-3 rounded-sm border text-xs flex flex-col items-center gap-1.5 transition uppercase tracking-wider font-mono ${timeOfDay === 'night' ? 'bg-slate-800 border-white/30 text-slate-300' : 'bg-slate-900/60 border-white/5 hover:border-white/10 text-slate-400'}`}
                  >
                    <Moon className="w-4 h-4 text-indigo-400" />
                    <span className="font-mono text-[8px]">Midnight</span>
                  </button>
                </div>
              </div>

            </div>

            {/* SELECTION FLIGHT DEPLOYMENT DECISIONS CARDS */}
            <div className="flex flex-col gap-4">
              <button
                onClick={handleLaunchFlight}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white rounded-sm p-6 shadow-lg flex flex-col md:flex-row items-center justify-between font-bold text-sm transition select-none group border border-white/10 uppercase font-mono tracking-widest gap-4"
              >
                <div className="text-left flex flex-col gap-1">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-[#020617] font-bold">MODE 01 — SIMULATION ENGINE</span>
                  <span className="text-base font-extrabold tracking-tight">START CONTINUOUS INTEGRATED FLIGHT</span>
                  <span className="text-[10px] lowercase text-emerald-100 font-normal normal-case font-sans tracking-normal mt-1 leading-relaxed">
                    Pilot a seamless flight from takeoff roll and climb-out, automatically transitioning into cruise navigation landmarks, and concluding with a manually steered glide touchdown landing.
                  </span>
                </div>
                <Play className="w-5 h-5 text-white group-hover:translate-x-1.5 transition shrink-0" />
              </button>
            </div>

            {/* INTEGRATED HISTORICAL LOGBOOK */}
            <div id="logbook-board" className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm p-5 md:p-6 mb-8 select-none">
              <div className="flex justify-between items-center mb-4 border-b border-white/10 pb-3">
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400 font-mono flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-emerald-500" />
                  Aviator Registered Flight Logbooks
                </span>
                {logbook.length > 0 && (
                  <button
                    onClick={handleClearLogbook}
                    className="text-[9px] uppercase tracking-wider font-mono text-rose-500 hover:text-rose-400 transition"
                  >
                    Purge Records
                  </button>
                )}
              </div>

              {logbook.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500 font-mono italic">
                  NO HISTORICAL RECORDS LOGGED IN COCKPIT. SELECT FLIGHT PARAMETERS ABOVE TO BEGIN MISSION.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left font-mono text-[11px] text-slate-405">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-500 uppercase tracking-wider select-none">
                        <th className="pb-2">DATE</th>
                        <th className="pb-2">PLANE CODE</th>
                        <th className="pb-2">SECTOR PATH</th>
                        <th className="pb-2 text-center">DISTANCE</th>
                        <th className="pb-2 pl-4">REMARKS</th>
                        <th className="pb-2 text-right">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {logbook.map(log => (
                        <tr key={log.id} className="hover:bg-slate-900/40">
                          <td className="py-2.5">{log.date}</td>
                          <td className="py-2.5 text-white font-bold">{log.planeName.toUpperCase()}</td>
                          <td className="py-2.5">{log.origin} ➔ {log.destination}</td>
                          <td className="py-2.5 text-center">{log.distance} NM</td>
                          <td className="py-2.5 pl-4 max-w-[200px] truncate text-[11px] text-slate-400">{log.landingRating}</td>
                          <td className="py-2.5 text-right font-bold">
                            {log.crashed ? (
                              <span className="text-rose-500 bg-rose-950/20 px-2 py-0.5 rounded-sm text-[9px] font-mono tracking-wider border border-rose-500/20">COLLISION</span>
                            ) : (
                              <span className="text-emerald-400 bg-emerald-950/20 px-2 py-0.5 rounded-sm text-[9px] font-mono tracking-wider border border-emerald-500/20">SUCCESS</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* BUILD CREDITS BANNER */}
            <div id="developer-credits-section" className="bg-slate-950/60 backdrop-blur-md border border-white/10 rounded-sm p-4 text-center select-none mb-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 font-mono flex items-center justify-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-emerald-400" />
                AeroPlatform Avionics Core
              </p>
              <p className="text-xs text-slate-350 font-sans mt-1.5 leading-relaxed">
                Thank you for piloting! This flight deck's avionics telemetry, continuous routing loops, and custom great-circle calculations were developed and engineered &middot; <span className="font-bold text-white uppercase tracking-wider font-mono text-emerald-400">MADE BY ENGLOO1904</span>
              </p>
            </div>

            {/* YOUTUBE PROMO BANNER */}
            <div id="youtube-promo-section" className="bg-slate-950/60 backdrop-blur-md border border-white/10 rounded-sm p-4 text-center select-none mb-8 flex flex-col items-center justify-center gap-2">
              <a 
                href="https://www.youtube.com/@engloo1904" 
                target="_blank" 
                referrerPolicy="no-referrer"
                rel="noopener noreferrer"
                className="group flex flex-col items-center gap-2 max-w-xl hover:opacity-90 transition"
              >
                <div className="flex items-center gap-1.5 bg-red-950/40 text-red-450 border border-red-500/25 px-3 py-1 rounded-sm text-[10px] uppercase font-mono tracking-widest font-bold group-hover:bg-red-900/30 group-hover:border-red-500/35 transition">
                  <Youtube className="w-4 h-4 text-red-500 fill-red-500" />
                  <span>Subscribe on YouTube</span>
                </div>
                <p className="text-xs text-slate-350 font-sans mt-1 leading-relaxed">
                  Wanna vote for update 1.5 (the passenger update or the OG update) on 29/6/2026 or see new stuff like trailers for my games? Go to <span className="font-bold text-white uppercase tracking-wider font-mono text-red-400">engloo1904</span> on YouTube!
                </p>
              </a>
            </div>

          </div>
        )}

        {/* ----------------- SCREEN 2: ACTIVE FLIGHT GAME SIMULATOR ----------------- */}
        {stage !== 'menu' && stage !== 'brief' && stage !== 'debrief' && (
          <div id="simulation-viewport-screen" className="flex flex-col gap-6 animate-fade-in pb-10 relative">
            
            {/* Beautiful Animated Lavatory Break Overlay */}
            {isGoingToToilet && (
              <div className="absolute inset-x-0 top-0 bottom-0 bg-[#020617]/90 backdrop-blur-lg flex flex-col items-center justify-center z-50 rounded-sm border border-emerald-500/10 text-center select-none">
                <div className="bg-slate-950/90 border border-thin border-white/10 p-8 rounded-sm max-w-sm mx-auto shadow-2xl flex flex-col items-center gap-4">
                  <div className="relative">
                    <div className="w-16 h-16 rounded-full border-4 border-dashed border-cyan-500 animate-spin flex items-center justify-center">
                      <span className="text-2xl">🚽</span>
                    </div>
                  </div>
                  <div>
                    <h3 className="font-mono text-xs uppercase tracking-[0.2em] font-extrabold text-[#38bdf8] animate-pulse">
                      LAVATORY BREAK ACTIVE
                    </h3>
                    <p className="text-[11px] text-slate-400 font-sans mt-2 leading-relaxed">
                      Captain is currently using the flight deck restroom facilities.
                    </p>
                    <p className="text-[10px] text-emerald-400 font-mono mt-3.5 italic">
                      *Flush sound* -- First Officer is holding controls...
                    </p>
                  </div>
                </div>
              </div>
            )}
            
            {/* STAGE HEADER METERS */}
            <div className="bg-slate-950/80 backdrop-blur-md border border-white/10 rounded-sm px-5 py-3.5 flex flex-wrap justify-between items-center gap-4 text-xs select-none">
              <div className="flex flex-wrap items-center gap-3">
                <span className="bg-emerald-950/30 text-emerald-400 font-mono font-bold uppercase rounded-sm px-2.5 py-1.5 border border-emerald-900/35 text-[9px] tracking-wider">
                  PHASE: {stage === 'takeoff' ? 'TAKEOFF ROLL' : stage === 'cruise' ? 'AUTOPILOT CRUISE' : 'LANDING ALIGNMENT'}
                </span>

                <span className="bg-amber-950/40 text-amber-450 font-mono font-bold uppercase rounded-sm px-2.5 py-1.5 border border-amber-800/40 text-[9px] tracking-wider flex items-center gap-1.5 shadow-[0_0_8px_rgba(245,158,11,0.15)] animate-pulse">
                  🏆 SCORE: {pilotPoints.toLocaleString()} PTS
                </span>
                
                {/* Micro compass indicator */}
                <span className="hidden sm:flex items-center gap-1 font-mono text-slate-405 uppercase text-[9px] tracking-wide">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  SECTOR: {origin.code} ➔ {destination.code}
                </span>
              </div>

              {/* Progress Bar of Flight route */}
              <div className="flex-1 max-w-sm flex items-center gap-3 ml-2 font-mono uppercase text-[9px] tracking-wider">
                <span className="text-[10px] text-slate-500 font-semibold">{origin.code}</span>
                <div className="flex-1 bg-[#020617] border border-white/5 h-2 rounded-sm overflow-hidden relative">
                  <div
                    className="bg-emerald-500 h-full transition-all duration-300"
                    style={{ width: `${telemetry.progress}%` }}
                  />
                  {/* Plane Icon locator on progress */}
                  <PlaneIcon
                    className="absolute w-3 h-3 text-white top-1/2 -translate-y-1/2 rotate-90"
                    style={{ left: `calc(${telemetry.progress}% - 6px)` }}
                  />
                </div>
                <span className="text-[10px] text-slate-500 font-semibold">{destination.code} ({Math.round(telemetry.progress)}%)</span>
              </div>
            </div>

            {/* MAIN TWO-COLUMN CONTAINER: Canvas & Chat Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              
              {/* PRIMARY VISUAL SIMULATION & CONTROLE GRID COLUMN */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                     {/* Interactive Simulation Canvas */}
                <FlightCanvas
                  plane={selectedPlane}
                  origin={origin}
                  destination={destination}
                  weather={weather}
                  timeOfDay={timeOfDay}
                  stage={stage}
                  throttle={throttle}
                  flaps={flaps}
                  gearDeployed={gearDeployed}
                  brakesApplied={brakesApplied}
                  autopilotActive={autopilotActive}
                  lightsOn={lightsOn}
                  onUpdateTelemetry={handleUpdateTelemetry}
                  targetPitch={targetPitch}
                  targetRoll={targetRoll}
                />

                {/* Primary Glass-Cockpit HUD */}
                <CockpitDashboard
                  plane={selectedPlane}
                  altitude={telemetry.altitude}
                  speed={telemetry.speed}
                  pitch={telemetry.pitch}
                  roll={telemetry.roll}
                  heading={telemetry.heading}
                  verticalSpeed={telemetry.verticalSpeed}
                  fuelRemaining={telemetry.fuelRemaining}
                  throttle={throttle}
                  flaps={flaps}
                  gearDeployed={gearDeployed}
                  brakesApplied={brakesApplied}
                  onSetThrottle={setThrottle}
                  onSetFlaps={setFlaps}
                  onToggleGear={() => setGearDeployed(g => !g)}
                  onToggleBrakes={() => setBrakesApplied(b => !b)}
                  weather={weather}
                  headingOffset={telemetry.activePhase === 'landing' ? telemetry.headingOffset : undefined}
                  lightsOn={lightsOn}
                  onToggleLights={() => setLightsOn(l => !l)}
                  toiletUrgency={toiletUrgency}
                  toiletOverFlowCounter={toiletOverFlowCounter}
                  onTakeToiletBreak={handleTakeToiletBreak}
                  timeOfDay={timeOfDay}
                />

              </div>

              {/* CO-PILOT CHAT SIDEBAR COLUMN (Gemini Integrated) */}
              <div className="lg:col-span-4 flex flex-col justify-between">
                <CoPilotChat
                  plane={selectedPlane}
                  origin={origin}
                  destination={destination}
                  altitude={telemetry.altitude}
                  speed={telemetry.speed}
                  progress={telemetry.progress}
                  currentLocationName={telemetry.currentLocation}
                  weather={weather}
                  comments={comments}
                  onAddComment={(newComment) => setComments(pre => [...pre, newComment])}
                  radioSpeechEnabled={radioSpeechEnabled}
                  onToggleRadioSpeech={() => setRadioSpeechEnabled(r => !r)}
                />

                {/* ADVANCED DIVERSION & FLIGHT SCHEDULER BOARD */}
                {stage === 'flight' && (
                  <div className="mt-4 bg-[#090e1a]/85 backdrop-blur-md border border-white/10 rounded-sm p-4 select-none font-mono uppercase text-xs">
                    <div className="flex items-center gap-1.5 text-sky-400 font-bold tracking-wider text-[10px] mb-3 border-b border-white/5 pb-2">
                      <Compass className="w-3.5 h-3.5 shrink-0 animate-spin-slow" />
                      Sector Nav & Arrival Scheduler
                    </div>

                    {/* Accurate Timing metrics */}
                    <div className="grid grid-cols-2 gap-2.5 mb-4 text-[11px]">
                      <div className="bg-slate-950/40 p-2 border border-white/5 rounded-sm">
                        <div className="text-slate-500 font-semibold text-[8px] mb-0.5 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 text-sky-500" /> Ground Dist
                        </div>
                        <div className="font-bold text-white tracking-wide">
                          {remainingDistanceNM.toFixed(1)} NM
                        </div>
                      </div>

                      <div className="bg-slate-950/40 p-2 border border-white/5 rounded-sm">
                        <div className="text-slate-500 font-semibold text-[8px] mb-0.5 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-amber-500" /> Est Real ETE
                        </div>
                        <div className="font-bold text-slate-350 tracking-wide text-[10px]">
                          {realEteHoursFormatted > 0 ? `${realEteHoursFormatted}h ` : ''}{realEteMinsFormatted}m
                        </div>
                      </div>

                      <div className="bg-slate-950/40 p-2 border border-white/5 rounded-sm">
                        <div className="text-slate-500 font-semibold text-[8px] mb-0.5 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-emerald-500" /> Proj ETA
                        </div>
                        <div className="font-bold text-emerald-400 font-sans text-xs tracking-tight">
                          {etaStringStr}
                        </div>
                      </div>

                      <div className="bg-slate-950/40 p-2 border border-white/5 rounded-sm">
                        <div className="text-slate-500 font-semibold text-[8px] flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-purple-400" /> Sim ETE Left
                        </div>
                        <div className="font-bold text-purple-400 tracking-wider text-[10px]">
                          {simEteHours > 0 ? `${simEteHours}h ` : ''}{simEteMins}m {simEteSecs}s
                        </div>
                      </div>
                    </div>

                    {/* Real-Time Navigation Legend */}
                    <div className="my-3 text-[9px] text-slate-500 font-mono flex items-center justify-center gap-1 border-y border-white/5 py-2 uppercase select-none">
                      <Clock className="w-3 h-3 text-slate-650" /> Real-time flight telemetry (1:1 clock speed)
                    </div>

                    {/* Low Fuel Warning */}
                    {isFuelCritical && (
                      <div className="bg-rose-950/45 border border-rose-500/30 text-rose-400 p-2.5 rounded-sm flex gap-2 items-start mb-4 text-[10px] tracking-wide animate-pulse">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                        <div>
                          <p className="font-bold text-rose-350">Low Fuel Hazard Warning!</p>
                          <p className="text-[9px] text-rose-400/90 normal-case font-sans leading-normal mt-0.5">
                            Remaining fuel is low. Choose a nearby stopover airport to land safely and refuel.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Nearby Diversion Airfields list */}
                    <div>
                      <div className="text-[8px] text-slate-500 font-bold tracking-[0.12em] mb-2 flex items-center justify-between">
                        <span>Nearby Emergency Airfields</span>
                        {isDiverted && <span className="text-[8.5px] text-amber-500 font-bold">Diverting Active</span>}
                      </div>
                      <div className="flex flex-col gap-1.5">
                        {sortedEmergencyAirstrips.map(({ airport: apt, distance: d, eteMins: m }) => {
                          const dh = Math.floor(m / 60);
                          const dm = m % 60;
                          const isCurrentDest = destination.code === apt.code;
                          return (
                            <div 
                              key={apt.code}
                              className={`border rounded-sm p-1.5 flex justify-between items-center transition ${isCurrentDest ? 'bg-amber-950/30 border-amber-500/30' : 'bg-slate-950/60 hover:bg-slate-950 border-white/5 hover:border-white/10'}`}
                            >
                              <div className="flex-1 min-w-0 pr-1 text-left">
                                <span className="font-bold text-white text-[10.5px]">{apt.code}</span>
                                <span className="text-[8px] text-slate-500 font-semibold ml-1.5 font-sans normal-case inline-block max-w-[85px] truncate align-middle">
                                  {apt.city}
                                </span>
                                <div className="text-[8.5px] text-slate-400 mt-0.5 font-medium">
                                  Dist: {Math.round(d)} NM • ETE: {dh > 0 ? `${dh}h ` : ''}{dm}m
                                </div>
                              </div>
                              <button
                                onClick={() => handleInitiateDiversion(apt)}
                                disabled={isCurrentDest}
                                className={`text-[8.5px] font-bold px-2 py-0.5 rounded-sm transition flex items-center gap-1 ${isCurrentDest ? 'bg-amber-900/40 text-amber-500 border border-amber-500/20 cursor-not-allowed' : 'bg-sky-950 hover:bg-sky-900 border border-sky-600/30 text-sky-450'}`}
                              >
                                🗺️ {isCurrentDest ? 'Active' : 'Divert'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Cruise autopilot helper widget inside Sim */}
                {(stage === 'flight' && telemetry.activePhase === 'cruise') && (
                  <div className="mt-4 bg-slate-950/80 backdrop-blur-md border border-white/10 p-4 rounded-sm flex items-center justify-between font-mono text-xs">
                    <div>
                      <div className="text-emerald-400 font-bold uppercase tracking-[0.15em] text-[9px] mb-0.5">AP CRUISE ASSISTANT</div>
                      <p className="text-[10px] text-slate-400 font-sans leading-relaxed">Autopilot maintains altitude and wings leveling parameters dynamically.</p>
                    </div>
                    <button
                      onClick={() => setAutopilotActive(ap => !ap)}
                      className={`px-3.5 py-2 rounded-sm font-bold text-[9px] uppercase tracking-wider transition ${autopilotActive ? 'bg-emerald-600 text-white hover:bg-emerald-500' : 'bg-slate-900 text-slate-400 border border-white/10 hover:bg-slate-800'}`}
                    >
                      {autopilotActive ? 'AP ACTIVE' : 'ENGAGE AP'}
                    </button>
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ----------------- SCREEN 3: DEBRIEFING TERMINATION SUMMARY ----------------- */}
        {stage === 'debrief' && (
          <div id="debrief-summary-screen" className="max-w-xl w-full mx-auto bg-slate-950/85 backdrop-blur-md border border-white/10 rounded-sm p-6 md:p-8 shadow-2xl text-center select-none animate-fade-in my-8">
            {selectingNextLeg ? (
              <div className="text-left font-mono animate-fade-in">
                <span className="text-[10px] text-amber-500 uppercase tracking-widest font-semibold flex items-center gap-1.5 border-b border-white/10 pb-2.5 mb-4 font-mono">
                  🏆 OPEN-WORLD LEG COUPLING SYSTEM
                </span>
                
                <h3 className="text-sm font-bold text-white mb-2 leading-tight">
                  Set Your Next Flight Corridor
                </h3>
                <p className="text-xs text-slate-400 mb-6 font-sans leading-relaxed">
                  Excellent work, Commander! Your landed airport at <strong className="text-white font-mono">{destination.city} ({destination.code})</strong> has been registered as your current departure base. Choose a target airfield on the transponder network for your next points leg:
                </p>

                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[9px] font-semibold text-slate-400 uppercase tracking-[0.15em] font-mono">
                      Target Airfield Corridor
                    </label>
                    <select
                      id="next-leg-selector"
                      className="w-full bg-slate-900 border border-white/10 rounded-sm p-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                    >
                      {AIRPORTS.filter(a => a.code !== destination.code).map(airport => (
                        <option
                          key={`next-dest-${airport.code}`}
                          value={airport.code}
                          className="bg-slate-950 text-slate-100 font-mono"
                        >
                          {airport.code} ➔ {airport.city} ({airport.country})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 justify-end font-sans text-xs">
                  <button
                    onClick={() => setSelectingNextLeg(false)}
                    className="bg-slate-900 hover:bg-slate-800 px-4 py-2 text-slate-400 hover:text-white border border-white/10 rounded-sm uppercase tracking-wider font-semibold font-mono"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => {
                      const sel = (document.getElementById('next-leg-selector') as HTMLSelectElement)?.value;
                      const nextApt = AIRPORTS.find(a => a.code === sel);
                      if (nextApt) {
                        handleStartNextLeg(nextApt);
                      }
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 px-5 py-2 text-white font-bold rounded-sm uppercase tracking-widest shadow-lg shadow-emerald-500/20 font-mono"
                  >
                    🛫 Take Off Now
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className={`w-14 h-14 rounded-sm mx-auto flex items-center justify-center mb-4 border ${telemetry.isCrashed ? 'bg-rose-950/25 border-rose-500 text-rose-500' : 'bg-emerald-950/20 border-emerald-500 text-emerald-400'}`}>
                  {telemetry.isCrashed ? (
                    <XCircle className="w-8 h-8" />
                  ) : (
                    <CheckCircle className="w-8 h-8 animate-pulse" />
                  )}
                </div>

                <p className="text-[9px] font-mono tracking-[0.2em] text-slate-405 uppercase font-semibold">
                  Commercial Voyage Debriefing Report
                </p>
                <h2 className="text-xl font-bold font-mono uppercase text-white tracking-widest mt-1 mb-2">
                  {telemetry.isCrashed ? 'Hull Collision Incident' : 'Butter Landing Touchdown'}
                </h2>
                
                <p className="text-xs text-slate-400 leading-relaxed font-sans max-w-sm mx-auto mb-6">
                  {telemetry.isCrashed 
                    ? telemetry.crashReason 
                    : isDiverted 
                      ? `Emergency divert approach success! You have landed safely at the stopover airport of ${destination.city} (${destination.code}) with ${Math.round(telemetry.fuelRemaining)} gallons of fuel remaining. Top up your fuel tanks to continue your flight leg to ${originalDestinationCode}.`
                      : `Completed sector flight from ${origin.city} to ${destination.city} successfully inside safety limits remaining ${Math.round(telemetry.fuelRemaining)} gallons of fuel.`
                  }
                </p>

                {/* Score Awarding Card (ONLY if successfully landed) */}
                {!telemetry.isCrashed && lastPointsBreakdown && (
                  <div className="mb-6 p-4 rounded-sm border border-amber-500/30 bg-amber-950/15 max-w-sm mx-auto font-mono text-center shadow-lg shadow-amber-950/20 animate-fade-in select-none">
                    <div className="text-[9px] text-amber-500 tracking-widest font-extrabold uppercase mb-1.5">⭐ DEBRIEF SCORES ⭐</div>
                    <div className="text-xl font-extrabold text-amber-400 animate-pulse">+{lastPointsEarned.toLocaleString()} PILOT POINTS</div>
                    
                    <div className="text-[9px] text-slate-400 mt-3 flex flex-col gap-1.5 text-left uppercase border-t border-white/5 pt-2.5">
                      <div className="flex justify-between">
                        <span>Base Sector Landing</span>
                        <span className="text-slate-250 font-bold">+{lastPointsBreakdown.base}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Great Circle Distance (x1.5)</span>
                        <span className="text-slate-250 font-bold">+{lastPointsBreakdown.distanceBonus}</span>
                      </div>
                      {lastPointsBreakdown.weatherBonus > 0 && (
                        <div className="flex justify-between">
                          <span>Severe Weather challenge</span>
                          <span className="text-slate-250 font-bold">+{lastPointsBreakdown.weatherBonus}</span>
                        </div>
                      )}
                      <div className="text-[10px] text-amber-400 border-t border-white/5 pt-1.5 mt-1 font-bold flex justify-between uppercase">
                        <span>Total Leg Reward</span>
                        <span>+{lastPointsBreakdown.total} PTS</span>
                      </div>
                      <div className="text-[10px] text-slate-500 flex justify-between font-bold">
                        <span>Your Lifetime Score</span>
                        <span className="text-yellow-500 font-extrabold">{pilotPoints.toLocaleString()} PTS</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Flight stats breakdown card */}
                <div className="bg-[#090e1a]/85 border border-white/5 p-4 rounded-sm flex flex-col gap-2.5 font-mono text-xs text-left text-slate-300 max-w-sm mx-auto mb-8 uppercase tracking-wide">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold text-[9px]">Sector Route</span>
                    <span className="font-bold text-white font-mono">{origin.code} ➔ {destination.code}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold text-[9px]">Aircraft Type</span>
                    <span className="font-bold text-white font-mono">{selectedPlane.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold text-[9px]">Touchdown Airspeed</span>
                    <span className="font-bold text-sky-450 font-mono">{telemetry.speed} KT</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold text-[9px]">Last Altitude</span>
                    <span className="font-bold text-emerald-400 font-mono">{telemetry.altitude.toLocaleString()} FT</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 justify-center select-none font-sans items-center">
                  {!telemetry.isCrashed && (
                    <button
                      onClick={() => setSelectingNextLeg(true)}
                      className="bg-amber-600 hover:bg-amber-500 text-white rounded-sm px-5 py-3 font-bold text-xs uppercase tracking-wider transition font-mono shadow-lg shadow-amber-500/20 border border-amber-400/40 animate-pulse"
                    >
                      ✈️ Continue Open-World
                    </button>
                  )}

                  {isDiverted && !telemetry.isCrashed && (
                    <button
                      onClick={handleRefuelAndContinue}
                      className="bg-amber-600 hover:bg-amber-500 text-white rounded-sm px-5 py-3 font-bold text-xs uppercase tracking-wider transition font-mono shadow-lg shadow-amber-500/20 border border-amber-400/40 animate-pulse"
                    >
                      🔋 Refuel & Continue to {originalDestinationCode}
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setStage('menu');
                      setSelectingNextLeg(false);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white rounded-sm px-5 py-3 font-semibold text-xs uppercase tracking-wider transition font-mono shadow-lg shadow-emerald-500/10"
                  >
                    Return to Hangar
                  </button>
                  
                  <button
                    onClick={handleLaunchFlight}
                    className="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 rounded-sm px-5 py-3 font-semibold text-xs uppercase tracking-wider transition font-mono"
                  >
                    Relaunch Leg
                  </button>
                </div>
              </>
            )}

          </div>
        )}

      </main>

      {/* FOOTER BAR */}
      <footer className="border-t border-white/10 bg-slate-950/85 backdrop-blur-md p-4 text-center text-slate-600 font-mono text-[9px] uppercase tracking-widest select-none mt-auto flex flex-col sm:flex-row justify-between items-center gap-2.5 px-6">
        <p>© 2026 AeroPlus Avionics Co. Built with symmetrical balance and high fidelity flight physics.</p>
        <p className="text-emerald-500 font-bold bg-emerald-950/30 px-2 py-1 rounded-sm border border-emerald-500/10">MADE BY ENGLOO1904</p>
      </footer>

    </div>
  );
}
