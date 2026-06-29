/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Airport, Plane, WeatherType, TimeOfDayType, FlightStageType } from '../types';
import { LANDMARKS, getInterpolatedLandmark, AIRPORTS } from '../data';
import { 
  Plane as PlaneIcon, 
  Cloud, 
  Compass, 
  Camera, 
  ShieldAlert, 
  Award, 
  Orbit, 
  Zap, 
  Compass as CompassIcon, 
  MapPin,
  RefreshCw,
  Gauge,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown
} from 'lucide-react';

interface FlightCanvasProps {
  plane: Plane;
  origin: Airport;
  destination: Airport;
  weather: WeatherType;
  timeOfDay: TimeOfDayType;
  stage: FlightStageType;
  throttle: number; // 0 - 100
  flaps: number; // 0, 1, 2
  gearDeployed: boolean;
  brakesApplied: boolean;
  autopilotActive: boolean;
  lightsOn: boolean;
  onUpdateTelemetry: (telemetry: {
    altitude: number;
    speed: number;
    pitch: number;
    roll: number;
    heading: number;
    progress: number;
    verticalSpeed: number;
    fuelRemaining: number;
    currentLocation: string;
    isCrashed: boolean;
    crashReason: string;
    isLanded: boolean;
    activePhase: 'takeoff' | 'cruise' | 'landing';
    headingOffset: number;
  }) => void;
  targetPitch: number; // degrees -20 to 20
  targetRoll: number; // degrees -35 to 35
}

export const FlightCanvas: React.FC<FlightCanvasProps> = ({
  plane,
  origin,
  destination,
  weather,
  timeOfDay,
  stage,
  throttle,
  flaps,
  gearDeployed,
  brakesApplied,
  autopilotActive,
  lightsOn,
  onUpdateTelemetry,
  targetPitch,
  targetRoll
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  // Keep input props in a latest ref to avoid stale closure traps in our 3D loop
  const latestPropsRef = useRef({
    throttle,
    flaps,
    gearDeployed,
    brakesApplied,
    autopilotActive,
    lightsOn,
    targetPitch,
    targetRoll,
    cameraView: 'chase' as 'chase' | 'cockpit' | 'orbit',
    onUpdateTelemetry
  });

  // Camera selection state
  const [cameraView, setCameraView] = useState<'chase' | 'cockpit' | 'orbit'>('chase');

  useEffect(() => {
    latestPropsRef.current = {
      throttle,
      flaps,
      gearDeployed,
      brakesApplied,
      autopilotActive,
      lightsOn,
      targetPitch,
      targetRoll,
      cameraView,
      onUpdateTelemetry
    };
  }, [throttle, flaps, gearDeployed, brakesApplied, autopilotActive, lightsOn, targetPitch, targetRoll, cameraView, onUpdateTelemetry]);
  
  const [stallWarning, setStallWarning] = useState<boolean>(false);
  const [teleportActive, setTeleportActive] = useState<boolean>(false);

  // On-screen touch steering controls for mobile tap to move
  const touchPitchOffsetRef = useRef<number>(0);
  const touchRollOffsetRef = useRef<number>(0);
  const [activeRoll, setActiveRoll] = useState<'left' | 'right' | null>(null);
  const [activePitch, setActivePitch] = useState<'up' | 'down' | null>(null);

  const startSteerRoll = (direction: 'left' | 'right') => {
    setActiveRoll(direction);
    touchRollOffsetRef.current = direction === 'left' ? -28 : 28;
  };
  const stopSteerRoll = () => {
    setActiveRoll(null);
    touchRollOffsetRef.current = 0;
  };

  const startSteerPitch = (direction: 'up' | 'down') => {
    setActivePitch(direction);
    // Pulling up (climbing) is positive targetPitch, diving is negative
    touchPitchOffsetRef.current = direction === 'up' ? 14 : -14;
  };
  const stopSteerPitch = () => {
    setActivePitch(null);
    touchPitchOffsetRef.current = 0;
  };

  // High-frequency physics, telemetry and simulation variables
  const physicsRef = useRef({
    altitude: origin.elevation,
    speed: 0,
    pitch: 0,
    roll: 0,
    heading: origin.runwayHeading,
    progress: 0,
    verticalSpeed: 0,
    fuel: plane.fuelCapacity,
    elapsedSeconds: 0,
    currentLocation: origin.city,
    isCrashed: false,
    crashReason: '',
    isLanded: false,
    stalled: false,
    flightPhase: 'takeoff' as 'takeoff' | 'cruise' | 'landing',
    
    // Coordinates inside 3D space
    headingDeltaX: 0, // Left-right heading drift coordinate
    forwardScrollZ: 0, // Cumulative forward scrolling distance
    
    // Landing metrics
    runwayLinedUp: true,
    papiStatus: 'none',
    runwayDistanceToTouchdown: 2500, // Distance in 3D space to destination runway in landing state
    
    // Orbit camera horizontal/vertical angles
    theta: 0, // horizontal
    phi: 0.2, // vertical altitude
    isDragging: false,
    lastPointerX: 0,
    lastPointerY: 0,
    
    // Active lights trigger
    lightningActive: false,
    lightningTimer: Math.random() * 5 + 3,
  });

  const getRouteTotalDistance = () => {
    const lat1 = origin.lat;
    const lng1 = origin.lng;
    const lat2 = destination.lat;
    const lng2 = destination.lng;
    const R = 3440.065; // Nautical miles
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const routeDistance = getRouteTotalDistance();

  // Handle stage/plane parameter initialisation
  useEffect(() => {
    const p = physicsRef.current;
    p.fuel = plane.fuelCapacity;
    p.isCrashed = false;
    p.isLanded = false;
    p.crashReason = '';
    p.stalled = false;
    p.headingDeltaX = 0;
    p.forwardScrollZ = 0;
    p.flightPhase = 'takeoff';

    p.altitude = origin.elevation;
    p.speed = 0;
    p.progress = 0;
    p.heading = origin.runwayHeading;
    p.runwayDistanceToTouchdown = 2500;
  }, [plane, origin, destination]);

  // Main 3D Three.js game initialization & rendering lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Width and height of the 3D canvas
    const width = container.clientWidth;
    const height = container.clientHeight;

    // --- THREE.JS INITIALIZATION ---
    const scene = new THREE.Scene();
    const activeAirport = physicsRef.current.flightPhase === 'landing' ? destination : origin;

    // Sky backgradient colors
    let skyColorVal = 0x38bdf8;
    if (timeOfDay === 'morning') skyColorVal = 0x4c1d95;
    else if (timeOfDay === 'sunset') skyColorVal = 0xea580c;
    else if (timeOfDay === 'night') skyColorVal = 0x020617;
    scene.background = new THREE.Color(skyColorVal);

    // Weather fog overlay
    if (weather === 'foggy') {
      scene.fog = new THREE.FogExp2(0x64748b, 0.02);
    } else if (weather === 'stormy') {
      scene.fog = new THREE.FogExp2(0x1e293b, 0.006);
    } else {
      scene.fog = new THREE.FogExp2(skyColorVal, 0.001);
    }

    // Camera perspective definition
    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    // --- DYNAMIC 3D LIGHTING PLATFORMS ---
    const ambientLight = new THREE.AmbientLight(0xffffff, timeOfDay === 'night' ? 0.15 : (timeOfDay === 'sunset' || timeOfDay === 'morning' ? 0.4 : 0.75));
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, timeOfDay === 'night' ? 0.2 : 1.2);
    if (timeOfDay === 'morning') sunLight.color.setHex(0xffcb47);
    else if (timeOfDay === 'sunset') sunLight.color.setHex(0xff7c47);
    else if (timeOfDay === 'night') sunLight.color.setHex(0xb0c4de);
    sunLight.position.set(100, 150, -50);
    scene.add(sunLight);

    // --- LANDSCAPE ENVIRONMENT GROUP ---
    const terrainGroup = new THREE.Group();
    scene.add(terrainGroup);

    // Dynamic ground grid plane representing Earth: Designed as beautiful deep blue Ocean waters!
    const groundColor = 0x015891; // Elegant deep sea blue
    
    // Mesh layout
    const groundGeo = new THREE.PlaneGeometry(10000, 10000, 32, 32);
    const groundMat = new THREE.MeshLambertMaterial({ 
      color: groundColor, 
      flatShading: true
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -1.2; // set slightly lower than runway level (y=0) so the runway island can stand above sea level
    terrainGroup.add(groundMesh);

    // Dynamic wave grids (foamy light-blue markers) to provide excellent height/speed cues during ocean flight
    const oceanGrid = new THREE.GridHelper(10000, 100, 0x0ea5e9, 0x0369a1);
    oceanGrid.position.set(0, -1.15, 0);
    terrainGroup.add(oceanGrid);

    // Generate hills, pyramids, skyscrapers and landmarks based on current airports
    const buildRunwayAndAirportGroup = (airport: Airport, groupName: string, initialZPosition: number) => {
      const group = new THREE.Group();
      group.name = groupName;

      // 0. BESPOKE REGIONAL 3D ISLAND LANDMASS SCHEME
      const runwayLength = 800;
      const runwayWidth = 45;

      // Base island variables
      let islandColor = 0x16a34a; // Grass green default
      let islandWidth = 1800;
      let islandHeight = 6;
      let islandLength = runwayLength + 1000;

      if (airport.code === 'JFK') {
        islandColor = 0x475569; // Urban seaport slate grey
        islandWidth = 2200;
      } else if (airport.code === 'LHR') {
        islandColor = 0x15803d; // Deep wet English grass green
        islandWidth = 1900;
      } else if (airport.code === 'HND') {
        islandColor = 0x334155; // Reclaimed Tokyo Bay asphalt concrete
        islandWidth = 2400;
      } else if (airport.code === 'CXI') {
        islandColor = 0xfef08a; // Coral sandy beach yellow
        islandWidth = 1100;
        islandLength = runwayLength + 1200;
      } else if (airport.code === 'HEL') {
        islandColor = 0xf8fafc; // Pristine sub-arctic white snow
        islandWidth = 1800;
      } else if (airport.code === 'PBH') {
        islandColor = 0x78350f; // Himalayan rocky gorge dark mud brown
        islandWidth = 1400;
        islandHeight = 40; // High sheer cliffs
      } else if (airport.code === 'SYD') {
        islandColor = 0x059669; // Botany Bay coast emerald green
        islandWidth = 1600;
      } else if (airport.code === 'CAI') {
        islandColor = 0xd97706; // Rich ochre Sahara desert sand
        islandWidth = 2000;
      } else if (airport.code === 'GIG') {
        islandColor = 0x166534; // Deep tropical jungle green
        islandWidth = 1900;
      } else if (airport.code === 'DXB') {
        islandColor = 0xb45309; // Warm Arabian dune orange
        islandWidth = 2200;
      }

      // Create primary customized regional airport landmass
      const islandGeo = new THREE.BoxGeometry(islandWidth, islandHeight, islandLength);
      const islandMat = new THREE.MeshLambertMaterial({ color: islandColor, flatShading: true });
      const islandMesh = new THREE.Mesh(islandGeo, islandMat);
      islandMesh.position.set(0, -islandHeight / 2 - 0.1, 0); 
      group.add(islandMesh);

      // Add regional auxiliary geography elements directly onto the airfield island
      if (airport.code === 'HND') {
        // Parallel taxiway/runway markings to make Tokyo Haneda look like a massive multi-strip hub
        const taxiwayGeo = new THREE.BoxGeometry(20, 0.25, runwayLength - 100);
        const taxiwayMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
        const taxiwayMesh = new THREE.Mesh(taxiwayGeo, taxiwayMat);
        taxiwayMesh.position.set(-180, 0.05, 0);
        group.add(taxiwayMesh);

        // Add 2 red metal harbor cargo cranes flanking the sea
        const craneMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c }); // Harbor red
        for (let i = 0; i < 2; i++) {
          const craneG = new THREE.Group();
          craneG.position.set(220, 0, -200 + i * 400);

          const mast = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 60, 4), craneMat);
          mast.position.y = 30;
          craneG.add(mast);

          const boom = new THREE.Mesh(new THREE.BoxGeometry(50, 4, 4), craneMat);
          boom.position.set(-15, 60, 0);
          craneG.add(boom);

          group.add(craneG);
        }

        // Reclaimed airport seawall blocks
        const seawallMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
        for (let z = -islandLength/2; z <= islandLength/2; z += 180) {
          const wallL = new THREE.Mesh(new THREE.BoxGeometry(10, 15, 60), seawallMat);
          wallL.position.set(-islandWidth/2 + 5, 5, z);
          group.add(wallL);

          const wallR = new THREE.Mesh(new THREE.BoxGeometry(10, 15, 60), seawallMat);
          wallR.position.set(islandWidth/2 - 5, 5, z);
          group.add(wallR);
        }
      }

      else if (airport.code === 'CXI') {
        // Christmas Island - Turquoise tropical lagoon waters set inside the coral sandy atoll
        const lagoonMat = new THREE.MeshLambertMaterial({ color: 0x06b6d4, flatShading: true }); // Brilliant cyan lagoon
        // Lagoon pools on the left side
        const laguna1 = new THREE.Mesh(new THREE.BoxGeometry(320, 1, 550), lagoonMat);
        laguna1.position.set(-280, 0.1, -150);
        group.add(laguna1);

        const laguna2 = new THREE.Mesh(new THREE.BoxGeometry(300, 1, 400), lagoonMat);
        laguna2.position.set(310, 0.1, 200);
        group.add(laguna2);

        // Add 6 tropical coconut palms along the lagoon beaches
        const woodMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
        const leafMat = new THREE.MeshLambertMaterial({ color: 0x10b981 });
        const palmCoords = [
          { x: -110, z: -100 }, { x: -130, z: 200 }, { x: 120, z: -150 },
          { x: 140, z: 150 }, { x: -150, z: 50 }, { x: 110, z: -50 }
        ];
        palmCoords.forEach(c => {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 28, 6), woodMat);
          trunk.position.set(c.x, 14, c.z);
          trunk.rotation.z = (Math.random() - 0.5) * 0.2;
          group.add(trunk);

          const leaves = new THREE.Mesh(new THREE.SphereGeometry(7, 5, 5), leafMat);
          leaves.position.set(c.x, 28, c.z);
          group.add(leaves);
        });
      }

      else if (airport.code === 'JFK') {
        // New York - Add a secondary parallel concrete taxiway, cargo terminal blocks and hangar
        const taxiwayGeo = new THREE.BoxGeometry(22, 0.25, runwayLength);
        const taxiwayMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
        const taxiwayMesh = new THREE.Mesh(taxiwayGeo, taxiwayMat);
        taxiwayMesh.position.set(130, 0.05, 0);
        group.add(taxiwayMesh);

        // JFK Main Terminal Building
        const termContainer = new THREE.Group();
        termContainer.position.set(-190, 0, -100);

        const term1 = new THREE.Mesh(new THREE.BoxGeometry(110, 24, 70), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
        term1.position.y = 12;
        termContainer.position.set(-200, 0, 100);
        termContainer.add(term1);

        const controlTower = new THREE.Group();
        controlTower.position.set(-200, 0, -250);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 75, 8), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
        shaft.position.y = 37.5;
        const cabin = new THREE.Mesh(new THREE.CylinderGeometry(8, 6, 12, 8), new THREE.MeshLambertMaterial({ color: 0x1e3a8a }));
        cabin.position.y = 81;
        controlTower.add(shaft);
        controlTower.add(cabin);
        group.add(controlTower);
        group.add(termContainer);

        // Floating coastal grassy islets simulating Jamaica Bay
        const bayMat = new THREE.MeshLambertMaterial({ color: 0x0d9488 });
        for (let i = 0; i < 3; i++) {
          const islet = new THREE.Mesh(new THREE.BoxGeometry(320, 2, 320), bayMat);
          islet.position.set(-450 - i * 150, -2, -400 + i * 400);
          group.add(islet);
        }
      }

      else if (airport.code === 'HEL') {
        // Helsinki - Add frozen snowbanks flanking the black runway for high sub-arctic contrast
        const snowbankL = new THREE.Mesh(new THREE.BoxGeometry(50, 2.5, runwayLength + 100), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
        snowbankL.position.set(-runwayWidth / 2 - 25, 1.25, 0);
        group.add(snowbankL);

        const snowbankR = new THREE.Mesh(new THREE.BoxGeometry(50, 2.5, runwayLength + 100), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
        snowbankR.position.set(runwayWidth / 2 + 25, 1.25, 0);
        group.add(snowbankR);

        // Add 12 pine conifer trees directly surrounding the snowy runway
        const woodMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
        const pineMat = new THREE.MeshLambertMaterial({ color: 0x064e3b });
        for (let i = 0; i < 12; i++) {
          const side = i % 2 === 0 ? -160 : 160;
          const zPos = -350 + i * 70;
          const tree = new THREE.Group();
          tree.position.set(side, 0, zPos);

          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 18, 5), woodMat);
          trunk.position.y = 9;
          tree.add(trunk);

          const foliage = new THREE.Mesh(new THREE.ConeGeometry(15, 35, 5), pineMat);
          foliage.position.y = 28;
          tree.add(foliage);

          group.add(tree);
        }
      }

      else if (airport.code === 'PBH') {
        // Bhutan - Sheer vertical rock cliffs flanking the runway, creating a treacherous visual high mountain walls format
        const canyonL = new THREE.Mesh(new THREE.BoxGeometry(350, 50, runwayLength + 800), new THREE.MeshLambertMaterial({ color: 0x451a03, flatShading: true }));
        canyonL.position.set(-390, 25, 0);
        group.add(canyonL);

        const canyonR = new THREE.Mesh(new THREE.BoxGeometry(350, 50, runwayLength + 800), new THREE.MeshLambertMaterial({ color: 0x451a03, flatShading: true }));
        canyonR.position.set(390, 25, 0);
        group.add(canyonR);

        // Buddhist Monastery (Dzong) nestled high on left cliff ledge
        const dzongGroup = new THREE.Group();
        dzongGroup.position.set(-350, 50, -100);

        const base = new THREE.Mesh(new THREE.BoxGeometry(60, 25, 45), new THREE.MeshLambertMaterial({ color: 0xf8fafc })); // White walls
        base.position.y = 12.5;
        dzongGroup.add(base);

        const goldRoof = new THREE.Mesh(new THREE.BoxGeometry(68, 5, 53), new THREE.MeshLambertMaterial({ color: 0xd97706 })); // Tibetan gold/red double roof
        goldRoof.position.y = 25;
        dzongGroup.add(goldRoof);

        const goldSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 12, 4), new THREE.MeshBasicMaterial({ color: 0xfacc15 })); // Gilded tip spire
        goldSpire.position.set(0, 31, 0);
        dzongGroup.add(goldSpire);

        group.add(dzongGroup);
      }

      else if (airport.code === 'SYD') {
        // Sydney - Concrete coastline and a massive 3D styled visual representation of the Sydney Opera House floating on the water
        const operaHouse = new THREE.Group();
        operaHouse.position.set(320, 0, -230);

        // Platform base
        const opBase = new THREE.Mesh(new THREE.BoxGeometry(110, 6, 140), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
        opBase.position.y = 3;
        operaHouse.add(opBase);

        // 3 white shell arches
        const shellMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
        for (let i = 0; i < 3; i++) {
          const shell = new THREE.Mesh(new THREE.ConeGeometry(24 - i * 3, 40 - i * 5, 3, 1, true), shellMat);
          shell.position.set(-15 + i * 20, 20 - i * 2, -10 + i * 15);
          shell.rotation.x = Math.PI / 4;
          shell.rotation.y = Math.PI / 6;
          operaHouse.add(shell);
        }
        group.add(operaHouse);

        // Sydney runways extend right into Botany Bay water bounds, add concrete harbor perimeter
        const seaWall = new THREE.Mesh(new THREE.BoxGeometry(runwayWidth + 30, 2, runwayLength + 100), new THREE.MeshLambertMaterial({ color: 0xd1d5db }));
        seaWall.position.set(0, -0.9, 0);
        group.add(seaWall);
      }



      else if (airport.code === 'LHR') {
        // London Heathrow - High circular arched aircraft terminal block
        const lhrTerm = new THREE.Group();
        lhrTerm.position.set(220, 0, -100);

        const mainTerm = new THREE.Mesh(new THREE.BoxGeometry(110, 26, 90), new THREE.MeshLambertMaterial({ color: 0x475569 }));
        mainTerm.position.y = 13;
        lhrTerm.add(mainTerm);

        // Flared spire control tower representation
        const towerGroup = new THREE.Group();
        towerGroup.position.set(200, 0, 150);
        const tBase = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 80, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }));
        tBase.position.y = 40;
        const tCabin = new THREE.Mesh(new THREE.BoxGeometry(12, 8, 12), new THREE.MeshLambertMaterial({ color: 0x1e293b }));
        tCabin.position.y = 84;
        towerGroup.add(tBase);
        towerGroup.add(tCabin);
        group.add(towerGroup);
        group.add(lhrTerm);
      }

      else if (airport.code === 'CAI') {
        // Cairo - Add some low-level sandstone flat blocks simulating airport base terminals
        const terminalGeo = new THREE.BoxGeometry(115, 14, 60);
        const terminalMat = new THREE.MeshLambertMaterial({ color: 0xdec099 }); // Sandstone color
        const termNode = new THREE.Mesh(terminalGeo, terminalMat);
        termNode.position.set(-200, 7, -150);
        group.add(termNode);
      }

      else if (airport.code === 'DXB') {
        // Dubai - Palm islands waterfront sandy arches
        const crescentGeo = new THREE.BoxGeometry(400, 2, 50);
        const crescentMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
        const crescent = new THREE.Mesh(crescentGeo, crescentMat);
        crescent.position.set(-390, 0.1, -100);
        crescent.rotation.y = Math.PI / 4;
        group.add(crescent);

        // Futuristic steel airport hangars
        const hangarMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
        const hangar = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 70, 8, 1, false, 0, Math.PI), hangarMat);
        hangar.rotation.z = Math.PI / 2;
        hangar.rotation.x = -Math.PI / 2;
        hangar.position.set(190, 0, -50);
        group.add(hangar);
      }

      // 1. STYLED 3D RUNWAY FOR CURRENT AIRPORT
      const runwayGeo = new THREE.BoxGeometry(runwayWidth, 0.3, runwayLength);
      const runwayMat = new THREE.MeshLambertMaterial({ color: 0x1e293b }); // Dark asphalt
      const runwayMesh = new THREE.Mesh(runwayGeo, runwayMat);
      runwayMesh.position.set(0, 0.1, 0); // Local center of group
      group.add(runwayMesh);

      // Runway white painted strip markers
      const totalStrips = 12;
      const stripGeo = new THREE.PlaneGeometry(2, 6);
      const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
      for (let i = 0; i < totalStrips; i++) {
        const stripMesh = new THREE.Mesh(stripGeo, stripMat);
        stripMesh.rotation.x = -Math.PI / 2;
        const localZ = -runwayLength / 2 + (runwayLength / (totalStrips - 1)) * i;
        stripMesh.position.set(0, 0.16, localZ);
        group.add(stripMesh);
      }

      // Runway blinking navigational perimeter lights
      const lightGeo = new THREE.SphereGeometry(0.5, 6, 6);
      const blueLightMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
      const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
      const whiteLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      for (let z = -runwayLength / 2; z <= runwayLength / 2; z += 60) {
        const lLight = new THREE.Mesh(lightGeo, z === -runwayLength / 2 ? greenLightMat : (z === runwayLength / 2 ? redLightMat : blueLightMat));
        lLight.position.set(-runwayWidth / 2 - 1, 0.4, z);
        group.add(lLight);

        const rLight = new THREE.Mesh(lightGeo, z === -runwayLength / 2 ? greenLightMat : (z === runwayLength / 2 ? redLightMat : blueLightMat));
        rLight.position.set(runwayWidth / 2 + 1, 0.4, z);
        group.add(rLight);
      }

      // PAPI GLIDEPATH BEACONS (4 physical boxes on the side indicating slope)
      const papiBoxGeo = new THREE.BoxGeometry(1.5, 1.2, 1.5);
      const papiOffMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

      for (let i = 0; i < 4; i++) {
        const pBox = new THREE.Mesh(papiBoxGeo, papiOffMat);
        // Position next to touchdown zone (around 120m down runway surface)
        pBox.position.set(-runwayWidth / 2 - 10 - i * 3, 0.6, 120);
        
        // Dynamic bulb sphere
        const papiBulb = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), whiteLightMat.clone());
        papiBulb.name = `papi_bulb_${i}`;
        papiBulb.position.set(0, 0, 1);
        pBox.add(papiBulb);
        
        group.add(pBox);
      }

      // 2. SPAWN DISTINCTIVE 3D REGIONAL LANDMARKS
      if (airport.code === 'CAI') {
        const pyramidGeo = new THREE.ConeGeometry(50, 75, 4);
        const pyramidMat = new THREE.MeshLambertMaterial({ color: 0xd97706, flatShading: true });
        const pyramidCoords = [
          { x: -220, y: 37, z: -400 },
          { x: 260, y: 37, z: -550 },
          { x: -350, y: 37, z: -700 }
        ];
        pyramidCoords.forEach(c => {
          const pyramid = new THREE.Mesh(pyramidGeo, pyramidMat);
          pyramid.position.set(c.x, c.y, c.z);
          group.add(pyramid);
        });
      }

      else if (airport.code === 'DXB') {
        const bldgMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8, flatShading: true });
        for (let i = 0; i < 18; i++) {
          const h = 50 + Math.random() * 120;
          const w = 15 + Math.random() * 20;
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bldgMat);
          const sideX = i % 2 === 0 ? -120 - Math.random() * 250 : 120 + Math.random() * 250;
          const localZ = -runwayLength / 2 - Math.random() * 900;
          bldg.position.set(sideX, h / 2, localZ);
          group.add(bldg);
        }

        const burjMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0, flatShading: true });
        const burjGroup = new THREE.Group();
        burjGroup.position.set(300, 0, -450);

        const piece1 = new THREE.Mesh(new THREE.CylinderGeometry(25, 40, 100, 8), burjMat);
        piece1.position.y = 50;
        burjGroup.add(piece1);

        const piece2 = new THREE.Mesh(new THREE.CylinderGeometry(15, 25, 120, 8), burjMat);
        piece2.position.y = 150;
        burjGroup.add(piece2);

        const piece3 = new THREE.Mesh(new THREE.CylinderGeometry(2, 12, 110, 8), burjMat);
        piece3.position.y = 260;
        burjGroup.add(piece3);

        group.add(burjGroup);
      }

      else if (airport.code === 'HND') {
        const fujiCone = new THREE.Mesh(new THREE.ConeGeometry(180, 220, 16), new THREE.MeshLambertMaterial({ color: 0x475569, flatShading: true }));
        fujiCone.position.set(-600, 110, -800);
        const snowCap = new THREE.Mesh(new THREE.CylinderGeometry(10, 60, 45, 16, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff }));
        snowCap.position.y = 88;
        fujiCone.add(snowCap);
        group.add(fujiCone);
      }

      else if (airport.code === 'CXI') {
        // Kiribati - Palm trees and tropical azure lagoons
        const tropicalGroup = new THREE.Group();
        tropicalGroup.position.set(-180, 0, -400);
        // Create 5 palm trees
        for (let i = 0; i < 5; i++) {
          const xOffset = i * 60;
          const zOffset = Math.sin(i) * 40;
          const palmTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 3, 40, 8), new THREE.MeshLambertMaterial({ color: 0x78350f }));
          palmTrunk.position.set(xOffset, 20, zOffset);
          palmTrunk.rotation.z = (Math.random() - 0.5) * 0.15;
          tropicalGroup.add(palmTrunk);
          
          // Palm leaves
          const leavesGroup = new THREE.Group();
          leavesGroup.position.set(xOffset, 40, zOffset);
          for (let j = 0; j < 6; j++) {
            const rotY = (j * Math.PI) / 3;
            // green leaf blade
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(18, 1, 4), new THREE.MeshLambertMaterial({ color: 0x10b981 }));
            leaf.position.x = 8;
            leaf.rotation.y = rotY;
            leaf.rotation.z = -0.2;
            leavesGroup.add(leaf);
          }
          tropicalGroup.add(leavesGroup);
        }
        group.add(tropicalGroup);
      }

      else if (airport.code === 'HEL') {
        // Finland - Dense evergreen pine forests and snowy mounds
        const forestGroup = new THREE.Group();
        forestGroup.position.set(200, 0, -500);
        for (let i = 0; i < 8; i++) {
          const xOffset = (i % 2) * 50 - 25;
          const zOffset = i * 80;
          
          const pineTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1, 2, 15, 6), new THREE.MeshLambertMaterial({ color: 0x5c4033 }));
          pineTrunk.position.set(xOffset, 7.5, zOffset);
          forestGroup.add(pineTrunk);
          
          const greenCone = new THREE.Mesh(new THREE.ConeGeometry(18, 45, 6), new THREE.MeshLambertMaterial({ color: 0x064e3b }));
          greenCone.position.set(xOffset, 32.5, zOffset);
          forestGroup.add(greenCone);
          
          // Snow capping
          const capCone = new THREE.Mesh(new THREE.ConeGeometry(10, 15, 6), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
          capCone.position.set(xOffset, 48, zOffset);
          forestGroup.add(capCone);
        }
        group.add(forestGroup);
      }

      else if (airport.code === 'PBH') {
        // Bhutan - Towering peaks flanking both sides of the touchdown runway
        const mountainGroup = new THREE.Group();
        // Left flank mountain
        const mountain1 = new THREE.Mesh(new THREE.ConeGeometry(380, 520, 5), new THREE.MeshLambertMaterial({ color: 0x1e293b, flatShading: true }));
        mountain1.position.set(-600, 260, -700);
        mountainGroup.add(mountain1);
        
        // Snow peaks on left mountain
        const snowPeak1 = new THREE.Mesh(new THREE.ConeGeometry(120, 160, 5), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
        snowPeak1.position.set(-600, 440, -700);
        mountainGroup.add(snowPeak1);

        // Right flank mountain
        const mountain2 = new THREE.Mesh(new THREE.ConeGeometry(420, 550, 5), new THREE.MeshLambertMaterial({ color: 0x334155, flatShading: true }));
        mountain2.position.set(650, 275, -500);
        mountainGroup.add(mountain2);

        const snowPeak2 = new THREE.Mesh(new THREE.ConeGeometry(140, 180, 5), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
        snowPeak2.position.set(650, 460, -500);
        mountainGroup.add(snowPeak2);

        group.add(mountainGroup);
      }

      else if (airport.code === 'SYD') {
        const bridgeGroup = new THREE.Group();
        bridgeGroup.position.set(-350, 0, -300);
        const archGeo = new THREE.TorusGeometry(80, 4, 12, 48, Math.PI);
        const archMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
        const arch = new THREE.Mesh(archGeo, archMat);
        arch.position.y = 0;
        arch.rotation.y = Math.PI / 2;
        bridgeGroup.add(arch);
        group.add(bridgeGroup);
      }

      else if (airport.code === 'JFK') {
        // New York - Towering financial skyscraper buildings and Statue of Liberty
        const nyGroup = new THREE.Group();
        
        // Spawn 5 detailed skyline buildings on the left side of the runway
        const bldgMatMain = new THREE.MeshLambertMaterial({ color: 0x475569, flatShading: true });
        
        for (let i = 0; i < 5; i++) {
          const h = 70 + i * 25;
          const w = 22 + i * 2;
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), bldgMatMain);
          // Set building positions flanking left
          bldg.position.set(-180 - i * 40, h / 2, -150 - i * 90);
          nyGroup.add(bldg);
          
          // Little spire on top
          const spireSep = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 15, 4), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
          spireSep.position.set(-180 - i * 40, h + 7.5, -150 - i * 90);
          nyGroup.add(spireSep);
        }
        
        // Statue of Liberty on the right side of the runway
        const libertyGroup = new THREE.Group();
        libertyGroup.position.set(190, 0, -350);
        
        // Pedestal base
        const pedestal = new THREE.Mesh(new THREE.BoxGeometry(25, 18, 25), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
        pedestal.position.y = 9;
        libertyGroup.add(pedestal);
        
        // Lady Liberty body (cone)
        const bodyGeo = new THREE.ConeGeometry(8, 26, 6);
        const bodyMat = new THREE.MeshLambertMaterial({ color: 0x5eead4 }); // Aquamarine copper green
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 31;
        libertyGroup.add(body);
        
        // Crown/head
        const head = new THREE.Mesh(new THREE.SphereGeometry(4, 6, 6), bodyMat);
        head.position.y = 45;
        libertyGroup.add(head);
        
        // Raised torch arm
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2, 14, 2), bodyMat);
        arm.position.set(3, 49, 1);
        arm.rotation.z = -0.2;
        libertyGroup.add(arm);
        
        // Golden Torch
        const torch = new THREE.Mesh(new THREE.SphereGeometry(3, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        torch.position.set(4, 57, 1);
        libertyGroup.add(torch);
        
        nyGroup.add(libertyGroup);
        group.add(nyGroup);
      }

      else if (airport.code === 'LHR') {
        // London Heathrow - Stylized Big Ben and the London Eye Ferris wheel
        const londonGroup = new THREE.Group();
        
        // Big Ben Tower on the left side
        const bigBenGroup = new THREE.Group();
        bigBenGroup.position.set(-180, 0, -300);
        
        // Tower Shaft
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(16, 90, 16), new THREE.MeshLambertMaterial({ color: 0xebd2b0 }));
        shaft.position.y = 45;
        bigBenGroup.add(shaft);
        
        // Clock Face Sections
        const clockHead = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 20), new THREE.MeshLambertMaterial({ color: 0xdec099 }));
        clockHead.position.y = 96;
        bigBenGroup.add(clockHead);
        
        // Mini dials on four sides
        const dialGeo = new THREE.CylinderGeometry(5, 5, 1, 8);
        dialGeo.rotateX(Math.PI / 2);
        const dialMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const dialFront = new THREE.Mesh(dialGeo, dialMat);
        dialFront.position.set(0, 96, 10.1);
        bigBenGroup.add(dialFront);
        
        // Spire cap
        const spire = new THREE.Mesh(new THREE.ConeGeometry(9, 24, 4), new THREE.MeshLambertMaterial({ color: 0xb45309 }));
        spire.position.y = 114;
        bigBenGroup.add(spire);
        
        londonGroup.add(bigBenGroup);
        
        // London Eye on the right side
        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(190, 45, -350);
        
        // Giant wheel ring
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(38, 2, 8, 36), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
        wheel.rotation.y = Math.PI / 2.3; // slightly angled for cool visual aspect
        eyeGroup.add(wheel);
        
        // Support struts holding the wheel from center
        const supportL = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 50, 4), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
        supportL.position.set(0, -23, -5);
        supportL.rotation.z = 0.2;
        eyeGroup.add(supportL);
        
        const supportR = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.5, 50, 4), new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
        supportR.position.set(0, -23, 5);
        supportR.rotation.z = -0.2;
        eyeGroup.add(supportR);
        
        londonGroup.add(eyeGroup);
        group.add(londonGroup);
      }

      else if (airport.code === 'GIG') {
        // Rio de Janeiro - Sugarloaf mountain cone and Corcovado Peak with Christ the Redeemer
        const rioGroup = new THREE.Group();
        
        // Sugarloaf mountain on Left side (massive green/gray dome)
        const sugarloafGeo = new THREE.CylinderGeometry(20, 110, 150, 8);
        const sugarloafMat = new THREE.MeshLambertMaterial({ color: 0x15803d, flatShading: true }); // thick jungle green
        const sugarloaf = new THREE.Mesh(sugarloafGeo, sugarloafMat);
        sugarloaf.position.set(-300, 75, -500);
        rioGroup.add(sugarloaf);
        
        // Corcovado Peak on Right side
        const corcovado = new THREE.Mesh(new THREE.ConeGeometry(90, 140, 5), new THREE.MeshLambertMaterial({ color: 0x166534, flatShading: true }));
        corcovado.position.set(240, 70, -380);
        rioGroup.add(corcovado);
        
        // Christ the Redeemer Statue standing on top of Corcovado Peak
        const redeemerGroup = new THREE.Group();
        redeemerGroup.position.set(240, 140, -380);
        
        // Base pedestal
        const rPedestal = new THREE.Mesh(new THREE.BoxGeometry(8, 7, 8), new THREE.MeshLambertMaterial({ color: 0x64748b }));
        rPedestal.position.y = 3.5;
        redeemerGroup.add(rPedestal);
        
        // Body
        const rBody = new THREE.Mesh(new THREE.CylinderGeometry(2, 3.5, 20, 6), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
        rBody.position.y = 15;
        redeemerGroup.add(rBody);
        
        // Outspread Arms
        const rArms = new THREE.Mesh(new THREE.BoxGeometry(26, 1.8, 1.8), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
        rArms.position.y = 21;
        redeemerGroup.add(rArms);
        
        // Head
        const rHead = new THREE.Mesh(new THREE.SphereGeometry(2, 6, 6), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
        rHead.position.y = 26;
        redeemerGroup.add(rHead);
        
        rioGroup.add(redeemerGroup);
        group.add(rioGroup);
      }



      group.position.set(0, 0, initialZPosition);
      return group;
    };

    const createEnvironmentObjects = () => {
      // Clear existing terrain indicators leaving the ground plane
      while (terrainGroup.children.length > 1) {
        terrainGroup.remove(terrainGroup.children[1]);
      }

      // Build takeoff origin group
      const originGroup = buildRunwayAndAirportGroup(origin, "origin_group", 100);
      terrainGroup.add(originGroup);

      // Build landing destination group
      const destinationGroup = buildRunwayAndAirportGroup(destination, "destination_group", -2500);
      terrainGroup.add(destinationGroup);

      // Add default decorative landscape hills & mountains for realistic parallax
      let hillColor = 0x14532d; // Green hills by default
      if (origin.code === 'CAI' || origin.code === 'DXB' || destination.code === 'CAI' || destination.code === 'DXB') {
        hillColor = 0x92400e; // Desert mountains
      }

      const hillGeo = new THREE.ConeGeometry(120, 180, 4);
      const hillMat = new THREE.MeshLambertMaterial({ color: hillColor, flatShading: true });
      
      for (let i = 0; i < 20; i++) {
        const hill = new THREE.Mesh(hillGeo, hillMat);
        const sideX = i % 2 === 0 ? -400 - Math.random() * 500 : 400 + Math.random() * 500;
        const coordZ = -1500 + (3000 / 19) * i;
        hill.position.set(sideX, 90, coordZ);
        terrainGroup.add(hill);
      }
    };

    createEnvironmentObjects();

    // --- PROCEDURAL 3D AIRPLANE MODEL ---
    // Beautiful detailed flight-hardware representation
    const aircraftGroup = new THREE.Group();
    scene.add(aircraftGroup);

    // Primary fuselage cylindrical body
    const bodyMatColor = plane.type === 'fighter' ? 0x51515e : (plane.type === 'commercial' ? 0xffffff : 0x0ea5e9);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyMatColor, roughness: 0.1 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.15 });
    
    // Core cylinder
    const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 22, 12), bodyMat);
    fuselage.rotation.x = Math.PI / 2;
    aircraftGroup.add(fuselage);

    // Rounded aircraft nose cone
    const noseGeo = new THREE.ConeGeometry(2, 5, 12);
    const noseMesh = new THREE.Mesh(noseGeo, bodyMat);
    noseMesh.rotation.x = -Math.PI / 2;
    noseMesh.position.set(0, 0, -13.5); // face forward in negative Z
    aircraftGroup.add(noseMesh);

    // Swept Left and Right Wings
    const wingLength = plane.type === 'commercial' ? 52 : (plane.type === 'fighter' ? 24 : 32);
    const wingWidth = plane.type === 'commercial' ? 6 : (plane.type === 'fighter' ? 7 : 4.5);
    const wingsGeo = new THREE.BoxGeometry(wingLength, 0.3, wingWidth);
    const wingsMesh = new THREE.Mesh(wingsGeo, bodyMat);
    wingsMesh.position.set(0, 0, -2);
    aircraftGroup.add(wingsMesh);

    // Navigational lights on wings (Red on Left wing-tip, Green on Right wing-tip)
    const bulbGeo = new THREE.SphereGeometry(0.3, 6, 6);
    const leftWingTipLight = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    leftWingTipLight.position.set(-wingLength / 2, 0.2, -2);
    aircraftGroup.add(leftWingTipLight);

    const rightWingTipLight = new THREE.Mesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    rightWingTipLight.position.set(wingLength / 2, 0.2, -2);
    aircraftGroup.add(rightWingTipLight);

    // Tail finite stabilizers
    const tailGeo = new THREE.BoxGeometry(1.5, 6, 4);
    const tailMesh = new THREE.Mesh(tailGeo, bodyMat);
    tailMesh.position.set(0, 3, 9);
    aircraftGroup.add(tailMesh);

    const horizontalStabilizerGeo = new THREE.BoxGeometry(wingLength * 0.35, 0.2, 3);
    const horizontalStabilizerMesh = new THREE.Mesh(horizontalStabilizerGeo, bodyMat);
    horizontalStabilizerMesh.position.set(0, 0.5, 9.5);
    aircraftGroup.add(horizontalStabilizerMesh);

    // Cockpit windscreen glass visor
    const visorMat = new THREE.MeshLambertMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.70 });
    const visorMesh = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.6, 3), visorMat);
    visorMesh.position.set(0, 1.7, -9.5);
    aircraftGroup.add(visorMesh);

    // Spinning Front Propeller Rotor (for propeller Cessna class)
    let propellerMesh: THREE.Mesh | null = null;
    if (plane.type === 'propeller') {
      const propGroup = new THREE.Group();
      propGroup.position.set(0, 0, -16.2);
       
      const noseTipSpinner = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), chromeMat);
      propGroup.add(noseTipSpinner);

      const rotorsGeo = new THREE.BoxGeometry(10, 0.6, 0.15);
      const rotorMat = new THREE.MeshLambertMaterial({ color: 0x000212 });
      propellerMesh = new THREE.Mesh(rotorsGeo, rotorMat);
      propGroup.add(propellerMesh);
      aircraftGroup.add(propGroup);
    }

    // Jet engine twin exhaust flame rings (for F22 fighter jet class)
    let engineFlameMesh: THREE.Mesh | null = null;
    if (plane.type === 'fighter') {
      const flameGeo = new THREE.ConeGeometry(1.2, 5, 8);
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xff4500, transparent: true, opacity: 0.75 });
      engineFlameMesh = new THREE.Mesh(flameGeo, flameMat);
      engineFlameMesh.rotation.x = -Math.PI / 2;
      engineFlameMesh.position.set(0, 0, 13.5);
      aircraftGroup.add(engineFlameMesh);
    }

    // Landing Gear Wheel Meshes
    const lGearGroup = new THREE.Group();
    const shaftGeo = new THREE.CylinderGeometry(0.15, 0.15, 3.2, 6);
    const wheelGeo = new THREE.CylinderGeometry(0.7, 0.7, 0.5, 8);
    const rubberMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });

    wheelGeo.rotateZ(Math.PI / 2);

    const frontShaft = new THREE.Mesh(shaftGeo, chromeMat);
    frontShaft.position.set(0, -1.6, -7);
    const frontWheel = new THREE.Mesh(wheelGeo, rubberMat);
    frontWheel.position.set(0, -3.2, -7);
    lGearGroup.add(frontShaft);
    lGearGroup.add(frontWheel);

    const leftShaft = new THREE.Mesh(shaftGeo, chromeMat);
    leftShaft.position.set(-4, -1.6, 2);
    const leftWheel = new THREE.Mesh(wheelGeo, rubberMat);
    leftWheel.position.set(-4, -3.2, 2);
    lGearGroup.add(leftShaft);
    lGearGroup.add(leftWheel);

    const rightShaft = new THREE.Mesh(shaftGeo, chromeMat);
    rightShaft.position.set(4, -1.6, 2);
    const rightWheel = new THREE.Mesh(wheelGeo, rubberMat);
    rightWheel.position.set(4, -3.2, 2);
    lGearGroup.add(rightShaft);
    lGearGroup.add(rightWheel);

    aircraftGroup.add(lGearGroup);

    // --- CLOUDS FLOATING ATMOSPHERE meshes ---
    const cloudClusterGroup = new THREE.Group();
    scene.add(cloudClusterGroup);

    const cloudPuffyGeo = new THREE.SphereGeometry(14, 12, 12);
    const cloudMat = new THREE.MeshLambertMaterial({ 
      color: 0xffffff, 
      transparent: true, 
      opacity: weather === 'stormy' ? 0.38 : 0.76 
    });
    
    const cloudsArray: Array<{ mesh: THREE.Group; velocityZ: number }> = [];

    for (let i = 0; i < 18; i++) {
      const singleCloudGroup = new THREE.Group();
      
      const sphereCount = 3 + Math.floor(Math.random() * 4);
      for (let s = 0; s < sphereCount; s++) {
        const sphereMesh = new THREE.Mesh(cloudPuffyGeo, cloudMat);
        sphereMesh.position.set(
          (s - sphereCount / 2) * 12,
          Math.sin(s) * 3,
          Math.cos(s) * 4
        );
        const randomScale = 0.5 + Math.random() * 1.0;
        sphereMesh.scale.set(randomScale, randomScale * 0.7, randomScale);
        singleCloudGroup.add(sphereMesh);
      }

      // Generate random positioning high in air Z corridor
      singleCloudGroup.position.set(
        -250 + Math.random() * 500,
        150 + Math.random() * 160,
        -800 + Math.random() * 1200
      );

      cloudClusterGroup.add(singleCloudGroup);
      cloudsArray.push({
        mesh: singleCloudGroup,
        velocityZ: 4 + Math.random() * 8
      });
    }

    // --- RAIN PARTICLES STYLED DIRECTORY ---
    let rainParticlesMesh: THREE.Points | null = null;
    if (weather === 'rain' || weather === 'stormy') {
      const rainCount = 400;
      const rGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(rainCount * 3);
      
      for (let i = 0; i < rainCount * 3; i += 3) {
        positions[i] = -150 + Math.random() * 300;
        positions[i + 1] = 50 + Math.random() * 180;
        positions[i + 2] = -200 + Math.random() * 400;
      }

      rGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const rMat = new THREE.PointsMaterial({ 
        color: 0x7dd3fc, 
        size: 0.8, 
        transparent: true, 
        opacity: 0.65 
      });
      rainParticlesMesh = new THREE.Points(rGeo, rMat);
      scene.add(rainParticlesMesh);
    }

    // --- DRAG CONTROL REMOVED PER USER MANDATE ---
    // Pointer drag listeners have been removed, ensuring camera views are solid and do not tilt upon accidental drag.

    // Frame resize updater
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // --- GAME LOOP ---
    let animationId: number;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const p = physicsRef.current;
      
      // Only execute updates if not crashed
      if (!p.isCrashed) {
        updatePhysics(dt);

        // --- UPDATE 3D GRAPHICS MANIPULATIONS FROM STATE ---
        // Retract or deploy landing gear wheels
        const targetGearY = gearDeployed ? 0 : 3.5;
        lGearGroup.position.y += (targetGearY - lGearGroup.position.y) * 0.05;

        // Propeller spin speed
        if (propellerMesh) {
          propellerMesh.rotation.z += (throttle * 0.40) * 0.4 + 0.15;
        }

        // Tail burner combustion flames length scaling
        if (engineFlameMesh) {
          const flameScaleZ = (throttle / 100) * 4.0;
          engineFlameMesh.scale.set(1, 1, Math.max(0.1, flameScaleZ));
          engineFlameMesh.visible = throttle > 10;
        }

        // --- SCENERY CO-ORDINATE SCROLL DECORATIONS ---
        p.forwardScrollZ += p.speed * 0.60 * dt; // simulated Z coordinate progress
        
        // Horizontal drift based on banking steering turns
        p.headingDeltaX += Math.sin((p.roll * Math.PI) / 180) * p.speed * 0.08 * dt;

        // Apply visual updates to terrain elements
        terrainGroup.position.x = -p.headingDeltaX;
        
        // Runway alignments inside Z corridors using origin and destination groups
        const originGroup = scene.getObjectByName("origin_group");
        const destinationGroup = scene.getObjectByName("destination_group");

        if (p.flightPhase === 'takeoff') {
          if (originGroup) {
            originGroup.position.set(0, 0, 100 + p.forwardScrollZ);
          }
          if (destinationGroup) {
            destinationGroup.position.set(0, -500, 0); // hide in takeoff
          }
        } else if (p.flightPhase === 'landing') {
          if (originGroup) {
            originGroup.position.set(0, -500, 0); // hide in landing
          }
          if (destinationGroup) {
            const remainingNM = 100 - p.progress; // 15% distance remaining
            p.runwayDistanceToTouchdown = (remainingNM / 15) * 2000;
            destinationGroup.position.set(0, 0, -p.runwayDistanceToTouchdown);
          }
        } else {
          // Cruise: hide both!
          if (originGroup) originGroup.position.set(0, -500, 0);
          if (destinationGroup) destinationGroup.position.set(0, -500, 0);
        }

        // Refresh approach PAPI glideslope bulbs dynamically
        for (let i = 0; i < 4; i++) {
          const bulb = scene.getObjectByName(`papi_bulb_${i}`) as THREE.Mesh;
          if (bulb) {
            const m = bulb.material as THREE.MeshBasicMaterial;
            if (p.papiStatus === 'high') {
              m.color.setHex(0xffffff); // 4 White
            } else if (p.papiStatus === 'low') {
              m.color.setHex(0xef4444); // 4 Red
            } else if (p.papiStatus === 'ideal') {
              // 2 White, 2 Red
              m.color.setHex(i < 2 ? 0xffffff : 0xef4444);
            } else {
              m.color.setHex(0xcbd5e1);
            }
          }
        }

        // Reposition individual landmarks Z offsets to align with relative ground scrolling
        let envChildIndex = 0;
        terrainGroup.children.forEach((child) => {
          if (child !== groundMesh && child.name !== 'origin_group' && child.name !== 'destination_group' && !child.name.startsWith('papi_bulb')) {
            // Make standard hills slide past and wrap back
            child.position.z = -800 + ((envChildIndex * 145) % 1600) + (p.speed * 0.3 * dt);
            envChildIndex++;
          }
        });

        // Flying aircraft tilt yaw rotations
        aircraftGroup.rotation.z = -(p.roll * Math.PI) / 180; // rolling tilt
        aircraftGroup.rotation.x = -(p.pitch * Math.PI) / 180; // pitch lift angle
        aircraftGroup.rotation.y = (p.roll * 0.15 * Math.PI) / 180; // slight yaw bank drift

        // Aircraft altitude climbs or sinks smoothly in Y by interpolating elevation offsets across progress
        const progressFrac = Math.min(100, Math.max(0, p.progress)) / 100;
        const mappedElevationOffset = origin.elevation + (destination.elevation - origin.elevation) * progressFrac;
        // Map elevation height in feet to 3D coordinate spaces (e.g. 1 coordinate = 100 feet)
        const coordinateY = (p.altitude - mappedElevationOffset) * 0.08;
        aircraftGroup.position.y = Math.max(0, coordinateY);

        // Update atmospheric clouds drift
        cloudsArray.forEach(c => {
          c.mesh.position.z += (c.velocityZ + p.speed * 0.04) * dt;
          if (c.mesh.position.z > 400) {
            c.mesh.position.z = -900;
            c.mesh.position.x = -300 + Math.random() * 600;
          }
        });

        // Rain falling animation
        if (rainParticlesMesh) {
          const pos = rainParticlesMesh.geometry.attributes.position;
          const count = pos.count;
          for (let i = 0; i < count; i++) {
            let y = pos.getY(i);
            let z = pos.getZ(i);
            y -= 40 * dt;
            z += (p.speed * 0.25) * dt;
            
            if (y < 0) y = 140;
            if (z > 200) z = -200;
            
            pos.setY(i, y);
            pos.setZ(i, z);
          }
          pos.needsUpdate = true;
        }

        // Dynamic lighting adjustment based on lightsOn (makes sunset/morning brighter)
        if (!p.lightningActive) {
          if (timeOfDay === 'morning' || timeOfDay === 'sunset') {
            const brightnessFactor = lightsOn ? 1.62 : 1.0;
            ambientLight.intensity = 0.4 * brightnessFactor;
            sunLight.intensity = 1.2 * brightnessFactor;
            
            if (lightsOn) {
              const brightColor = timeOfDay === 'morning' ? 0x6d28d9 : 0xf97316;
              scene.background = new THREE.Color(brightColor);
              if (scene.fog && weather !== 'foggy' && weather !== 'stormy') {
                (scene.fog as THREE.FogExp2).color.setHex(brightColor);
              }
            } else {
              scene.background = new THREE.Color(skyColorVal);
              if (scene.fog && weather !== 'foggy' && weather !== 'stormy') {
                (scene.fog as THREE.FogExp2).color.setHex(skyColorVal);
              }
            }
          } else {
            ambientLight.intensity = timeOfDay === 'night' ? 0.15 : 0.75;
            sunLight.intensity = timeOfDay === 'night' ? 0.2 : 1.2;
            scene.background = new THREE.Color(skyColorVal);
            if (scene.fog && weather !== 'foggy' && weather !== 'stormy') {
              (scene.fog as THREE.FogExp2).color.setHex(skyColorVal);
            }
          }
        }

        // Lightning dynamic flash interval checks
        if (weather === 'stormy') {
          p.lightningTimer -= dt;
          if (p.lightningTimer <= 0) {
            p.lightningActive = true;
            p.lightningTimer = 4 + Math.random() * 7;
            ambientLight.intensity = 4.0;
            scene.background = new THREE.Color(0xffffff);
            setTimeout(() => {
              p.lightningActive = false;
              ambientLight.intensity = timeOfDay === 'night' ? 0.15 : 0.4;
              scene.background = new THREE.Color(skyColorVal);
            }, 120);
          }
        }
      }

      // --- ADVANCED CAMERA MODES CONFIGURATION ---
      if (cameraView === 'chase') {
        // High-damping elastic spring tracking behind plane tail
        const targetCamX = aircraftGroup.position.x;
        const targetCamY = aircraftGroup.position.y + 7.5 + (p.pitch * -0.15);
        const targetCamZ = aircraftGroup.position.z + 32 + (p.speed * 0.03); // push out at hyper velocity speeds

        camera.position.x += (targetCamX - camera.position.x) * 0.12;
        camera.position.y += (targetCamY - camera.position.y) * 0.12;
        camera.position.z += (targetCamZ - camera.position.z) * 0.12;

        camera.lookAt(
          aircraftGroup.position.x, 
          aircraftGroup.position.y + 1.2, 
          aircraftGroup.position.z - 15
        );
      } 
      
      else if (cameraView === 'cockpit') {
        // Point camera inside windscreen looking out towards nose corridor
        camera.position.set(
          aircraftGroup.position.x, 
          aircraftGroup.position.y + 1.6, 
          aircraftGroup.position.z - 8.8
        );
        
        // Tilt cockpit view slightly as pitch rotates
        const yawDrift = (p.roll * 0.05 * Math.PI) / 180;
        camera.rotation.set(
          -(p.pitch * Math.PI) / 180, 
          Math.PI + yawDrift, 
          -(p.roll * 0.15 * Math.PI) / 180
        );
      } 
      
      else if (cameraView === 'orbit') {
        // Spherical coordinate offset angles centered around center craft coordinate
        const radius = 45;
        camera.position.x = aircraftGroup.position.x + radius * Math.sin(p.theta) * Math.cos(p.phi);
        camera.position.y = aircraftGroup.position.y + radius * Math.sin(p.phi) + 2;
        camera.position.z = aircraftGroup.position.z + radius * Math.cos(p.theta) * Math.cos(p.phi);
        
        camera.lookAt(
          aircraftGroup.position.x, 
          aircraftGroup.position.y + 1.0, 
          aircraftGroup.position.z
        );
      }

      // Final rendering call to card GL canvas
      renderer.render(scene, camera);
      animationId = requestAnimationFrame(tick);
    };

    animationId = requestAnimationFrame(tick);

    // Clean-up garbage references
    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      try {
        container.removeChild(renderer.domElement);
      } catch (e) {
        // ignore
      }
    };
  }, [plane, origin, destination, weather, timeOfDay]);

  // Handle flying physics, controls dampening, lifting coefficients, fuel burn & collision checklists
  const updatePhysics = (dt: number) => {
    const p = physicsRef.current;
    if (p.isCrashed) return;

    p.elapsedSeconds += dt;

    // 1. Controls feedback interpolation
    const { autopilotActive, targetPitch, targetRoll, flaps, gearDeployed, throttle, lightsOn } = latestPropsRef.current;
    
    // Merge on-screen touch/tap steering offsets from local mobile overlays
    const combinedPitch = targetPitch + (touchPitchOffsetRef.current || 0);
    const combinedRoll = targetRoll + (touchRollOffsetRef.current || 0);

    const pitchTarget = autopilotActive && p.flightPhase === 'cruise' ? 1.0 : combinedPitch;
    const rollTarget = autopilotActive && p.flightPhase === 'cruise' ? 0 : combinedRoll;

    const ease = 0.08 * (plane.maneuverability / 3); // responsive factor based on plane stats
    p.pitch += (pitchTarget - p.pitch) * ease;
    p.roll += (rollTarget - p.roll) * ease;

    // Apply turbulence jitter to pitch and roll
    if (weather === 'stormy') {
      // Big turbulence: rapid random deviations in pitch and roll
      p.pitch += (Math.random() - 0.5) * 4.5;
      p.roll += (Math.random() - 0.5) * 4.5;
    } else if (weather === 'windy') {
      // Small turbulence: gentle random deviations
      p.pitch += (Math.random() - 0.5) * 1.25;
      p.roll += (Math.random() - 0.5) * 1.25;
    }

    // Keep pitch and roll inside reasonable physical limits
    p.pitch = Math.max(-45, Math.min(45, p.pitch));
    p.roll = Math.max(-60, Math.min(60, p.roll));

    // Simulated heading drift on roll bank angle
    p.heading = (p.heading + (p.roll * 0.18) + 360) % 360;

    // 2. Thrust and Speed mechanics
    const flapDragCoeff = flaps * 0.10;
    const gearDragCoeff = gearDeployed ? 0.06 : 0;
    const totalDragFactor = 0.90 + flapDragCoeff + gearDragCoeff;

    const baseEngineThrust = (throttle / 100) * plane.maxSpeed;
    const dragImpedence = p.speed * 0.015 * totalDragFactor;
    
    // Smooth speed change over time
    const accelWeight = plane.type === 'commercial' ? 0.70 : (plane.type === 'fighter' ? 4.5 : 1.1);
    p.speed += (baseEngineThrust - dragImpedence) * dt * accelWeight;
    
    // Support reverse taxiing or flying backwards if throttle is negative (both grounded and in the air)
    const minSpeedBound = -45;
    p.speed = Math.max(minSpeedBound, Math.min(plane.maxSpeed * 1.25, p.speed));

    // 3. Stall Checks
    const stallThreshold = plane.minSpeed;
    const isUsingReverse = throttle < 0;
    // Suppress heavy stalling when using reverse thrust to fly or back up backwards smoothly
    const speedForStall = isUsingReverse ? Math.max(stallThreshold + 10, p.speed) : p.speed;
    if (speedForStall < stallThreshold && p.altitude > (p.flightPhase === 'takeoff' ? origin.elevation + 15 : destination.elevation + 15)) {
      p.stalled = true;
      if (!stallWarning) setStallWarning(true);
    } else if (speedForStall > stallThreshold + 8) {
      p.stalled = false;
      if (stallWarning) setStallWarning(false);
    }

    // 4. Lift vs Gravity & Altitude vertical velocity
    const gliderLiftEnhance = plane.type === 'glide' ? 1.7 : 1.0;
    const flapLiftMultiplier = 1.0 + (flaps * 0.35);
    const radPitch = (p.pitch * Math.PI) / 180;
    
    const gravityForce = plane.weight * 0.088;
    const liftSpeedRatio = p.speed / (plane.cruiseSpeed || 100);
    const designAngleFactor = 0.16;
    let computedLift = gravityForce * (liftSpeedRatio * liftSpeedRatio) * (Math.sin(radPitch + 0.075) / designAngleFactor) * flapLiftMultiplier * gliderLiftEnhance;

    if (p.stalled) {
      computedLift = -plane.weight * 0.12; // deep dive stall
    }

    const excessForce = computedLift - gravityForce;

    // Vertical climb/descent speed
    const climbFactor = plane.climbRate / 950;
    p.verticalSpeed = (excessForce * climbFactor * 60);
    p.verticalSpeed = Math.min(plane.climbRate * 1.3, Math.max(-plane.climbRate * 1.6, p.verticalSpeed));

    if (p.stalled) {
      p.verticalSpeed = -2600;
    }

    // Modify altitude based on vertical speed
    p.altitude += (p.verticalSpeed / 60) * dt;

     // Prevent ground clipping unless landing touchdown
     if (p.flightPhase === 'takeoff') {
       if (p.altitude < origin.elevation) {
         p.altitude = origin.elevation;
         p.verticalSpeed = 0;
       }
       // Takeoff runway overrun
       if (p.forwardScrollZ > 1100 && p.altitude <= origin.elevation + 6) {
         triggerCrash('Takeoff Overrun: Failed to pull up in time, overran the departure runway, and drifted off the island landmass.');
         return;
       }
     } else if (p.flightPhase === 'landing') {
       if (p.altitude < destination.elevation) {
         if (p.runwayDistanceToTouchdown > 1100) {
           triggerCrash('Sea Splashdown: Descended prematurely into open deep sea waters before reaching the arrival airfield.');
           return;
         } else {
           p.altitude = destination.elevation;
           p.verticalSpeed = 0;
         }
       }
     } else {
       // cruise over open ocean
       if (p.altitude < 0) {
         p.altitude = 0;
         p.verticalSpeed = 0;
       }
     }

    // 5. Fuel/Power depletion check: 1 knot of speed needs 1 PU/min (1.5 PU/min-knot during reverse flight). Seconds of flight deplete power based on active speed in knots. Lights take 0.07 PU/min. Retracting landing gear grants 1 free knot that doesn't need power!
    const freeKnot = !gearDeployed ? 1.0 : 0.0;
    const speedPowerBase = Math.max(0.0, Math.abs(p.speed) - freeKnot);
    const burnMultiplier = p.speed < 0 ? 1.5 : 1.0;
    let engineBurn = speedPowerBase * burnMultiplier; // 1.5 PU for reverse flight, 1.0 for forward flight
    if (autopilotActive) {
      engineBurn *= 2.0; // Autopilot consumes 2x more engine power
    }
    const lightsBurn = lightsOn ? 0.07 : 0.0; // 0.07 PU per minute
    const totalBurnRatePerMin = engineBurn + lightsBurn;
    
    // Decrement fuel continuously per second/tick of flight
    const depletedInTick = (totalBurnRatePerMin / 60) * dt;
    p.fuel = Math.max(0, p.fuel - depletedInTick);
    
    if (p.fuel <= 0) {
      p.stalled = true;
      p.crashReason = 'Auxiliary Power Exhaustion: Out of fuel power/battery units to maintain instruments.';
    }

    // 6. Navigation Route Progress conversions
    const groundSpeed = p.speed * Math.cos(radPitch);
    const speedNMPerSecond = groundSpeed / 3600;
    
    let activeRouteDistance = routeDistance;
    
    if (p.flightPhase === 'takeoff') {
      if (p.altitude > origin.elevation + 12) {
        p.progress += (speedNMPerSecond / activeRouteDistance) * 100 * dt; // Real-time en-route progression matching real flight speed
      }
    } else if (p.flightPhase === 'cruise') {
      p.progress += (speedNMPerSecond / activeRouteDistance) * 100 * dt; // Real-time en-route progression
    } else if (p.flightPhase === 'landing') {
      p.progress += (speedNMPerSecond / activeRouteDistance) * 100 * dt; // Real-time en-route progression
    }

    p.progress = Math.min(100, Math.max(0, p.progress));

    // Dynamic Location Interpolation lookup based on flight progress
    const routeId = `${origin.code}-${destination.code}`;
    const landmarksOnRoute = LANDMARKS[routeId];
    if (landmarksOnRoute && landmarksOnRoute.length > 0) {
      const landmarkIndex = Math.min(
        landmarksOnRoute.length - 1,
        Math.floor((p.progress / 100) * landmarksOnRoute.length)
      );
      p.currentLocation = landmarksOnRoute[landmarkIndex].name;
    } else {
      const interpolated = getInterpolatedLandmark(origin.lat, origin.lng, destination.lat, destination.lng, p.progress / 100);
      p.currentLocation = interpolated.name;
    }

    // 7. Dynamic Continuous Phase Transitions check
    if (p.flightPhase === 'takeoff') {
      if (p.altitude > origin.elevation + 1500) {
        p.flightPhase = 'cruise';
        p.progress = 1.0; // trigger starting cruise
      }
      
      if (p.altitude === origin.elevation && Math.abs(p.roll) > 18 && p.speed > 35) {
        triggerCrash('Wing Strut Collision: Wings struck the runway surface during early high-velocity roll.');
      }
    }

    else if (p.flightPhase === 'cruise') {
      if (p.progress >= 85) {
        p.flightPhase = 'landing';
        p.runwayDistanceToTouchdown = 2000;
      }
    }

    else if (p.flightPhase === 'landing') {
      // Calculate glideslope indicators (PAPI lights)
      const landingRemainingProgress = (100 - p.progress); 
      const targetSlopeAltitude = destination.elevation + (landingRemainingProgress * 550); 
      const deltaAlt = p.altitude - targetSlopeAltitude;
      
      if (deltaAlt > 200) {
        p.papiStatus = 'high'; // White lights
      } else if (deltaAlt < -200) {
        p.papiStatus = 'low'; // Red lights
      } else {
        p.papiStatus = 'ideal'; // 2 White, 2 Red
      }

      // Check touchdown triggers when altitude drops to destination elevation
      if (p.altitude <= destination.elevation + 3) {
        // Validation checklists:
        if (!gearDeployed) {
          triggerCrash('Fuselage Structural Scraping: Landing gear retracted. Friction ruptured fuel tanks.');
          return;
        } 
        else if (!brakesApplied) {
          triggerCrash('Landing Brake Failure: Brakes were not applied during runway touchdown, causing the aircraft to skid off.');
          return;
        }
        else {
          // Success landing touchdown
          p.isLanded = true;
          p.speed += (-p.speed * 0.40) * dt;
          if (p.speed < 5) {
            p.speed = 0;
            
            onUpdateTelemetry({
              altitude: Math.round(p.altitude),
              speed: 0,
              pitch: 0,
              roll: 0,
              heading: Math.round(p.heading),
              progress: 100,
              verticalSpeed: 0,
              fuelRemaining: Math.round(p.fuel),
              currentLocation: destination.city,
              isCrashed: false,
              crashReason: `Butter Landing! Safe touchdown. Pristine stop on the runway.`,
              isLanded: true,
              activePhase: 'landing',
              headingOffset: Math.round(p.headingDeltaX)
            });
          }
        }
      }
    }

    // Standard high altitude stall out collision safety boundaries
    if (p.altitude <= 0 && p.flightPhase !== 'takeoff' && p.flightPhase !== 'landing') {
      triggerCrash('Ground/Sea Collision: Impacted sea-level terrain bounds.');
    }

    // Forward continuous updates to UI React context
    if (Math.random() < 0.16 && !p.isCrashed) {
      onUpdateTelemetry({
        altitude: Math.round(p.altitude),
        speed: Math.round(p.speed),
        pitch: Math.round(p.pitch),
        roll: Math.round(p.roll),
        heading: Math.round(p.heading),
        progress: Math.min(100, Math.max(0, p.progress)),
        verticalSpeed: Math.round(p.verticalSpeed),
        fuelRemaining: Math.round(p.fuel),
        currentLocation: p.currentLocation,
        isCrashed: p.isCrashed,
        crashReason: p.crashReason,
        isLanded: p.isLanded,
        activePhase: p.flightPhase,
        headingOffset: Math.round(p.headingDeltaX)
      });
    }
  };

  const triggerCrash = (reason: string) => {
    const p = physicsRef.current;
    p.isCrashed = true;
    p.crashReason = reason;
    onUpdateTelemetry({
      altitude: Math.round(p.altitude),
      speed: Math.round(p.speed),
      pitch: Math.round(p.pitch),
      roll: Math.round(p.roll),
      heading: Math.round(p.heading),
      progress: Math.round(p.progress),
      verticalSpeed: Math.round(p.verticalSpeed),
      fuelRemaining: Math.round(p.fuel),
      currentLocation: p.currentLocation,
      isCrashed: true,
      crashReason: reason,
      isLanded: false,
      activePhase: p.flightPhase,
      headingOffset: Math.round(p.headingDeltaX)
    });
  };

  // Perform a manual warp/teleport to any of the 10 flight sectors immediately inside active session
  const handleTeleportAirport = (airport: Airport) => {
    const p = physicsRef.current;
    p.fuel = plane.fuelCapacity; // Going to airports gives you full fuel
    p.flightPhase = 'landing';
    p.altitude = airport.elevation + 2200;
    p.speed = plane.cruiseSpeed * 0.72;
    p.progress = 88;
    p.heading = airport.runwayHeading;
    p.headingDeltaX = 0;
    p.forwardScrollZ = 0;
    p.runwayDistanceToTouchdown = 2000;
    p.currentLocation = airport.city;
    
    setTeleportActive(false);

    onUpdateTelemetry({
      altitude: Math.round(p.altitude),
      speed: Math.round(p.speed),
      pitch: 0,
      roll: 0,
      heading: Math.round(p.heading),
      progress: 88,
      verticalSpeed: -350,
      fuelRemaining: Math.round(p.fuel),
      currentLocation: airport.city,
      isCrashed: false,
      crashReason: `Teleported flight sector coordinates successfully to ${airport.name}!`,
      isLanded: false,
      activePhase: 'landing',
      headingOffset: 0
    });
  };

  const handleSkipToCruise = () => {
    const p = physicsRef.current;
    p.flightPhase = 'cruise';
    p.altitude = 9005;
    p.speed = plane.cruiseSpeed;
    p.progress = 25;
    p.heading = Math.round((origin.runwayHeading + destination.runwayHeading) / 2);
    p.headingDeltaX = 0;
    p.forwardScrollZ = 0;
    
    onUpdateTelemetry({
      altitude: Math.round(p.altitude),
      speed: Math.round(p.speed),
      pitch: 1.5,
      roll: 0,
      heading: Math.round(p.heading),
      progress: 25,
      verticalSpeed: 0,
      fuelRemaining: Math.round(p.fuel),
      currentLocation: p.currentLocation,
      isCrashed: false,
      crashReason: 'Skipped straight to level flight cruising autopilot.',
      isLanded: false,
      activePhase: 'cruise',
      headingOffset: 0
    });
  };

  const handleSkipToLanding = () => {
    const p = physicsRef.current;
    p.flightPhase = 'landing';
    p.altitude = destination.elevation + 2000;
    p.speed = plane.cruiseSpeed * 0.70;
    p.progress = 85;
    p.heading = destination.runwayHeading;
    p.headingDeltaX = 0;
    p.forwardScrollZ = 0;
    p.runwayDistanceToTouchdown = 2000;
    
    onUpdateTelemetry({
      altitude: Math.round(p.altitude),
      speed: Math.round(p.speed),
      pitch: 3,
      roll: 0,
      heading: Math.round(p.heading),
      progress: 85,
      verticalSpeed: -350,
      fuelRemaining: Math.round(p.fuel),
      currentLocation: destination.city,
      isCrashed: false,
      crashReason: 'Skipped straight to destination glideslope approach.',
      isLanded: false,
      activePhase: 'landing',
      headingOffset: 0
    });
  };

  return (
    <div className="relative flex flex-col w-full bg-slate-950 border border-white/10 rounded-sm overflow-hidden select-none">
      
      {/* 3D RENDER MOUNTING AREA */}
      <div 
        ref={mountRef} 
        className="w-full h-[400px] bg-slate-950 cursor-grab active:cursor-grabbing relative"
        id="three-3D-viewport"
      >
        {/* Integrated Continuous Flight Skip Overlays */}
        <div className="absolute top-4 right-4 z-40 flex flex-col gap-2 pointer-events-auto">
          {physicsRef.current.flightPhase === 'takeoff' && (
            <button
              onClick={handleSkipToCruise}
              className="bg-slate-950/90 hover:bg-emerald-600 hover:text-white text-emerald-400 font-mono font-bold text-[9px] uppercase tracking-wider px-3 py-2 border border-emerald-500/25 shadow-lg rounded-sm transition flex items-center gap-1"
            >
              <Zap className="w-3.5 h-3.5" />
              Skip to Cruise Mode
            </button>
          )}
          {physicsRef.current.flightPhase === 'cruise' && (
            <button
              onClick={handleSkipToLanding}
              className="bg-slate-950/90 hover:bg-emerald-600 hover:text-white text-emerald-400 font-mono font-bold text-[9px] uppercase tracking-wider px-3 py-2 border border-emerald-500/25 shadow-lg rounded-sm transition flex items-center gap-1"
            >
              <Zap className="w-3.5 h-3.5" />
              Skip to Landing Approach
            </button>
          )}
        </div>
        {/* Stall Alert System */}
        {stallWarning && !physicsRef.current.isCrashed && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-rose-600/90 text-white font-mono font-bold text-xs uppercase px-4 py-2 rounded-sm border border-rose-400 shadow-lg flex items-center gap-2 animate-bounce z-40">
            <ShieldAlert className="w-4 h-4 animate-spin" />
            STALL WARNING! PUSH NOSE DOWN & INCREASE THROTTLE
          </div>
        )}

        {/* Touch / Tap Steering Controls for Mobile (Gamepad Style) */}
        <div className="absolute left-4 bottom-20 z-30 flex items-center gap-2 pointer-events-auto">
          <div className="flex flex-col gap-1 items-center bg-slate-950/40 backdrop-blur-xs p-1 rounded-sm border border-white/5">
            <span className="text-[7px] text-slate-400 font-mono tracking-widest uppercase">bank angle</span>
            <div className="flex gap-2">
              <button
                onTouchStart={(e) => { e.preventDefault(); startSteerRoll('left'); }}
                onTouchEnd={(e) => { e.preventDefault(); stopSteerRoll(); }}
                onMouseDown={() => startSteerRoll('left')}
                onMouseUp={stopSteerRoll}
                onMouseLeave={stopSteerRoll}
                className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center transition shadow-lg select-none active:scale-95 ${activeRoll === 'left' ? 'bg-emerald-600/90 border-emerald-400 text-white shadow-emerald-500/30' : 'bg-slate-950/80 border-white/20 hover:border-white/30 text-slate-250'}`}
                title="Bank Left"
              >
                <ArrowLeft className="w-5 h-5 pointer-events-none" />
                <span className="text-[6px] font-bold uppercase font-mono tracking-tighter mt-0.5">left</span>
              </button>
              <button
                onTouchStart={(e) => { e.preventDefault(); startSteerRoll('right'); }}
                onTouchEnd={(e) => { e.preventDefault(); stopSteerRoll(); }}
                onMouseDown={() => startSteerRoll('right')}
                onMouseUp={stopSteerRoll}
                onMouseLeave={stopSteerRoll}
                className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center transition shadow-lg select-none active:scale-95 ${activeRoll === 'right' ? 'bg-emerald-600/90 border-emerald-400 text-white shadow-emerald-500/30' : 'bg-slate-950/80 border-white/20 hover:border-white/30 text-slate-250'}`}
                title="Bank Right"
              >
                <ArrowRight className="w-5 h-5 pointer-events-none" />
                <span className="text-[6px] font-bold uppercase font-mono tracking-tighter mt-0.5">right</span>
              </button>
            </div>
          </div>
        </div>

        <div className="absolute right-4 bottom-20 z-30 flex items-center gap-2 pointer-events-auto">
          <div className="flex flex-col gap-1 items-center bg-slate-950/40 backdrop-blur-xs p-1 rounded-sm border border-white/5">
            <span className="text-[7px] text-slate-400 font-mono tracking-widest uppercase">pitch angle</span>
            <div className="flex gap-2">
              <button
                onTouchStart={(e) => { e.preventDefault(); startSteerPitch('up'); }}
                onTouchEnd={(e) => { e.preventDefault(); stopSteerPitch(); }}
                onMouseDown={() => startSteerPitch('up')}
                onMouseUp={stopSteerPitch}
                onMouseLeave={stopSteerPitch}
                className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center transition shadow-lg select-none active:scale-95 ${activePitch === 'up' ? 'bg-sky-600/90 border-sky-400 text-white shadow-sky-500/30' : 'bg-slate-950/80 border-white/20 hover:border-white/30 text-slate-250'}`}
                title="Pitch Nose Up (Climb)"
              >
                <ArrowUp className="w-5 h-5 pointer-events-none" />
                <span className="text-[6px] font-bold uppercase font-mono tracking-tighter mt-0.5">up</span>
              </button>
              <button
                onTouchStart={(e) => { e.preventDefault(); startSteerPitch('down'); }}
                onTouchEnd={(e) => { e.preventDefault(); stopSteerPitch(); }}
                onMouseDown={() => startSteerPitch('down')}
                onMouseUp={stopSteerPitch}
                onMouseLeave={stopSteerPitch}
                className={`w-12 h-12 rounded-full border flex flex-col items-center justify-center transition shadow-lg select-none active:scale-95 ${activePitch === 'down' ? 'bg-sky-600/90 border-sky-400 text-white shadow-sky-500/30' : 'bg-slate-950/80 border-white/20 hover:border-white/30 text-slate-250'}`}
                title="Pitch Nose Down (Descend)"
              >
                <ArrowDown className="w-5 h-5 pointer-events-none" />
                <span className="text-[6px] font-bold uppercase font-mono tracking-tighter mt-0.5">down</span>
              </button>
            </div>
          </div>
        </div>

        {/* HUD Overlay inside 3D Viewport */}
        <div className="absolute top-4 left-4 z-10 flex flex-col gap-2 font-mono text-[10px] uppercase tracking-wider bg-slate-950/80 backdrop-blur-md border border-white/10 p-3 rounded-sm text-slate-300">
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">CAMERA VIEW:</span>
            <span className="font-bold text-emerald-400">{cameraView}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">PAPI BEACON:</span>
            <span className={`font-bold ${physicsRef.current.papiStatus === 'ideal' ? 'text-emerald-400' : (physicsRef.current.papiStatus === 'high' ? 'text-blue-400' : 'text-rose-400')}`}>
              {physicsRef.current.papiStatus}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-400">3D TERRAIN SCENERY:</span>
            <span className="font-bold text-white">ACTIVE GL SCALED</span>
          </div>
        </div>

        {/* 3D Camera Controls toggler bar */}
        <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1.5 bg-slate-950/85 backdrop-blur-md border border-white/10 p-1.5 rounded-sm">
          <button
            onClick={() => setCameraView('chase')}
            className={`px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-wider rounded-sm flex items-center gap-1 transition ${cameraView === 'chase' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
          >
            <Camera className="w-3.5 h-3.5" />
            CHASE CAM
          </button>
          <button
            onClick={() => setCameraView('cockpit')}
            className={`px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-wider rounded-sm flex items-center gap-1 transition ${cameraView === 'cockpit' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
          >
            <PlaneIcon className="w-3.5 h-3.5" />
            COCKPIT CAM
          </button>
          <button
            onClick={() => setCameraView('orbit')}
            className={`px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-wider rounded-sm flex items-center gap-1 transition ${cameraView === 'orbit' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
          >
            <Orbit className="w-3.5 h-3.5" />
            ORBIT CAM (DRAG YOKE SCREEN)
          </button>
        </div>

        {/* Immediate Airport Teleporter trigger */}
        <div className="absolute right-4 bottom-4 z-10 font-sans">
          <button
            onClick={() => setTeleportActive(t => !t)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-[9px] uppercase tracking-widest px-3 py-2 border border-white/10 shadow-lg rounded-sm transition flex items-center gap-1"
          >
            <MapPin className="w-3.5 h-3.5" />
            SECTOR TELEPORT
          </button>
          
          {teleportActive && (
            <div className="absolute bottom-10 right-0 bg-slate-950 border border-white/10 rounded-sm p-2 w-[190px] shadow-2xl z-40 max-h-[180px] overflow-y-auto uppercase flex flex-col gap-1">
              <span className="text-[9px] font-bold font-mono text-slate-400 px-2 py-1 border-b border-white/5 block">SELECT AIRFIELD:</span>
              {AIRPORTS.map((airport) => (
                <button
                  key={`teleport-${airport.code}`}
                  onClick={() => handleTeleportAirport(airport)}
                  className="w-full text-left font-mono text-[9px] hover:bg-white/10 px-2.5 py-1.5 rounded-sm transition text-slate-300 hover:text-white flex items-center justify-between"
                >
                  <span>{airport.city}</span>
                  <span className="font-bold text-emerald-400 font-mono">{airport.code}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* FOOTER MINI DASH OVERLAY IN SIM */}
      <div className="bg-[#020617] border-t border-white/10 px-4 py-2.5 flex justify-between items-center text-[9px] font-mono text-slate-400 select-none uppercase tracking-wider">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-3 h-3 text-emerald-400 animate-spin" style={{ animationDuration: '4s' }} />
          <span>WebGL Rendering Engine active 60fps</span>
        </div>
        <div className="flex gap-4">
          <div>LAT: <span className="text-white">{(origin.lat + (destination.lat - origin.lat) * (physicsRef.current.progress / 100)).toFixed(4)}°</span></div>
          <div>LNG: <span className="text-white">{(origin.lng + (destination.lng - origin.lng) * (physicsRef.current.progress / 100)).toFixed(4)}°</span></div>
        </div>
      </div>
    </div>
  );
};
