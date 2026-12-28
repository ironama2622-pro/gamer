// Two-level progression configs for G0694: Orbital Docking
// All coordinates are in world units (centered roughly around 0,0).
// 1 world unit == 1 meter on the telemetry MFD for intuitive reading.

const LEVELS = [
  {
    id: 1,
    sectorCode: "SECTOR 01",
    stationName: "HELIOS-1",
    subtitle: "LEO Relay Station",
    debriefText: "HELIOS-1 umbilical locked. Crew transfer nominal.",
    timeLimit: 150, // seconds
    baseScore: 1000,
    boundsRadius: 760,
    theme: {
      skyTop: "#030711",
      skyBottom: "#08172d",
      planetCenter: { x: -240, y: 1180 },
      planetRadius: 1020,
      planetCore: "#0e3b6e",
      planetRim: "#38bdf8",
      atmosphere: "rgba(56, 189, 248, 0.34)",
      starTint: "#e2f1ff",
      accent: "#38bdf8",
    },
    playerStart: {
      x: -320,
      y: 120,
      vx: 14,
      vy: -6,
      angle: -0.22, // slightly angled toward station
      angVel: 0,
      fuel: 100,
      hull: 100,
    },
    station: {
      variant: "helios",
      baseX: 250,
      baseY: -40,
      baseAngle: Math.PI, // docking port faces left (-x)
      // Stationary station in Sector 01 for clean core-loop onboarding
      motion: {
        ampX: 0,
        ampY: 0,
        freqX: 0,
        freqY: 0,
        phaseY: 0,
        rotAmp: 0,
        rotFreq: 0,
      },
      // Docking port offset in station local frame (facing +x locally)
      portLocal: { x: 92, y: 0, radius: 18 },
      // Collision capsules/circles in station local frame
      colliders: [
        // Central cylindrical core
        { x: -18, y: 0, w: 174, h: 48, type: "rect" },
        // Top & bottom solar array wings
        { x: -38, y: -116, w: 38, h: 148, type: "rect" },
        { x: -38, y: 116, w: 38, h: 148, type: "rect" },
        // Rear cupola node
        { x: -110, y: 0, r: 28, type: "circle" },
        // Docking collar neck (leaves front capture face clear)
        { x: 74, y: 0, w: 28, h: 36, type: "rect" },
      ],
    },
    tolerances: {
      captureRadius: 28,     // nose-to-port distance to begin lock
      corridorLength: 230,   // visual approach funnel
      maxRelSpeed: 30,       // m/s (world px/s)
      maxAngleErrorDeg: 18,  // degrees off port opposite normal
      maxLateralOffset: 24,  // m off centerline
      maxAngVelDeg: 32,      // deg/s spin
      lockHoldTime: 0.55,    // seconds held inside zone to hard-dock
      safeBounceSpeed: 38,   // bumps below this deal minor damage
    },
    obstacles: [
      {
        id: "buoy-1",
        kind: "buoy",
        x: -25,
        y: 95,
        baseX: -25,
        baseY: 95,
        vx: 0,
        vy: 0,
        r: 22,
        angle: 0.4,
        angVel: 0.35,
        ampY: 18,
        freqY: 0.55,
      },
    ],
    beacon: null,
    gradeThresholds: {
      S: 3400,
      A: 2800,
      B: 2100,
    },
  },
  {
    id: 2,
    sectorCode: "SECTOR 02",
    stationName: "AETHER-2",
    subtitle: "High Orbit Research Lab",
    debriefText: "AETHER-2 hard-dock achieved. Full mission profile complete!",
    timeLimit: 180,
    baseScore: 2000,
    boundsRadius: 820,
    theme: {
      skyTop: "#030612",
      skyBottom: "#0f1533",
      planetCenter: { x: 260, y: 1220 },
      planetRadius: 1050,
      planetCore: "#1c2860",
      planetRim: "#818cf8",
      atmosphere: "rgba(99, 102, 241, 0.34)",
      starTint: "#e8edff",
      accent: "#60a5fa",
    },
    playerStart: {
      x: -360,
      y: -170,
      vx: 16,
      vy: 14,
      angle: 0.42,
      angVel: 0.08,
      fuel: 100,
      hull: 100,
    },
    station: {
      variant: "aether",
      baseX: 245,
      baseY: 30,
      baseAngle: Math.PI * 0.92, // slightly pitched docking port
      // Gentle orbital drift & attitude oscillation to test velocity/angle matching
      motion: {
        ampX: 28,
        ampY: 56,
        freqX: 0.24,
        freqY: 0.32,
        phaseY: 0.7,
        rotAmp: 0.22,   // ±12.6° gentle rocking
        rotFreq: 0.28,
      },
      portLocal: { x: 108, y: 0, radius: 17 },
      colliders: [
        // Main research spine
        { x: -16, y: 0, w: 202, h: 52, type: "rect" },
        // Dual cross hab modules
        { x: 18, y: 0, w: 54, h: 124, type: "rect" },
        // Forward dual solar wings
        { x: -58, y: -134, w: 42, h: 158, type: "rect" },
        { x: -58, y: 134, w: 42, h: 158, type: "rect" },
        // Aft reactor sphere
        { x: -124, y: 0, r: 34, type: "circle" },
        // Docking collar neck
        { x: 90, y: 0, w: 28, h: 36, type: "rect" },
      ],
    },
    tolerances: {
      captureRadius: 26,
      corridorLength: 245,
      maxRelSpeed: 23,
      maxAngleErrorDeg: 13,
      maxLateralOffset: 17,
      maxAngVelDeg: 22,
      lockHoldTime: 0.65,
      safeBounceSpeed: 32,
    },
    obstacles: [
      {
        id: "debris-1",
        kind: "panel",
        x: -75,
        y: -85,
        baseX: -75,
        baseY: -85,
        r: 23,
        angle: 0.2,
        angVel: 0.55,
        ampX: 20,
        freqX: 0.42,
        ampY: 36,
        freqY: 0.5,
      },
      {
        id: "debris-2",
        kind: "tank",
        x: -45,
        y: 120,
        baseX: -45,
        baseY: 120,
        r: 21,
        angle: 1.1,
        angVel: -0.45,
        ampX: 30,
        freqX: 0.36,
        ampY: 28,
        freqY: 0.62,
      },
      {
        id: "debris-3",
        kind: "rock",
        x: -195,
        y: 58,
        baseX: -195,
        baseY: 58,
        r: 20,
        angle: 2.3,
        angVel: 0.68,
        ampX: 16,
        freqX: 0.52,
        ampY: 36,
        freqY: 0.38,
      },
    ],
    // Optional high-value telemetry beacon tucked along the curved approach
    beacon: {
      x: -135,
      y: -175,
      r: 16,
      bonus: 500,
    },
    gradeThresholds: {
      S: 4900,
      A: 4100,
      B: 3200,
    },
  },
];
