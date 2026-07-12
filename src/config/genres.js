/**
 * MBK Studio — Genre Configuration
 * Each genre defines default voice, image style, music mood, pacing, and motion settings.
 * All settings are customisable per project.
 */

const GENRES = {
  dark_horror: {
    label: "Dark Horror",
    icon: "💀",
    description: "Psychological horror with atmospheric dread",
    voice: {
      name: "en-US-GuyNeural",
      rate: "-10%",
      pitch: "-5Hz",
      volume: "+0%",
    },
    imageStyle:
      "dark cinematic horror, deep shadows, moonlight, fog, gothic atmosphere, high contrast, ultra detailed",
    imageNegative: "bright colors, cartoon, anime, cheerful, daytime",
    colorGrading: "dark, desaturated, cold blues and deep reds",
    musicMood: "horror ambient, tension, suspense",
    musicBPM: "slow",
    sceneDuration: 18, // seconds per scene
    motionPreset: "slow_zoom_in",
    transitionStyle: "crossfade",
    subtitleStyle: {
      font: "bold",
      color: "#FF3333",
      bgColor: "rgba(0,0,0,0.7)",
    },
  },

  epic_fantasy: {
    label: "Epic Fantasy",
    icon: "⚔️",
    description: "Grand adventures in magical worlds",
    voice: {
      name: "en-GB-RyanNeural",
      rate: "-5%",
      pitch: "+0Hz",
      volume: "+0%",
    },
    imageStyle:
      "epic fantasy, dramatic lighting, magical realm, sweeping landscapes, detailed artwork, cinematic, vivid colors",
    imageNegative: "modern, technology, realistic photo, urban",
    colorGrading: "warm golds, deep blues, vibrant fantasy palette",
    musicMood: "orchestral, epic, adventure",
    musicBPM: "medium",
    sceneDuration: 15,
    motionPreset: "slow_pan_right",
    transitionStyle: "wipe",
    subtitleStyle: {
      font: "bold",
      color: "#FFD700",
      bgColor: "rgba(0,0,0,0.6)",
    },
  },

  scifi_future: {
    label: "Sci-Fi Future",
    icon: "🚀",
    description: "Technology, space, and the unknown",
    voice: {
      name: "en-US-AriaNeural",
      rate: "+5%",
      pitch: "+2Hz",
      volume: "+0%",
    },
    imageStyle:
      "futuristic sci-fi, neon lights, space station, cyberpunk aesthetics, chrome and glass, ultra detailed, cinematic",
    imageNegative: "medieval, fantasy, nature, old fashioned",
    colorGrading: "neon blues, purples, electric greens",
    musicMood: "electronic ambient, space, futuristic",
    musicBPM: "medium",
    sceneDuration: 14,
    motionPreset: "slow_zoom_out",
    transitionStyle: "glitch",
    subtitleStyle: {
      font: "mono",
      color: "#00FFFF",
      bgColor: "rgba(0,10,30,0.75)",
    },
  },

  true_crime: {
    label: "True Crime",
    icon: "🔍",
    description: "Real-life mystery and investigation",
    voice: {
      name: "en-US-EricNeural",
      rate: "-5%",
      pitch: "-3Hz",
      volume: "+0%",
    },
    imageStyle:
      "documentary style, noir, urban environment, rain-soaked streets, moody lighting, realistic, dark atmosphere",
    imageNegative: "fantasy, bright colors, cheerful, cartoon",
    colorGrading: "desaturated, grey tones, yellow highlights",
    musicMood: "dark documentary, tension, suspense beats",
    musicBPM: "slow",
    sceneDuration: 20,
    motionPreset: "subtle_drift",
    transitionStyle: "cut",
    subtitleStyle: {
      font: "regular",
      color: "#FFFFFF",
      bgColor: "rgba(0,0,0,0.8)",
    },
  },

  mythological: {
    label: "Mythological",
    icon: "🏛️",
    description: "Ancient gods, legends, and epic myths",
    voice: {
      name: "en-GB-SoniaNeural",
      rate: "-8%",
      pitch: "-2Hz",
      volume: "+0%",
    },
    imageStyle:
      "ancient mythology, divine beings, classical art style, dramatic skies, marble temples, golden era, epic scale",
    imageNegative: "modern, technology, sci-fi, contemporary",
    colorGrading: "golden hour, warm amber, ancient sepia tones",
    musicMood: "orchestral ancient, tribal drums, epic choir",
    musicBPM: "slow",
    sceneDuration: 18,
    motionPreset: "slow_pan_up",
    transitionStyle: "crossfade",
    subtitleStyle: {
      font: "serif",
      color: "#FFD700",
      bgColor: "rgba(20,10,0,0.7)",
    },
  },

  custom: {
    label: "Custom",
    icon: "🎨",
    description: "Fully customisable — you control everything",
    voice: {
      name: "en-US-GuyNeural",
      rate: "0%",
      pitch: "+0Hz",
      volume: "+0%",
    },
    imageStyle: "",
    imageNegative: "",
    colorGrading: "custom",
    musicMood: "custom",
    musicBPM: "medium",
    sceneDuration: 16,
    motionPreset: "slow_zoom_in",
    transitionStyle: "crossfade",
    subtitleStyle: {
      font: "bold",
      color: "#FFFFFF",
      bgColor: "rgba(0,0,0,0.65)",
    },
  },
};

const MOTION_PRESETS = {
  slow_zoom_in: { zoompx: 0.001, x: 0, y: 0, description: "Slowly zoom in" },
  slow_zoom_out: {
    zoompx: -0.001,
    x: 0,
    y: 0,
    description: "Slowly zoom out",
  },
  slow_pan_right: { zoompx: 0, x: 1, y: 0, description: "Pan slowly right" },
  slow_pan_left: { zoompx: 0, x: -1, y: 0, description: "Pan slowly left" },
  slow_pan_up: { zoompx: 0, x: 0, y: -1, description: "Pan slowly upward" },
  subtle_drift: {
    zoompx: 0.0005,
    x: 0.3,
    y: 0.2,
    description: "Subtle diagonal drift",
  },
};

const AVAILABLE_VOICES = [
  { id: "en-US-GuyNeural", label: "Guy (US Male)", accent: "American" },
  { id: "en-US-AriaNeural", label: "Aria (US Female)", accent: "American" },
  { id: "en-US-EricNeural", label: "Eric (US Male)", accent: "American" },
  { id: "en-GB-RyanNeural", label: "Ryan (UK Male)", accent: "British" },
  { id: "en-GB-SoniaNeural", label: "Sonia (UK Female)", accent: "British" },
  {
    id: "en-AU-WilliamNeural",
    label: "William (AU Male)",
    accent: "Australian",
  },
  {
    id: "en-AU-NatashaNeural",
    label: "Natasha (AU Female)",
    accent: "Australian",
  },
  { id: "en-ZA-LeahNeural", label: "Leah (SA Female)", accent: "South African" },
  { id: "en-ZA-LukeNeural", label: "Luke (SA Male)", accent: "South African" },
];

module.exports = { GENRES, MOTION_PRESETS, AVAILABLE_VOICES };
