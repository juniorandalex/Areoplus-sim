/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialized Google GenAI client
let aiClient: GoogleGenAI | null = null;
function getGenAI(): GoogleGenAI | null {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (key && key !== 'MY_GEMINI_API_KEY') {
      try {
        aiClient = new GoogleGenAI({
          apiKey: key,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            }
          }
        });
        console.log('Gemini API successfully initialized for the custom flight co-pilot.');
      } catch (err) {
        console.error('Failed to initialize GoogleGenAI client:', err);
      }
    }
  }
  return aiClient;
}

// API Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    geminiSupported: !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    timestamp: new Date().toISOString()
  });
});

// Co-Pilot Chat and Dynamic Flight Commentator API
app.post('/api/copilot/comment', async (req, res) => {
  const {
    plane,
    origin,
    destination,
    altitude,
    speed,
    progress,
    currentLocationName,
    weather,
    userMessage,
    history = []
  } = req.body;

  const ai = getGenAI();

  if (!ai) {
    // If Gemini is not set up, provide rich, highly realistic simulated commentary based on parameters
    console.log('Gemini API key is not configured, returning simulated flight assistance.');
    
    // Pick from pre-crafted realistic aeronautical responses
    const simulatedAnswers = [
      `Radio ATC: "Aero-${plane.substring(0,3).toUpperCase()}, maintain heading and climb to altitude ${altitude} feet. Winds are ${weather === 'windy' ? 'gusting at 22 knots' : 'calm'}. You are looking good."`,
      `Copilot: "We're currently flying over ${currentLocationName} at ${Math.round(progress)}% of our route from ${origin} to ${destination}. System check indicates fuel pressure is nominal and our airspeed is stable at ${Math.round(speed)} knots."`,
      `Copilot: "Cap, the weather is currently ${weather}. If you look out the window at ${currentLocationName}, the landscape below looks incredible. It's a great day in the cockpit."`,
      `ATC Center: "Roger Flight Sim, proceed direct to ${destination} terminal airspace. Descend when ready for glide alignment."`
    ];

    if (userMessage) {
      // Respond to user query elegantly even if simulated
      const promptLower = userMessage.toLowerCase();
      let response = "";
      if (promptLower.includes('how') || promptLower.includes('help') || promptLower.includes('control')) {
        response = `Copilot: "Controls are simple, Cap! Pitch up (Down arrow / pull yoke) to climb, Pitch down (Up arrow / push yoke) to descend. Use Left/Right keys to bank (roll). Spacebar acts as full throttle, keeping altitude needs enough speed! Remember to deploy landing gear before touching down."`;
      } else if (promptLower.includes('land') || promptLower.includes('approach')) {
        response = `Copilot: "Landing checklist: Reduce throttle to 40%, lower speed to around 80-120 knots, extend landing gear, deploy flaps for maximum drag lift, and align with the runway approach lights. Touch down smoothly, below 200 feet per minute!"`;
      } else if (promptLower.includes('where') || promptLower.includes('place') || promptLower.includes('city')) {
        response = `Copilot: "We are currently cruising above ${currentLocationName} while flying from ${origin} to ${destination}. The geographic landmarks here are majestic!"`;
      } else {
        response = `Copilot: "Copilot here. Roger that, Cap! We are flying the ${plane} at ${altitude} ft. All avionics are green. Let's make this vertical descent into ${destination} smooth!"`;
      }
      return res.json({
        success: true,
        speaker: 'copilot',
        message: response,
        simulated: true
      });
    }

    // Default procedural update comments
    const messageIndex = Math.floor(Math.random() * simulatedAnswers.length);
    return res.json({
      success: true,
      speaker: messageIndex === 0 || messageIndex === 3 ? 'atc' : 'copilot',
      message: simulatedAnswers[messageIndex],
      simulated: true
    });
  }

  try {
    // We have a fully-configured server-side Gemini client!
    // Instruct the flight copilot
    const systemInstruction = `You are the virtual Airline First Officer (Co-pilot) and Air Traffic Controller (ATC) in an immersive flight simulator game.
The current flight context:
- Pilot is flying a: ${plane}
- Route: Departed from ${origin} and flying to ${destination}
- Current flight progress: ${Math.round(progress)}% completed
- Current geographic landmark passing below: ${currentLocationName}
- Current metrics: Altitude ${Math.round(altitude)} feet, Airspeed ${Math.round(speed)} knots
- Local flight weather: ${weather}

Guidelines for responding:
1. Always stay in character as a professional yet engaging aviator. Use standard aviation terminology occasionally (e.g., "Flight Level", "Roger", "Squawk", "Vector", "Avionics", "Glide Slope", "PAPI lights").
2. Keep replies extremely brief, exciting, and highly readable (usually 1 to 3 short sentences) because they display in a radio chat overlay.
3. If the passenger/pilot asks a question in userMessage, answer it from the perspective of an expert co-pilot. Share 1 fascinating geographical or tourism fact about the current place they are flying over (${currentLocationName}) or the route ${origin} to ${destination} if they ask about landmarks.
4. Speak clearly and sound objective. Avoid weird symbols, Markdown list dumps, or large text output blocks.
5. If userMessage is empty, you are generating an active pilot-advisory or flying radio-call for the co-pilot or air traffic controller to announce over the speakers. Keep it realistic!`;

    // Package the history for the model
    const chatParts: string[] = [];
    history.forEach((h: any) => {
      chatParts.push(`${h.speaker === 'system' ? 'ATC' : h.speaker.toUpperCase()}: ${h.message}`);
    });

    let prompt = "";
    if (userMessage) {
      prompt = `Pilot says: "${userMessage}". Give an immediate, immersive, brief response.`;
    } else {
      prompt = `Generate a random, immersive, brief pilot/co-pilot message or ATC traffic update comment based on our current position over ${currentLocationName} at ${Math.round(altitude)} feet, speed ${Math.round(speed)} knots.`;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: [...chatParts, prompt],
      config: {
        systemInstruction,
        temperature: 0.8,
        maxOutputTokens: 150
      }
    });

    const reply = response.text || "Copilot: Static on the frequency... Keep flying, Cap!";
    
    // Choose who is speaking based on reply prefix or random check
    let speaker: 'copilot' | 'atc' | 'system' = 'copilot';
    if (reply.toLowerCase().includes('atc') || reply.toLowerCase().includes('tower') || reply.toLowerCase().includes('controller')) {
      speaker = 'atc';
    } else if (reply.toLowerCase().includes('caution') || reply.toLowerCase().includes('warning') || reply.toLowerCase().includes('system')) {
      speaker = 'system';
    }

    res.json({
      success: true,
      speaker,
      message: reply.replace(/^(ATC:|Copilot:|Co-pilot:|System:)/i, '').trim(),
      simulated: false
    });
  } catch (error: any) {
    console.log('Using fallback voice radio transponder for First Officer updates.');
    
    // Pick from pre-crafted realistic aeronautical responses
    const simulatedAnswers = [
      `Radio ATC: "Aero-${plane.substring(0,3).toUpperCase()}, maintain heading and climb to altitude ${altitude} feet. Winds are ${weather === 'windy' ? 'gusting at 22 knots' : 'calm'}. You are looking good."`,
      `Copilot: "We're currently flying over ${currentLocationName} at ${Math.round(progress)}% of our route from ${origin} to ${destination}. System check indicates fuel pressure is nominal and our airspeed is stable at ${Math.round(speed)} knots."`,
      `Copilot: "Cap, the weather is currently ${weather}. If you look out the window at ${currentLocationName}, the landscape below looks incredible. It's a great day in the cockpit."`,
      `ATC Center: "Roger Flight Sim, proceed direct to ${destination} terminal airspace. Descend when ready for glide alignment."`
    ];

    if (userMessage) {
      // Respond to user query elegantly even if simulated
      const promptLower = userMessage.toLowerCase();
      let responseText = "";
      if (promptLower.includes('how') || promptLower.includes('help') || promptLower.includes('control')) {
        responseText = `Copilot: "Controls are simple, Cap! Pitch up (Down arrow / pull yoke) to climb, Pitch down (Up arrow / push yoke) to descend. Use Left/Right keys to bank (roll). Spacebar acts as full throttle, keeping altitude needs enough speed! Remember to deploy landing gear before touching down."`;
      } else if (promptLower.includes('land') || promptLower.includes('approach')) {
        responseText = `Copilot: "Landing checklist: Reduce throttle to 40%, lower speed to around 80-120 knots, extend landing gear, deploy flaps for maximum drag lift, and align with the runway approach lights. Touch down smoothly, below 200 feet per minute!"`;
      } else if (promptLower.includes('where') || promptLower.includes('place') || promptLower.includes('city')) {
        responseText = `Copilot: "We are currently cruising above ${currentLocationName} while flying from ${origin} to ${destination}. The geographic landmarks here are majestic!"`;
      } else {
        responseText = `Copilot: "Copilot here. Roger that, Cap! We are flying the ${plane} at ${altitude} ft. All avionics are green. Let's make this vertical descent into ${destination} smooth!"`;
      }
      return res.json({
        success: true,
        speaker: 'copilot',
        message: responseText,
        simulated: true
      });
    }

    // Default procedural update comments
    const messageIndex = Math.floor(Math.random() * simulatedAnswers.length);
    const selectedAns = simulatedAnswers[messageIndex];
    const cleanMsg = selectedAns.replace(/^(ATC:|Copilot:|Co-pilot:|Radio ATC:|ATC Center:)/i, '').trim();
    return res.json({
      success: true,
      speaker: messageIndex === 0 || messageIndex === 3 ? 'atc' : 'copilot',
      message: cleanMsg,
      simulated: true
    });
  }
});

// Configure Vite integration or static file serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('Using Vite dynamic development server middleware.');
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('Serving production compiled files from dist/ folder.');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Flight Simulator server running on port ${PORT}`);
  });
}

startServer();
