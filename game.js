// Core simulation & state machine for G0694: Orbital Docking
(() => {
  const STORAGE_KEY = "g0694_orbital_docking_best_v1";
  const FIXED_DT = 1 / 60;

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function radToDeg(r) {
    return (r * 180) / Math.PI;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function padScore(val) {
    return String(Math.max(0, Math.round(val))).padStart(4, "0");
  }

  // DOM References
  const canvas = document.getElementById("game-canvas");
  const hud = document.getElementById("hud");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayDebrief = document.getElementById("overlay-debrief");
  const overlayFail = document.getElementById("overlay-fail");

  const el = {
    sector: document.getElementById("hud-sector"),
    station: document.getElementById("hud-station"),
    fuelText: document.getElementById("hud-fuel-text"),
    fuelBar: document.getElementById("hud-fuel-bar"),
    hullText: document.getElementById("hud-hull-text"),
    hullBar: document.getElementById("hud-hull-bar"),
    pillPrecision: document.getElementById("pill-precision"),
    pillBrake: document.getElementById("pill-brake"),
    pillBeacon: document.getElementById("pill-beacon"),
    score: document.getElementById("hud-score"),
    timer: document.getElementById("hud-timer"),
    alertBanner: document.getElementById("alert-banner"),
    alertText: document.getElementById("alert-text"),
    controlsBar: document.getElementById("hud-controls-bar"),
    mfdState: document.getElementById("mfd-state"),
    mfdDist: document.getElementById("mfd-dist"),
    mfdVel: document.getElementById("mfd-vel"),
    mfdAng: document.getElementById("mfd-ang"),
    mfdLat: document.getElementById("mfd-lat"),
    mfdRot: document.getElementById("mfd-rot"),
    mfdPort: document.getElementById("mfd-port"),
    mfdDistItem: document.getElementById("mfd-dist-item"),
    mfdVelItem: document.getElementById("mfd-vel-item"),
    mfdAngItem: document.getElementById("mfd-ang-item"),
    mfdLatItem: document.getElementById("mfd-lat-item"),
    mfdRotItem: document.getElementById("mfd-rot-item"),
    mfdPortItem: document.getElementById("mfd-port-item"),
    mfdLockBar: document.getElementById("mfd-lock-bar"),
    chkVel: document.getElementById("chk-vel"),
    chkAng: document.getElementById("chk-ang"),
    chkLat: document.getElementById("chk-lat"),
    chkRot: document.getElementById("chk-rot"),
    btnAudio: document.getElementById("btn-audio"),
    btnRestart: document.getElementById("btn-restart"),
    btnPause: document.getElementById("btn-pause"),
    titleBest: document.getElementById("title-best-score"),
    debriefEyebrow: document.getElementById("debrief-eyebrow"),
    debriefTitle: document.getElementById("debrief-title"),
    debriefSub: document.getElementById("debrief-sub"),
    debriefGrade: document.getElementById("debrief-grade"),
    debriefTable: document.getElementById("debrief-table"),
    debriefTotalLabel: document.getElementById("debrief-total-label"),
    debriefTotal: document.getElementById("debrief-total"),
    debriefNewRecord: document.getElementById("debrief-new-record"),
    btnNextLevel: document.getElementById("btn-next-level"),
    failTitle: document.getElementById("fail-title"),
    failReason: document.getElementById("fail-reason"),
    failSector: document.getElementById("fail-sector"),
    failMinDist: document.getElementById("fail-mindist"),
    failFuel: document.getElementById("fail-fuel"),
    failHull: document.getElementById("fail-hull"),
  };

  const sound = new SoundEngine();
  const renderer = new GameRenderer(canvas);

  // Input state
  const keys = new Set();
  const bindEvents = () => {
    window.addEventListener("resize", () => renderer.resize());

    window.addEventListener("keydown", (e) => {
      const code = e.code;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
        e.preventDefault();
      }
      sound.unlock();
      keys.add(code);

      if (code === "KeyM") {
        toggleAudio();
      } else if (code === "KeyP" || code === "Escape") {
        if (state.mode === "playing") setPaused(true);
        else if (state.mode === "paused") setPaused(false);
      } else if (code === "KeyR") {
        if (state.mode === "playing" || state.mode === "paused" || state.mode === "failed") {
          startLevel(state.levelIndex, false);
        }
      } else if (code === "Enter") {
        if (state.mode === "title") {
          startMission();
        } else if (state.mode === "debrief") {
          if (state.levelIndex < LEVELS.length - 1) startLevel(state.levelIndex + 1, true);
          else startMission();
        } else if (state.mode === "failed") {
          startLevel(state.levelIndex, false);
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      keys.delete(e.code);
    });

    window.addEventListener("blur", () => {
      keys.clear();
      sound.silenceThrusters();
    });

    // Buttons
    document.getElementById("btn-start").addEventListener("click", () => {
      sound.unlock();
      startMission();
    });
    document.getElementById("btn-resume").addEventListener("click", () => setPaused(false));
    document.getElementById("btn-pause-restart").addEventListener("click", () => startLevel(state.levelIndex, false));
    document.getElementById("btn-pause-menu").addEventListener("click", returnToTitle);
    document.getElementById("btn-next-level").addEventListener("click", () => {
      sound.unlock();
      if (state.levelIndex < LEVELS.length - 1) startLevel(state.levelIndex + 1, true);
      else startMission();
    });
    document.getElementById("btn-debrief-retry").addEventListener("click", () => startLevel(state.levelIndex, false));
    document.getElementById("btn-debrief-menu").addEventListener("click", returnToTitle);
    document.getElementById("btn-fail-retry").addEventListener("click", () => startLevel(state.levelIndex, false));
    document.getElementById("btn-fail-menu").addEventListener("click", returnToTitle);
    el.btnAudio.addEventListener("click", () => {
      sound.unlock();
      toggleAudio();
    });
    el.btnRestart.addEventListener("click", () => {
      if (state.mode === "playing" || state.mode === "paused") startLevel(state.levelIndex, false);
    });
    el.btnPause.addEventListener("click", () => {
      if (state.mode === "playing") setPaused(true);
      else if (state.mode === "paused") setPaused(false);
    });
  };

  function toggleAudio() {
    const muted = sound.toggleMute();
    el.btnAudio.textContent = muted ? "OFF" : "SFX";
    el.btnAudio.classList.toggle("muted", muted);
  }

  function loadBestScore() {
    try {
      const val = Number(localStorage.getItem(STORAGE_KEY) || 0);
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(val) {
    try {
      localStorage.setItem(STORAGE_KEY, String(Math.round(val)));
    } catch (_) {}
  }

  // Game State
  const state = {
    mode: "title", // title | playing | paused | locking | debrief | failed
    levelIndex: 0,
    level: LEVELS[0],
    time: 0,
    elapsed: 0,
    timeLeft: LEVELS[0].timeLimit,
    cumulativeScore: 0,
    levelScores: [0, 0],
    bestScore: loadBestScore(),
    hasMoved: false,
    minDist: 9999,
    fuelEmptyTimer: 0,
    boundsWarnTimer: 0,
    lockProgress: 0,
    dockTransitionTimer: 0,
    damageFlash: 0,
    dockFlash: 0,
    impactCooldown: 0,
    player: {},
    station: {},
    obstacles: [],
    beacon: null,
    telemetry: null,
    thrusters: { fwd: 0, back: 0, left: 0, right: 0, ccw: 0, cw: 0 },
    particles: [],
    popups: [],
    camera: { x: 0, y: 0, zoom: 1, shake: 0 },
  };

  function initLevelEntities(index) {
    const lvl = LEVELS[index];
    state.levelIndex = index;
    state.level = lvl;
    state.elapsed = 0;
    state.timeLeft = lvl.timeLimit;
    state.hasMoved = false;
    state.minDist = 9999;
    state.fuelEmptyTimer = 0;
    state.boundsWarnTimer = 0;
    state.lockProgress = 0;
    state.dockTransitionTimer = 0;
    state.damageFlash = 0;
    state.dockFlash = 0;
    state.impactCooldown = 0;
    state.particles = [];
    state.popups = [];
    state.thrusters = { fwd: 0, back: 0, left: 0, right: 0, ccw: 0, cw: 0 };

    state.player = {
      x: lvl.playerStart.x,
      y: lvl.playerStart.y,
      vx: lvl.playerStart.vx,
      vy: lvl.playerStart.vy,
      angle: lvl.playerStart.angle,
      angVel: lvl.playerStart.angVel,
      fuel: lvl.playerStart.fuel,
      hull: lvl.playerStart.hull,
      radius: 16,
    };

    state.obstacles = lvl.obstacles.map((o) => ({
      ...o,
      vx: 0,
      vy: 0,
    }));

    state.beacon = lvl.beacon ? { ...lvl.beacon, collected: false } : null;

    updateStationKinematics(0);
    computeTelemetry();
    state.minDist = state.telemetry.dist;

    state.camera.x = lerp(state.player.x, state.station.x, 0.35);
    state.camera.y = lerp(state.player.y, state.station.y, 0.35);
    state.camera.zoom = computeIdealZoom();
    state.camera.shake = 0;
  }

  function updateStationKinematics(t) {
    const sc = state.level.station;
    const m = sc.motion;
    const x = sc.baseX + Math.sin(t * m.freqX) * m.ampX;
    const y = sc.baseY + Math.sin(t * m.freqY + (m.phaseY || 0)) * m.ampY;
    const vx = Math.cos(t * m.freqX) * m.ampX * m.freqX;
    const vy = Math.cos(t * m.freqY + (m.phaseY || 0)) * m.ampY * m.freqY;
    const angle = sc.baseAngle + Math.sin(t * m.rotFreq) * m.rotAmp;
    const angVel = Math.cos(t * m.rotFreq) * m.rotAmp * m.rotFreq;

    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const px = x + ca * sc.portLocal.x - sa * sc.portLocal.y;
    const py = y + sa * sc.portLocal.x + ca * sc.portLocal.y;

    const portVx = vx - angVel * (py - y);
    const portVy = vy + angVel * (px - x);

    state.station = {
      x,
      y,
      vx,
      vy,
      angle,
      angVel,
      portWorld: { x: px, y: py },
      portNormal: { x: ca, y: sa },
      portVel: { x: portVx, y: portVy },
    };
  }

  function updateObstacles(dt, t) {
    for (const o of state.obstacles) {
      const prevX = o.x;
      const prevY = o.y;
      if (o.ampX && o.freqX) {
        o.x = o.baseX + Math.sin(t * o.freqX) * o.ampX;
      }
      if (o.ampY && o.freqY) {
        o.y = o.baseY + Math.sin(t * o.freqY + 0.5) * o.ampY;
      }
      o.vx = (o.x - prevX) / dt;
      o.vy = (o.y - prevY) / dt;
      o.angle += (o.angVel || 0) * dt;
    }
  }

  function computeTelemetry() {
    const p = state.player;
    const s = state.station;
    const tol = state.level.tolerances;

    const noseX = p.x + Math.cos(p.angle) * 24;
    const noseY = p.y + Math.sin(p.angle) * 24;

    const dx = noseX - s.portWorld.x;
    const dy = noseY - s.portWorld.y;
    const dist = Math.hypot(dx, dy);

    const nx = s.portNormal.x;
    const ny = s.portNormal.y;
    const forwardDist = dx * nx + dy * ny;
    const latOffset = dx * -ny + dy * nx;

    const relVx = p.vx - s.portVel.x;
    const relVy = p.vy - s.portVel.y;
    const relSpeed = Math.hypot(relVx, relVy);

    // Target heading points opposite station port outward normal
    const targetAngle = s.angle + Math.PI;
    const angleErrRad = wrapAngle(p.angle - targetAngle);
    const angleErrDeg = radToDeg(angleErrRad);
    const relAngVelDeg = radToDeg(p.angVel - s.angVel);

    const velOk = relSpeed <= tol.maxRelSpeed;
    const angOk = Math.abs(angleErrDeg) <= tol.maxAngleErrorDeg;
    const latOk = Math.abs(latOffset) <= tol.maxLateralOffset;
    const rotOk = Math.abs(relAngVelDeg) <= tol.maxAngVelDeg;
    const inFront = forwardDist >= -10;
    const inRange = dist <= tol.captureRadius && inFront;
    const allNominal = velOk && angOk && latOk && rotOk && inFront;

    state.telemetry = {
      dist,
      forwardDist,
      latOffset,
      relSpeed,
      relVx,
      relVy,
      angleErrRad,
      angleErrDeg,
      relAngVelDeg,
      velOk,
      angOk,
      latOk,
      rotOk,
      inFront,
      inRange,
      allNominal,
    };

    if (dist < state.minDist) state.minDist = dist;
  }

  function computeIdealZoom() {
    const viewScale = Math.min(renderer.width / 1160, renderer.height / 700);
    const baseZoom = clamp(viewScale * 1.02, 0.72, 1.18);
    if (state.mode === "title") {
      return baseZoom * 0.96;
    }
    const dist = state.telemetry ? state.telemetry.dist : 300;
    const approachFactor = clamp((280 - dist) / 220, 0, 1);
    return baseZoom * (1 + approachFactor * 0.28);
  }

  function spawnGasParticle(localX, localY, dirAngle, power) {
    if (Math.random() > 0.65 * power + 0.15) return;
    const p = state.player;
    const ca = Math.cos(p.angle);
    const sa = Math.sin(p.angle);
    const wx = p.x + ca * localX - sa * localY;
    const wy = p.y + sa * localX + ca * localY;
    const spread = (Math.random() - 0.5) * 0.36;
    const wAngle = p.angle + dirAngle + spread;
    const speed = 75 + Math.random() * 85 * power;

    state.particles.push({
      x: wx,
      y: wy,
      vx: p.vx + Math.cos(wAngle) * speed,
      vy: p.vy + Math.sin(wAngle) * speed,
      size: 2.2 + Math.random() * 2.4,
      color: Math.random() > 0.35 ? "#bae6fd" : "#38bdf8",
      alpha: 0.55,
      life: 0.28 + Math.random() * 0.22,
      maxLife: 0.5,
      grow: true,
    });
  }

  function spawnSparks(x, y, count, color = "#fde047") {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 145;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 1.6 + Math.random() * 2.2,
        color: i % 3 === 0 ? "#fb7185" : color,
        alpha: 0.95,
        life: 0.3 + Math.random() * 0.35,
        maxLife: 0.65,
        grow: false,
      });
    }
  }

  function addPopup(x, y, text, color) {
    state.popups.push({ kind: "text", x, y, text, color, life: 1.25, maxLife: 1.25 });
  }

  function addRing(x, y, radius, expand, color) {
    state.popups.push({ kind: "ring", x, y, radius, expand, color, life: 0.75, maxLife: 0.75 });
  }

  function startMission() {
    state.cumulativeScore = 0;
    state.levelScores = [0, 0];
    startLevel(0, false);
  }

  function startLevel(index, keepCumulative) {
    if (!keepCumulative) {
      if (index === 0) {
        state.cumulativeScore = 0;
        state.levelScores = [0, 0];
      } else {
        state.cumulativeScore = state.levelScores[0] || 0;
      }
    }
    initLevelEntities(index);
    state.mode = "playing";
    syncOverlays();
    updateHUD();
  }

  function setPaused(paused) {
    if (paused && state.mode === "playing") {
      state.mode = "paused";
      sound.silenceThrusters();
    } else if (!paused && state.mode === "paused") {
      state.mode = "playing";
    }
    syncOverlays();
  }

  function returnToTitle() {
    sound.silenceThrusters();
    initLevelEntities(0);
    state.mode = "title";
    el.titleBest.textContent = padScore(state.bestScore);
    syncOverlays();
  }

  function syncOverlays() {
    overlayTitle.classList.toggle("hidden", state.mode !== "title");
    overlayPause.classList.toggle("hidden", state.mode !== "paused");
    overlayDebrief.classList.toggle("hidden", state.mode !== "debrief");
    overlayFail.classList.toggle("hidden", state.mode !== "failed");
    hud.classList.toggle("hidden", state.mode !== "playing" && state.mode !== "locking");
    el.titleBest.textContent = padScore(state.bestScore);
  }

  function triggerFailure(title, reason) {
    if (state.mode === "failed" || state.mode === "debrief") return;
    state.mode = "failed";
    sound.silenceThrusters();
    sound.playFail();
    state.camera.shake = 1;
    spawnSparks(state.player.x, state.player.y, 26, "#fb7185");

    el.failTitle.textContent = title;
    el.failReason.textContent = reason;
    el.failSector.textContent = `0${state.level.id}`;
    el.failMinDist.textContent = `${Math.round(state.minDist)} m`;
    el.failFuel.textContent = `${Math.round(state.player.fuel)}%`;
    el.failHull.textContent = `${Math.round(state.player.hull)}%`;

    syncOverlays();
  }

  function calculateLevelScore() {
    const lvl = state.level;
    const t = state.telemetry;
    const tol = lvl.tolerances;

    const base = lvl.baseScore;
    const velRatio = clamp(1 - t.relSpeed / tol.maxRelSpeed, 0, 1);
    const velBonus = Math.round(velRatio * 600);

    const angRatio = clamp(1 - Math.abs(t.angleErrDeg) / tol.maxAngleErrorDeg, 0, 1);
    const latRatio = clamp(1 - Math.abs(t.latOffset) / tol.maxLateralOffset, 0, 1);
    const alignBonus = Math.round((angRatio * 0.6 + latRatio * 0.4) * 600);

    const fuelBonus = Math.round(state.player.fuel * 10);
    const hullBonus = Math.round(state.player.hull * 5);
    const timeBonus = Math.round(clamp(state.timeLeft / lvl.timeLimit, 0, 1) * 500);
    const beaconBonus = state.beacon && state.beacon.collected ? state.beacon.bonus : 0;

    const total = base + velBonus + alignBonus + fuelBonus + hullBonus + timeBonus + beaconBonus;

    let grade = "C";
    if (total >= lvl.gradeThresholds.S) grade = "S";
    else if (total >= lvl.gradeThresholds.A) grade = "A";
    else if (total >= lvl.gradeThresholds.B) grade = "B";

    return { base, velBonus, alignBonus, fuelBonus, hullBonus, timeBonus, beaconBonus, total, grade };
  }

  function completeLevel() {
    const breakdown = calculateLevelScore();
    state.levelScores[state.levelIndex] = breakdown.total;
    state.cumulativeScore = state.levelScores.reduce((acc, v) => acc + (v || 0), 0);

    const isFinal = state.levelIndex >= LEVELS.length - 1;
    let isNewRecord = false;
    if (state.cumulativeScore > state.bestScore) {
      state.bestScore = state.cumulativeScore;
      saveBestScore(state.bestScore);
      isNewRecord = true;
    }

    el.debriefEyebrow.textContent = isFinal ? "MISSION ACCOMPLISHED" : "HARD DOCK CONFIRMED";
    el.debriefTitle.textContent = isFinal ? "G0694 MISSION COMPLETE" : `${state.level.sectorCode} COMPLETE`;
    el.debriefSub.textContent = state.level.debriefText;

    el.debriefGrade.textContent = breakdown.grade;
    el.debriefGrade.className = `grade-badge grade-${breakdown.grade.toLowerCase()}`;

    const rows = [
      { label: "Docking Completion", meta: state.level.stationName, val: `+${breakdown.base}` },
      { label: "Soft-Touch Velocity", meta: `${state.telemetry.relSpeed.toFixed(1)} m/s`, val: `+${breakdown.velBonus}` },
      { label: "Angle & Alignment", meta: `${Math.abs(state.telemetry.angleErrDeg).toFixed(1)}°`, val: `+${breakdown.alignBonus}` },
      { label: "Propellant Reserve", meta: `${Math.round(state.player.fuel)}%`, val: `+${breakdown.fuelBonus}` },
      { label: "Hull Integrity", meta: `${Math.round(state.player.hull)}%`, val: `+${breakdown.hullBonus}` },
      { label: "Time Efficiency", meta: formatTime(state.timeLeft), val: `+${breakdown.timeBonus}` },
    ];
    if (state.beacon) {
      rows.push({
        label: "Telemetry Beacon",
        meta: state.beacon.collected ? "ACQUIRED" : "SKIPPED",
        val: `+${breakdown.beaconBonus}`,
      });
    }

    el.debriefTable.innerHTML = rows
      .map(
        (r) =>
          `<div class="score-row"><span><span class="sr-label">${r.label}</span><span class="sr-meta">${r.meta}</span></span><span class="sr-val">${r.val}</span></div>`
      )
      .join("");

    el.debriefTotalLabel.textContent = isFinal ? "FINAL MISSION SCORE" : "CUMULATIVE SCORE";
    el.debriefTotal.textContent = padScore(state.cumulativeScore);
    el.debriefNewRecord.classList.toggle("hidden", !isNewRecord);
    el.btnNextLevel.textContent = isFinal ? "PLAY AGAIN" : "PROCEED TO SECTOR 02";

    state.mode = "debrief";
    syncOverlays();
  }

  function applyHullDamage(amount, hitX, hitY, label) {
    if (state.impactCooldown > 0 || state.mode !== "playing") return;
    state.impactCooldown = 0.28;
    const dmg = Math.max(4, Math.round(amount));
    state.player.hull = Math.max(0, state.player.hull - dmg);
    state.damageFlash = clamp(0.45 + dmg / 40, 0.45, 1);
    state.camera.shake = clamp(0.35 + dmg / 35, 0.35, 1);
    spawnSparks(hitX, hitY, 16, "#fde047");
    addPopup(hitX, hitY - 14, label || `HULL -${dmg}%`, "#fda4af");
    sound.playImpact(dmg / 35);

    if (state.player.hull <= 0) {
      triggerFailure("HULL BREACH", "Impact velocity exceeded G0694 structural tolerance.");
    }
  }

  function resolveCircleCollision(cx, cy, cr, cvx, cvy, restitution, label) {
    const p = state.player;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.hypot(dx, dy);
    const minDist = p.radius + cr;
    if (dist >= minDist || dist === 0) return false;

    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;
    p.x += nx * overlap;
    p.y += ny * overlap;

    const rvx = p.vx - cvx;
    const rvy = p.vy - cvy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const impactSpeed = -vn;
      p.vx -= (1 + restitution) * vn * nx;
      p.vy -= (1 + restitution) * vn * ny;
      p.angVel += (Math.random() - 0.5) * clamp(impactSpeed * 0.02, 0.1, 0.9);

      if (impactSpeed > 12) {
        const hitX = cx + nx * cr;
        const hitY = cy + ny * cr;
        const dmg = impactSpeed * 0.58;
        applyHullDamage(dmg, hitX, hitY, label);
      }
    }
    return true;
  }

  function resolveStationCollisions() {
    const p = state.player;
    const s = state.station;
    const sc = state.level.station;
    const tol = state.level.tolerances;

    // Allow smooth entry right at the docking port when aligned & slow
    const portGrace =
      state.telemetry.dist < tol.captureRadius + 16 &&
      state.telemetry.inFront &&
      state.telemetry.allNominal;

    const ca = Math.cos(-s.angle);
    const sa = Math.sin(-s.angle);

    for (const col of sc.colliders) {
      // Skip collar face check when safely docking
      if (portGrace && col.x > 60) continue;

      if (col.type === "circle") {
        const wx = s.x + Math.cos(s.angle) * col.x - Math.sin(s.angle) * col.y;
        const wy = s.y + Math.sin(s.angle) * col.x + Math.cos(s.angle) * col.y;
        const cvx = s.vx - s.angVel * (wy - s.y);
        const cvy = s.vy + s.angVel * (wx - s.x);
        resolveCircleCollision(wx, wy, col.r, cvx, cvy, 0.52);
      } else {
        // Transform player center to station local frame
        const dx = p.x - s.x;
        const dy = p.y - s.y;
        const lx = dx * ca - dy * sa;
        const ly = dx * sa + dy * ca;

        const hw = col.w * 0.5;
        const hh = col.h * 0.5;
        const closestX = clamp(lx, col.x - hw, col.x + hw);
        const closestY = clamp(ly, col.y - hh, col.y + hh);
        const ldx = lx - closestX;
        const ldy = ly - closestY;
        const dSq = ldx * ldx + ldy * ldy;

        if (dSq < p.radius * p.radius) {
          let lnx = 0;
          let lny = 0;
          let dist = Math.sqrt(dSq);
          if (dist > 0.0001) {
            lnx = ldx / dist;
            lny = ldy / dist;
          } else {
            // Inside rect fallback
            const penX = hw - Math.abs(lx - col.x);
            const penY = hh - Math.abs(ly - col.y);
            if (penX < penY) {
              lnx = lx >= col.x ? 1 : -1;
              dist = -penX;
            } else {
              lny = ly >= col.y ? 1 : -1;
              dist = -penY;
            }
          }

          const cosA = Math.cos(s.angle);
          const sinA = Math.sin(s.angle);
          const wnx = lnx * cosA - lny * sinA;
          const wny = lnx * sinA + lny * cosA;
          const hitX = s.x + closestX * cosA - closestY * sinA;
          const hitY = s.y + closestX * sinA + closestY * cosA;

          const overlap = p.radius - dist;
          p.x += wnx * overlap;
          p.y += wny * overlap;

          const cvx = s.vx - s.angVel * (hitY - s.y);
          const cvy = s.vy + s.angVel * (hitX - s.x);
          const rvx = p.vx - cvx;
          const rvy = p.vy - cvy;
          const vn = rvx * wnx + rvy * wny;
          if (vn < 0) {
            const impactSpeed = -vn;
            p.vx -= 1.52 * vn * wnx;
            p.vy -= 1.52 * vn * wny;
            p.angVel += (Math.random() - 0.5) * clamp(impactSpeed * 0.02, 0.08, 0.85);

            if (impactSpeed > 11) {
              const badDock = col.x > 60 && impactSpeed > tol.maxRelSpeed * 0.7;
              applyHullDamage(
                impactSpeed * 0.62,
                hitX,
                hitY,
                badDock ? "HARD CONTACT" : `HULL -${Math.max(4, Math.round(impactSpeed * 0.62))}%`
              );
            }
          }
        }
      }
    }
  }

  function stepPlaying(dt) {
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.impactCooldown > 0) state.impactCooldown -= dt;

    updateStationKinematics(state.elapsed);
    updateObstacles(dt, state.elapsed);

    const p = state.player;
    const precision = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const wantBrake = keys.has("Space") || keys.has("KeyZ");

    const fwd = keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0;
    const back = keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0;
    const left = keys.has("KeyQ") ? 1 : 0;
    const right = keys.has("KeyE") ? 1 : 0;
    const ccw = keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0;
    const cw = keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0;

    const anyManual = fwd || back || left || right || ccw || cw || wantBrake;
    if (anyManual) state.hasMoved = true;

    const scale = precision ? 0.36 : 1.0;
    const mainAccel = 66 * scale;
    const strafeAccel = 52 * scale;
    const angAccel = 2.45 * scale;

    const tr = { fwd: 0, back: 0, left: 0, right: 0, ccw: 0, cw: 0 };
    let fuelUsed = 0;
    let brakeEngaged = false;

    if (p.fuel > 0) {
      const ca = Math.cos(p.angle);
      const sa = Math.sin(p.angle);

      if (fwd) {
        p.vx += ca * mainAccel * dt;
        p.vy += sa * mainAccel * dt;
        tr.fwd = scale;
        fuelUsed += 2.6 * scale * dt;
        spawnGasParticle(-20, -6, Math.PI, scale);
        spawnGasParticle(-20, 6, Math.PI, scale);
      }
      if (back) {
        p.vx -= ca * mainAccel * 0.85 * dt;
        p.vy -= sa * mainAccel * 0.85 * dt;
        tr.back = scale;
        fuelUsed += 2.2 * scale * dt;
        spawnGasParticle(12, -11, 0, scale);
        spawnGasParticle(12, 11, 0, scale);
      }
      if (left) {
        // Strafe left in ship's local frame (+y is down in canvas, so left is +sa, -ca)
        p.vx += sa * strafeAccel * dt;
        p.vy -= ca * strafeAccel * dt;
        tr.left = scale;
        fuelUsed += 2.0 * scale * dt;
        spawnGasParticle(-2, 14, Math.PI * 0.5, scale);
      }
      if (right) {
        p.vx -= sa * strafeAccel * dt;
        p.vy += ca * strafeAccel * dt;
        tr.right = scale;
        fuelUsed += 2.0 * scale * dt;
        spawnGasParticle(-2, -14, -Math.PI * 0.5, scale);
      }
      if (ccw) {
        p.angVel -= angAccel * dt;
        tr.ccw = scale;
        fuelUsed += 1.45 * scale * dt;
        spawnGasParticle(13, 12, Math.PI * 0.5, scale * 0.85);
      }
      if (cw) {
        p.angVel += angAccel * dt;
        tr.cw = scale;
        fuelUsed += 1.45 * scale * dt;
        spawnGasParticle(13, -12, -Math.PI * 0.5, scale * 0.85);
      }

      // SAS Retro-Dampen matches station velocity & kills spin smoothly
      if (wantBrake) {
        const s = state.station;
        const rvx = p.vx - s.portVel.x;
        const rvy = p.vy - s.portVel.y;
        const rspd = Math.hypot(rvx, rvy);
        const rspin = p.angVel - s.angVel;

        if (rspd > 0.6 || Math.abs(rspin) > 0.015) {
          brakeEngaged = true;
          const dampLin = Math.min(1, 2.9 * dt);
          const dampAng = Math.min(1, 4.4 * dt);
          p.vx -= rvx * dampLin;
          p.vy -= rvy * dampLin;
          p.angVel -= rspin * dampAng;
          fuelUsed += (clamp(rspd / 55, 0.25, 1.35) * 3.1 + Math.abs(rspin) * 1.4) * dt;
          if (Math.random() < 0.45) {
            spawnGasParticle(-18, (Math.random() - 0.5) * 14, Math.PI, 0.45);
          }
        }
      }

      p.fuel = Math.max(0, p.fuel - fuelUsed);
    }

    state.thrusters = tr;
    const totalRcs = tr.fwd + tr.back + tr.left + tr.right + tr.ccw + tr.cw;
    sound.setThrusters(totalRcs, brakeEngaged, precision);

    // Subtle angular/speed clamp for playability
    p.angVel = clamp(p.angVel, -3.2, 3.2);
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 260) {
      p.vx = (p.vx / speed) * 260;
      p.vy = (p.vy / speed) * 260;
    }

    // Integrate motion
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle = wrapAngle(p.angle + p.angVel * dt);

    // Update telemetry BEFORE collision checks so port grace works accurately
    computeTelemetry();

    // Bonus telemetry beacon pickup (Level 2)
    if (state.beacon && !state.beacon.collected) {
      const bd = Math.hypot(p.x - state.beacon.x, p.y - state.beacon.y);
      if (bd < p.radius + state.beacon.r + 4) {
        state.beacon.collected = true;
        sound.playBeacon();
        addRing(state.beacon.x, state.beacon.y, 12, 54, "#fbbf24");
        addPopup(state.beacon.x, state.beacon.y - 12, `+${state.beacon.bonus} BEACON`, "#fde68a");
        spawnSparks(state.beacon.x, state.beacon.y, 14, "#fde047");
      }
    }

    // Obstacle collisions
    for (const obs of state.obstacles) {
      resolveCircleCollision(obs.x, obs.y, obs.r, obs.vx, obs.vy, 0.62);
    }

    // Station collisions
    resolveStationCollisions();

    // Recompute telemetry after any bounce
    computeTelemetry();

    // Proximity sonar ping when approaching station
    const t = state.telemetry;
    if (t.dist < 260) {
      const prox = clamp(1 - t.dist / 260, 0, 1);
      sound.playPing(t.allNominal, prox);
    }

    // Magnetic capture & docking lock state
    const tol = state.level.tolerances;
    if (t.inRange && t.allNominal) {
      state.lockProgress = Math.min(1, state.lockProgress + dt / tol.lockHoldTime);
      // Gentle magnetic latch guidance toward ideal collar seat
      const idealX = state.station.portWorld.x + state.station.portNormal.x * 24;
      const idealY = state.station.portWorld.y + state.station.portNormal.y * 24;
      p.x = lerp(p.x, idealX, 4.5 * dt);
      p.y = lerp(p.y, idealY, 4.5 * dt);
      p.vx = lerp(p.vx, state.station.portVel.x, 5.5 * dt);
      p.vy = lerp(p.vy, state.station.portVel.y, 5.5 * dt);
      const targetAngle = state.station.angle + Math.PI;
      p.angle = wrapAngle(p.angle + wrapAngle(targetAngle - p.angle) * 6 * dt);
      p.angVel = lerp(p.angVel, state.station.angVel, 6 * dt);

      if (state.lockProgress >= 1) {
        state.mode = "locking";
        state.dockTransitionTimer = 0.85;
        state.dockFlash = 1;
        state.thrusters = { fwd: 0, back: 0, left: 0, right: 0, ccw: 0, cw: 0 };
        sound.silenceThrusters();
        sound.playLockSuccess();
        addRing(state.station.portWorld.x, state.station.portWorld.y, 16, 120, "#4ade80");
        addPopup(state.station.portWorld.x, state.station.portWorld.y - 26, "HARD DOCK CONFIRMED", "#86efac");
        return;
      }
    } else {
      state.lockProgress = Math.max(0, state.lockProgress - dt * 1.8);
    }

    // Loss conditions
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      triggerFailure("MISSION TIMEOUT", "Orbital docking window closed before capture.");
      return;
    }

    const originDist = Math.hypot(p.x, p.y);
    if (originDist > state.level.boundsRadius) {
      state.boundsWarnTimer += dt;
      if (state.boundsWarnTimer >= 3.2) {
        triggerFailure("ORBITAL DRIFT ABORT", "Spacecraft departed the safe operations corridor.");
        return;
      }
    } else {
      state.boundsWarnTimer = 0;
    }

    if (p.fuel <= 0 && state.lockProgress <= 0) {
      state.fuelEmptyTimer += dt;
      if (state.fuelEmptyTimer >= 4.5) {
        triggerFailure("PROPELLANT DEPLETED", "RCS tanks exhausted before achieving magnetic lock.");
        return;
      }
    } else {
      state.fuelEmptyTimer = 0;
    }
  }

  function stepLocking(dt) {
    state.elapsed += dt;
    updateStationKinematics(state.elapsed);
    // Keep spacecraft rigidly attached to moving station port during celebratory lock moment
    const idealX = state.station.portWorld.x + state.station.portNormal.x * 24;
    const idealY = state.station.portWorld.y + state.station.portNormal.y * 24;
    state.player.x = idealX;
    state.player.y = idealY;
    state.player.angle = state.station.angle + Math.PI;
    state.dockTransitionTimer -= dt;
    if (state.dockTransitionTimer <= 0) {
      completeLevel();
    }
  }

  function stepTitle(dt) {
    updateStationKinematics(state.time * 0.45);
    updateObstacles(dt, state.time * 0.45);
    // Gentle scenic idle float for capsule on title screen
    state.player.x = -230 + Math.cos(state.time * 0.35) * 18;
    state.player.y = 40 + Math.sin(state.time * 0.52) * 26;
    state.player.angle = -0.14 + Math.sin(state.time * 0.4) * 0.08;
    computeTelemetry();
    state.camera.x = lerp(state.camera.x, 40, dt * 2);
    state.camera.y = lerp(state.camera.y, -10, dt * 2);
    state.camera.zoom = lerp(state.camera.zoom, computeIdealZoom(), dt * 2);
  }

  function stepVisuals(dt) {
    if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt * 2.2);
    if (state.dockFlash > 0) state.dockFlash = Math.max(0, state.dockFlash - dt * 1.4);
    if (state.camera.shake > 0) state.camera.shake = Math.max(0, state.camera.shake - dt * 2.8);

    // Smooth camera tracking biased toward station so player always sees both craft & target
    if (state.mode === "playing" || state.mode === "locking") {
      const targetBias = clamp((420 - state.telemetry.dist) / 420, 0.25, 0.58);
      const tx = lerp(state.player.x, state.station.portWorld.x, targetBias);
      const ty = lerp(state.player.y, state.station.portWorld.y, targetBias);
      state.camera.x = lerp(state.camera.x, tx, Math.min(1, dt * 4.2));
      state.camera.y = lerp(state.camera.y, ty, Math.min(1, dt * 4.2));
      state.camera.zoom = lerp(state.camera.zoom, computeIdealZoom(), Math.min(1, dt * 3.2));
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.985;
      pt.vy *= 0.985;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    // Update popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  function setMfdStatus(itemEl, status) {
    itemEl.classList.remove("ok", "warn", "bad");
    if (status) itemEl.classList.add(status);
  }

  function updateHUD() {
    if (state.mode !== "playing" && state.mode !== "locking") return;
    const p = state.player;
    const t = state.telemetry;
    const tol = state.level.tolerances;

    el.sector.textContent = state.level.sectorCode;
    el.station.textContent = state.level.stationName;

    const fuelPct = Math.round(p.fuel);
    el.fuelText.textContent = `${fuelPct}%`;
    el.fuelBar.style.width = `${fuelPct}%`;
    el.fuelBar.classList.toggle("warn", fuelPct <= 35 && fuelPct > 15);
    el.fuelBar.classList.toggle("danger", fuelPct <= 15);

    const hullPct = Math.round(p.hull);
    el.hullText.textContent = `${hullPct}%`;
    el.hullBar.style.width = `${hullPct}%`;
    el.hullBar.classList.toggle("warn", hullPct <= 60 && hullPct > 30);
    el.hullBar.classList.toggle("danger", hullPct <= 30);

    const precision = keys.has("ShiftLeft") || keys.has("ShiftRight");
    const braking = keys.has("Space") || keys.has("KeyZ");
    el.pillPrecision.classList.toggle("active", precision);
    el.pillBrake.classList.toggle("active-amber", braking && p.fuel > 0);

    if (state.beacon) {
      el.pillBeacon.classList.remove("hidden");
      el.pillBeacon.classList.toggle("collected", state.beacon.collected);
      el.pillBeacon.textContent = state.beacon.collected ? "BEACON +500" : "BEACON";
    } else {
      el.pillBeacon.classList.add("hidden");
    }

    const liveBonus = state.beacon && state.beacon.collected ? state.beacon.bonus : 0;
    el.score.textContent = padScore(state.cumulativeScore + liveBonus);
    el.timer.textContent = formatTime(state.timeLeft);
    el.timer.classList.toggle("warn", state.timeLeft <= 35 && state.timeLeft > 15);
    el.timer.classList.toggle("danger", state.timeLeft <= 15);

    // MFD telemetry readouts
    el.mfdDist.textContent = `${Math.round(t.dist)} m`;
    el.mfdVel.textContent = `${t.relSpeed.toFixed(1)} m/s`;
    el.mfdAng.textContent = `${t.angleErrDeg >= 0 ? "+" : ""}${t.angleErrDeg.toFixed(0)}°`;
    el.mfdLat.textContent = `${t.latOffset >= 0 ? "+" : ""}${Math.round(t.latOffset)} m`;
    el.mfdRot.textContent = `${Math.abs(t.relAngVelDeg).toFixed(0)} °/s`;

    setMfdStatus(el.mfdDistItem, t.inRange ? "ok" : t.dist < 140 ? "warn" : "");
    setMfdStatus(el.mfdVelItem, t.velOk ? "ok" : t.relSpeed <= tol.maxRelSpeed * 1.45 ? "warn" : "bad");
    setMfdStatus(el.mfdAngItem, t.angOk ? "ok" : Math.abs(t.angleErrDeg) <= tol.maxAngleErrorDeg * 1.8 ? "warn" : "bad");
    setMfdStatus(el.mfdLatItem, t.latOk ? "ok" : Math.abs(t.latOffset) <= tol.maxLateralOffset * 2 ? "warn" : "bad");
    setMfdStatus(el.mfdRotItem, t.rotOk ? "ok" : Math.abs(t.relAngVelDeg) <= tol.maxAngVelDeg * 1.7 ? "warn" : "bad");

    if (state.mode === "locking") {
      el.mfdState.textContent = "LOCKED";
      el.mfdState.className = "mfd-state ready";
      el.mfdPort.textContent = "HARD DOCK";
      setMfdStatus(el.mfdPortItem, "ok");
    } else if (t.inRange && t.allNominal) {
      el.mfdState.textContent = "LATCHING";
      el.mfdState.className = "mfd-state locking";
      el.mfdPort.textContent = "CAPTURE";
      setMfdStatus(el.mfdPortItem, "ok");
    } else if (t.allNominal && t.dist < tol.corridorLength) {
      el.mfdState.textContent = "GO DOCK";
      el.mfdState.className = "mfd-state ready";
      el.mfdPort.textContent = "ALIGNED";
      setMfdStatus(el.mfdPortItem, "ok");
    } else if (t.inRange && !t.allNominal) {
      el.mfdState.textContent = "ABORT SPD";
      el.mfdState.className = "mfd-state danger";
      el.mfdPort.textContent = "UNSAFE";
      setMfdStatus(el.mfdPortItem, "bad");
    } else {
      el.mfdState.textContent = "APPROACH";
      el.mfdState.className = "mfd-state";
      el.mfdPort.textContent = t.inFront ? "TRACKING" : "REAR SIDE";
      setMfdStatus(el.mfdPortItem, t.inFront ? "" : "warn");
    }

    el.mfdLockBar.style.width = `${Math.round(state.lockProgress * 100)}%`;
    el.chkVel.classList.toggle("ok", t.velOk);
    el.chkAng.classList.toggle("ok", t.angOk);
    el.chkLat.classList.toggle("ok", t.latOk);
    el.chkRot.classList.toggle("ok", t.rotOk);

    // Subtle controls hint fade once player is flying
    el.controlsBar.classList.toggle("dim", state.hasMoved && state.elapsed > 4);

    // Alert banner priority
    const originDist = Math.hypot(p.x, p.y);
    let bannerText = "";
    let bannerCls = "";
    if (state.mode === "locking") {
      bannerText = "HARD DOCK CONFIRMED";
      bannerCls = "ok";
    } else if (originDist > state.level.boundsRadius) {
      bannerText = `RETURN TO ZONE (${(3.2 - state.boundsWarnTimer).toFixed(1)}s)`;
      bannerCls = "danger";
    } else if (p.fuel <= 0) {
      bannerText = `PROP DEPLETED (${(4.5 - state.fuelEmptyTimer).toFixed(1)}s)`;
      bannerCls = "danger";
    } else if (t.inRange && t.allNominal) {
      bannerText = "MAGNETIC CAPTURE — HOLD STEADY";
      bannerCls = "ok";
    } else if (t.inRange && !t.allNominal) {
      bannerText = !t.velOk ? "MATCH VELOCITY — TOO FAST" : !t.angOk ? "CORRECT DOCKING ANGLE" : "STABILIZE CRAFT";
      bannerCls = "danger";
    } else if (t.dist < 110 && !t.velOk) {
      bannerText = "REDUCE APPROACH SPEED (SPACE / S)";
      bannerCls = "";
    } else if (originDist > state.level.boundsRadius * 0.84) {
      bannerText = "APPROACHING ORBITAL BOUNDARY";
      bannerCls = "";
    } else if (p.fuel <= 18) {
      bannerText = "LOW PROPELLANT RESERVE";
      bannerCls = "";
    }

    if (bannerText) {
      el.alertBanner.classList.remove("hidden", "danger", "ok");
      if (bannerCls) el.alertBanner.classList.add(bannerCls);
      el.alertText.textContent = bannerText;
    } else {
      el.alertBanner.classList.add("hidden");
    }
  }

  // Main Fixed-Timestep Loop
  let lastFrame = performance.now();
  let accumulator = 0;

  function loop(now) {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    accumulator += rawDt;

    while (accumulator >= FIXED_DT) {
      state.time += FIXED_DT;
      if (state.mode === "title") {
        stepTitle(FIXED_DT);
      } else if (state.mode === "playing") {
        stepPlaying(FIXED_DT);
      } else if (state.mode === "locking") {
        stepLocking(FIXED_DT);
      }
      if (state.mode !== "paused") {
        stepVisuals(FIXED_DT);
      }
      accumulator -= FIXED_DT;
    }

    renderer.render(state);
    updateHUD();
    requestAnimationFrame(loop);
  }

  // Boot
  bindEvents();
  initLevelEntities(0);
  state.mode = "title";
  syncOverlays();
  requestAnimationFrame(loop);
})();
