// High-detail procedural HTML5 Canvas renderer for G0694: Orbital Docking
class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.stars = [];
    this.dust = [];
    this.initStarfield();
    this.resize();
  }

  initStarfield() {
    this.stars = [];
    for (let i = 0; i < 210; i++) {
      const layer = i < 140 ? 0 : 1;
      this.stars.push({
        x: (Math.random() - 0.5) * 2600,
        y: (Math.random() - 0.5) * 1800,
        r: layer === 0 ? Math.random() * 1.15 + 0.35 : Math.random() * 1.7 + 0.7,
        alpha: layer === 0 ? Math.random() * 0.45 + 0.25 : Math.random() * 0.55 + 0.4,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: Math.random() * 1.4 + 0.4,
        parallax: layer === 0 ? 0.08 : 0.18,
      });
    }

    this.dust = [];
    for (let i = 0; i < 56; i++) {
      this.dust.push({
        x: (Math.random() - 0.5) * 1800,
        y: (Math.random() - 0.5) * 1200,
        r: Math.random() * 1.3 + 0.5,
        alpha: Math.random() * 0.22 + 0.06,
      });
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(320, rect.width || window.innerWidth);
    this.height = Math.max(240, rect.height || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(state) {
    const ctx = this.ctx;
    const { level, camera, time, player, station, telemetry, particles, popups, obstacles, beacon, mode } = state;
    const theme = level.theme;

    ctx.save();

    // 1. Deep orbital sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // 2. Parallax starfield
    this.drawStars(ctx, camera, time, theme.starTint);

    // 3. Apply camera transform
    const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 14 : 0;
    const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 14 : 0;

    ctx.translate(this.width * 0.5 + shakeX, this.height * 0.5 + shakeY);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // 4. Curved planet limb & atmospheric scattering
    this.drawPlanet(ctx, theme, time);

    // 5. Subtle reference coordinate grid & orbital bounds ring
    this.drawReferenceGrid(ctx, camera, level, player);

    // 6. Subtle orbital dust motes for motion perception
    this.drawDust(ctx, camera, time);

    // 7. Docking approach corridor & alignment funnel (world space attached to station port)
    this.drawApproachCorridor(ctx, station, level.tolerances, telemetry, time, mode);

    // 8. Bonus telemetry beacon (Level 2)
    if (beacon && !beacon.collected) {
      this.drawBeacon(ctx, beacon, time);
    }

    // 9. Obstacles / orbital debris
    for (const obs of obstacles) {
      this.drawObstacle(ctx, obs, time);
    }

    // 10. Orbital station
    this.drawStation(ctx, station, level.station, telemetry, time, state.lockProgress);

    // 11. World particles (RCS frost, sparks, debris chips)
    this.drawParticles(ctx, particles);

    // 12. Player spacecraft (G0694 capsule) & diegetic vectors
    if (mode !== "title") {
      this.drawVectors(ctx, player, station, telemetry, level.tolerances);
    }
    this.drawSpacecraft(ctx, player, state.thrusters, time, state.lockProgress, state.damageFlash);

    // 13. Shockwave rings & floating callouts
    this.drawPopups(ctx, popups);

    ctx.restore();

    // 14. Screen-space off-screen waypoint & soft vignette
    this.drawVignette(ctx, state.damageFlash, state.dockFlash);
    if (mode === "playing") {
      this.drawOffscreenIndicator(ctx, camera, station, player);
    }
  }

  drawStars(ctx, camera, time, tint) {
    ctx.save();
    for (const s of this.stars) {
      const sx = ((s.x - camera.x * s.parallax) % this.width + this.width * 1.5) % this.width;
      const sy = ((s.y - camera.y * s.parallax) % this.height + this.height * 1.5) % this.height;
      const twinkle = 0.78 + Math.sin(time * s.twinkleSpeed + s.twinklePhase) * 0.22;
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPlanet(ctx, theme, time) {
    const px = theme.planetCenter.x;
    const py = theme.planetCenter.y;
    const r = theme.planetRadius;

    ctx.save();
    // Outer atmospheric halo
    const atmoGrad = ctx.createRadialGradient(px, py, r * 0.96, px, py, r * 1.12);
    atmoGrad.addColorStop(0, theme.atmosphere);
    atmoGrad.addColorStop(0.45, theme.atmosphere.replace("0.34", "0.14"));
    atmoGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = atmoGrad;
    ctx.beginPath();
    ctx.arc(px, py, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Planet body
    const bodyGrad = ctx.createRadialGradient(px - r * 0.2, py - r * 0.75, r * 0.1, px, py, r);
    bodyGrad.addColorStop(0, theme.planetRim);
    bodyGrad.addColorStop(0.08, theme.planetCore);
    bodyGrad.addColorStop(0.55, "#071426");
    bodyGrad.addColorStop(1, "#02050c");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sunlit horizon crescent line
    ctx.strokeStyle = theme.planetRim;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, r, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();

    // Subtle cloud bands drifting softly along limb
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, r - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = "#e0f2fe";
    for (let i = 0; i < 6; i++) {
      const drift = Math.sin(time * 0.06 + i * 1.7) * 45;
      ctx.beginPath();
      ctx.ellipse(px - 220 + i * 115 + drift, py - r + 42 + (i % 3) * 18, 95 + (i % 2) * 40, 10, -0.08 + i * 0.025, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  drawReferenceGrid(ctx, camera, level, player) {
    const step = 120;
    const minX = Math.floor((camera.x - 1200) / step) * step;
    const maxX = Math.ceil((camera.x + 1200) / step) * step;
    const minY = Math.floor((camera.y - 900) / step) * step;
    const maxY = Math.ceil((camera.y + 900) / step) * step;

    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = minX; x <= maxX; x += step) {
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
    }
    for (let y = minY; y <= maxY; y += step) {
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
    }
    ctx.stroke();

    // Subtle orbital perimeter ring
    const distFromOrigin = Math.hypot(player.x, player.y);
    const nearEdge = distFromOrigin > level.boundsRadius * 0.78;
    ctx.strokeStyle = nearEdge ? "rgba(244, 63, 94, 0.42)" : "rgba(56, 189, 248, 0.14)";
    ctx.lineWidth = nearEdge ? 2.5 : 1.5;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, level.boundsRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawDust(ctx, camera, time) {
    ctx.save();
    ctx.fillStyle = "#93c5fd";
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      const dx = Math.sin(time * 0.14 + i) * 14;
      const dy = Math.cos(time * 0.11 + i * 1.3) * 10;
      ctx.globalAlpha = d.alpha;
      ctx.beginPath();
      ctx.arc(d.x + dx, d.y + dy, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawApproachCorridor(ctx, station, tol, telemetry, time, mode) {
    const port = station.portWorld;
    const nx = station.portNormal.x;
    const ny = station.portNormal.y;
    const angle = Math.atan2(ny, nx);
    const len = tol.corridorLength;

    let laneColor = "rgba(56, 189, 248, 0.34)";
    let chevronColor = "rgba(56, 189, 248, 0.55)";
    if (mode === "playing" && telemetry) {
      if (telemetry.allNominal && telemetry.inRange) {
        laneColor = "rgba(34, 197, 94, 0.65)";
        chevronColor = "rgba(74, 222, 128, 0.92)";
      } else if (telemetry.dist < len) {
        if (telemetry.angOk && telemetry.latOk) {
          laneColor = "rgba(245, 158, 11, 0.52)";
          chevronColor = "rgba(251, 191, 36, 0.78)";
        }
      }
    }

    ctx.save();
    ctx.translate(port.x, port.y);
    ctx.rotate(angle);

    // Subtle funnel glow
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, telemetry && telemetry.allNominal ? "rgba(34, 197, 94, 0.2)" : "rgba(56, 189, 248, 0.12)");
    grad.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -tol.maxLateralOffset * 0.85);
    ctx.lineTo(len, -tol.maxLateralOffset * 2.2);
    ctx.lineTo(len, tol.maxLateralOffset * 2.2);
    ctx.lineTo(0, tol.maxLateralOffset * 0.85);
    ctx.closePath();
    ctx.fill();

    // Dashed centerline rail
    ctx.strokeStyle = laneColor;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corridor boundary rails
    ctx.strokeStyle = laneColor;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -tol.maxLateralOffset);
    ctx.lineTo(len, -tol.maxLateralOffset * 2.05);
    ctx.moveTo(0, tol.maxLateralOffset);
    ctx.lineTo(len, tol.maxLateralOffset * 2.05);
    ctx.stroke();

    // Animated inward chevrons guiding player nose toward the port
    ctx.globalAlpha = 1;
    ctx.strokeStyle = chevronColor;
    ctx.lineWidth = 2;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = ((i / count) - time * 0.38) % 1;
      const u = (t + 1) % 1;
      const cx = 24 + u * (len - 40);
      const halfH = 12 + u * 16;
      const alpha = Math.sin(u * Math.PI);
      ctx.globalAlpha = alpha * 0.72;
      ctx.beginPath();
      ctx.moveTo(cx + 8, -halfH * 0.55);
      ctx.lineTo(cx, 0);
      ctx.lineTo(cx + 8, halfH * 0.55);
      ctx.stroke();
    }

    // Capture zone ring right at docking port
    ctx.globalAlpha = 1;
    const pulse = 1 + Math.sin(time * 5.2) * 0.06;
    ctx.strokeStyle = telemetry && telemetry.allNominal ? "#4ade80" : "rgba(56, 189, 248, 0.7)";
    ctx.lineWidth = telemetry && telemetry.inRange ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, tol.captureRadius * pulse, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.stroke();

    ctx.restore();
  }

  drawBeacon(ctx, beacon, time) {
    ctx.save();
    ctx.translate(beacon.x, beacon.y);

    // Pulse ring
    const p = (time * 0.85) % 1;
    ctx.strokeStyle = `rgba(251, 191, 36, ${(1 - p) * 0.65})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, beacon.r + p * 26, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating outer diamond
    ctx.rotate(time * 1.1);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-11, -11, 22, 22);

    // Inner glowing core
    ctx.fillStyle = "#fef08a";
    ctx.shadowColor = "#f59e0b";
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Label
    ctx.rotate(-time * 1.1);
    ctx.font = "700 9px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#fde68a";
    ctx.textAlign = "center";
    ctx.fillText("+500", 0, -22);

    ctx.restore();
  }

  drawObstacle(ctx, obs, time) {
    ctx.save();
    ctx.translate(obs.x, obs.y);

    // Subtle radar caution ring
    ctx.strokeStyle = "rgba(248, 113, 113, 0.22)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, obs.r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.rotate(obs.angle);

    if (obs.kind === "buoy") {
      // Comms relay buoy
      ctx.fillStyle = "#334155";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Stub antennas / mini panels
      ctx.fillStyle = "#0ea5e9";
      ctx.fillRect(-24, -4, 12, 8);
      ctx.fillRect(12, -4, 12, 8);
      ctx.strokeStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, -23);
      ctx.moveTo(0, 14);
      ctx.lineTo(0, 22);
      ctx.stroke();

      // Blinking amber beacon
      const blink = Math.sin(time * 5.4) > 0.35;
      ctx.fillStyle = blink ? "#fbbf24" : "#78350f";
      ctx.beginPath();
      ctx.arc(0, -23, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = blink ? "#fbbf24" : "#451a03";
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (obs.kind === "panel") {
      // Broken tumbling solar slat
      ctx.fillStyle = "#1e3a8a";
      ctx.strokeStyle = "#93c5fd";
      ctx.lineWidth = 1.4;
      ctx.fillRect(-24, -10, 48, 20);
      ctx.strokeRect(-24, -10, 48, 20);
      ctx.strokeStyle = "rgba(191, 219, 254, 0.35)";
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.lineTo(-12, 10);
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.moveTo(12, -10);
      ctx.lineTo(12, 10);
      ctx.moveTo(-24, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      // Jagged corner frame
      ctx.fillStyle = "#f97316";
      ctx.fillRect(-26, -3, 6, 6);
    } else if (obs.kind === "tank") {
      // Spent cryo tank canister
      ctx.fillStyle = "#cbd5e1";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-19, -12, 38, 24, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ea580c";
      ctx.fillRect(-6, -12, 10, 24);
      ctx.fillStyle = "#334155";
      ctx.fillRect(10, -8, 4, 16);
    } else {
      // Craggy orbital rock / micrometeoroid
      ctx.fillStyle = "#52525b";
      ctx.strokeStyle = "#a1a1aa";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-10, -19);
      ctx.lineTo(8, -17);
      ctx.lineTo(19, -4);
      ctx.lineTo(15, 13);
      ctx.lineTo(-2, 19);
      ctx.lineTo(-17, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3f3f46";
      ctx.beginPath();
      ctx.arc(-5, -3, 5, 0, Math.PI * 2);
      ctx.arc(7, 6, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawStation(ctx, station, config, telemetry, time, lockProgress) {
    ctx.save();
    ctx.translate(station.x, station.y);
    ctx.rotate(station.angle);

    const isAether = config.variant === "aether";

    // Draw solar wings first (behind main hull spine)
    const wingX = isAether ? -79 : -57;
    const wingW = isAether ? 42 : 38;
    const wingH = isAether ? 158 : 148;
    const wingGap = isAether ? 55 : 42;

    this.drawSolarWing(ctx, wingX, -wingGap - wingH, wingW, wingH, isAether);
    this.drawSolarWing(ctx, wingX, wingGap, wingW, wingH, isAether);

    // Truss connectors
    ctx.fillStyle = "#64748b";
    ctx.fillRect(wingX + wingW * 0.5 - 6, -wingGap - 8, 12, wingGap * 2 + 16);

    // Cross hab modules for Aether-2
    if (isAether) {
      ctx.fillStyle = "#d8e2ec";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-9, -62, 54, 124, 10);
      ctx.fill();
      ctx.stroke();

      // Module metallic shadow band
      ctx.fillStyle = "rgba(15, 23, 42, 0.22)";
      ctx.fillRect(-9, 26, 54, 32);

      // Glowing lab observation ports
      ctx.fillStyle = "#38bdf8";
      for (const py of [-44, -28, 28, 44]) {
        ctx.beginPath();
        ctx.arc(18, py, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle stripe accent
      ctx.fillStyle = "#6366f1";
      ctx.fillRect(-8, -50, 52, 7);
      ctx.fillRect(-8, 43, 52, 7);
    }

    // Aft reactor / cupola node
    const aftX = isAether ? -124 : -110;
    const aftR = isAether ? 34 : 28;
    const aftGrad = ctx.createRadialGradient(aftX - 8, -10, 4, aftX, 0, aftR);
    aftGrad.addColorStop(0, "#f1f5f9");
    aftGrad.addColorStop(0.65, "#94a3b8");
    aftGrad.addColorStop(1, "#334155");
    ctx.fillStyle = aftGrad;
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(aftX, 0, aftR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Main pressurized cylindrical core
    const coreX = isAether ? -117 : -105;
    const coreW = isAether ? 202 : 174;
    const coreH = isAether ? 52 : 48;
    const coreGrad = ctx.createLinearGradient(0, -coreH * 0.5, 0, coreH * 0.5);
    coreGrad.addColorStop(0, "#f8fafc");
    coreGrad.addColorStop(0.28, "#dbe4ee");
    coreGrad.addColorStop(0.75, "#94a3b8");
    coreGrad.addColorStop(1, "#475569");

    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(coreX, -coreH * 0.5, coreW, coreH, 8);
    ctx.fill();
    ctx.stroke();

    // Hull ribs & identification striping
    ctx.strokeStyle = "rgba(51, 65, 85, 0.45)";
    ctx.lineWidth = 1.5;
    for (let rx = coreX + 34; rx < coreX + coreW - 18; rx += 38) {
      ctx.beginPath();
      ctx.moveTo(rx, -coreH * 0.5 + 1);
      ctx.lineTo(rx, coreH * 0.5 - 1);
      ctx.stroke();
    }

    // Accent mission band
    ctx.fillStyle = isAether ? "#4f46e5" : "#0284c7";
    ctx.fillRect(coreX + 18, -coreH * 0.5 + 1, 14, coreH - 2);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(coreX + coreW - 22, -coreH * 0.5 + 1, 8, coreH - 2);

    // Station hull stencil (upright-readable relative to world)
    ctx.save();
    ctx.translate(isAether ? -32 : -18, -6);
    if (Math.cos(station.angle) < 0) ctx.rotate(Math.PI);
    ctx.font = "800 10px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(config.variant === "aether" ? "AETHER-2" : "HELIOS-1", 0, 0);
    ctx.restore();

    // Navigation strobes
    const strobe = Math.sin(time * 4.5) > 0.65;
    ctx.fillStyle = strobe ? "#f43f5e" : "#4c0519";
    ctx.beginPath();
    ctx.arc(wingX + wingW * 0.5, -wingGap - wingH + 6, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = strobe ? "#22c55e" : "#052e16";
    ctx.beginPath();
    ctx.arc(wingX + wingW * 0.5, wingGap + wingH - 6, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Docking Collar & Animated Magnetic Latches
    const px = config.portLocal.x;
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.6;
    ctx.fillRect(px - 20, -18, 22, 36);
    ctx.strokeRect(px - 20, -18, 22, 36);

    const clampShift = lockProgress * 6;
    ctx.fillStyle = lockProgress > 0 ? "#4ade80" : telemetry && telemetry.allNominal ? "#22c55e" : "#38bdf8";
    // Upper & lower latch jaws
    ctx.fillRect(px + 1, -20 + clampShift, 8, 7);
    ctx.fillRect(px + 1, 13 - clampShift, 8, 7);

    // Inner recessed port glow
    const glowColor = lockProgress > 0 || (telemetry && telemetry.allNominal) ? "#4ade80" : "#38bdf8";
    ctx.fillStyle = glowColor;
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = lockProgress > 0 ? 20 : 10;
    ctx.fillRect(px - 2, -11, 5, 22);
    ctx.shadowBlur = 0;

    // Crosshair target indicator right on port face
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(px + 4, 0, 14, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    ctx.restore();
  }

  drawSolarWing(ctx, x, y, w, h, isAether) {
    ctx.save();
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, isAether ? "#1e1b4b" : "#0c2461");
    grad.addColorStop(0.5, isAether ? "#312e81" : "#1d4ed8");
    grad.addColorStop(1, isAether ? "#1e3a8a" : "#0f172a");

    ctx.fillStyle = grad;
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    // Photovoltaic cell grid
    ctx.strokeStyle = isAether ? "rgba(165, 180, 252, 0.28)" : "rgba(147, 197, 253, 0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const cols = 3;
    for (let c = 1; c < cols; c++) {
      const lx = x + (w * c) / cols;
      ctx.moveTo(lx, y);
      ctx.lineTo(lx, y + h);
    }
    const rows = 8;
    for (let r = 1; r < rows; r++) {
      const ly = y + (h * r) / rows;
      ctx.moveTo(x, ly);
      ctx.lineTo(x + w, ly);
    }
    ctx.stroke();

    // Central spine strut
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(x + w * 0.5 - 1.5, y, 3, h);
    ctx.restore();
  }

  drawVectors(ctx, player, station, telemetry, tol) {
    if (!telemetry) return;

    // 1. Relative Velocity Vector from spacecraft nose/center
    const rvx = player.vx - station.vx;
    const rvy = player.vy - station.vy;
    const rSpeed = Math.hypot(rvx, rvy);
    if (rSpeed > 1.5) {
      const scale = Math.min(82, rSpeed * 1.45);
      const ux = rvx / rSpeed;
      const uy = rvy / rSpeed;
      const ex = player.x + ux * scale;
      const ey = player.y + uy * scale;

      const color = rSpeed <= tol.maxRelSpeed ? "#4ade80" : rSpeed <= tol.maxRelSpeed * 1.45 ? "#fbbf24" : "#fb7185";
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Arrowhead
      const ang = Math.atan2(uy, ux);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.45) * 8, ey - Math.sin(ang - 0.45) * 8);
      ctx.lineTo(ex - Math.cos(ang + 0.45) * 8, ey - Math.sin(ang + 0.45) * 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Faint alignment sightline & ideal nose-target tick when close
    if (telemetry.dist < 360) {
      const noseX = player.x + Math.cos(player.angle) * 26;
      const noseY = player.y + Math.sin(player.angle) * 26;
      ctx.save();
      ctx.strokeStyle = telemetry.angOk ? "rgba(74, 222, 128, 0.45)" : "rgba(56, 189, 248, 0.3)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(noseX, noseY);
      ctx.lineTo(noseX + Math.cos(player.angle) * Math.min(115, telemetry.dist), noseY + Math.sin(player.angle) * Math.min(115, telemetry.dist));
      ctx.stroke();
      ctx.setLineDash([]);

      // Diegetic target-heading tick orbiting the spacecraft nose
      const idealAngle = station.angle + Math.PI;
      const tx = player.x + Math.cos(idealAngle) * 34;
      const ty = player.y + Math.sin(idealAngle) * 34;
      ctx.translate(tx, ty);
      ctx.rotate(idealAngle);
      ctx.strokeStyle = telemetry.angOk ? "#4ade80" : "#fbbf24";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-4, -4);
      ctx.lineTo(2, 0);
      ctx.lineTo(-4, 4);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawSpacecraft(ctx, player, thrusters, time, lockProgress, damageFlash) {
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);

    // Animated RCS cold-gas plumes underneath hull nozzles
    const drawPlume = (x, y, dirAngle, power) => {
      if (power <= 0.01) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(dirAngle);
      const len = (14 + power * 24) * (0.85 + Math.random() * 0.3);
      const w = 3.2 + power * 2.8;
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, "rgba(224, 242, 254, 0.95)");
      grad.addColorStop(0.35, "rgba(56, 189, 248, 0.72)");
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -w * 0.45);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, w * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    if (thrusters) {
      drawPlume(-20, -6, Math.PI, thrusters.fwd);
      drawPlume(-20, 6, Math.PI, thrusters.fwd);
      drawPlume(12, -11, 0, thrusters.back);
      drawPlume(12, 11, 0, thrusters.back);
      drawPlume(-2, 14, Math.PI * 0.5, thrusters.left);
      drawPlume(-2, -14, -Math.PI * 0.5, thrusters.right);
      // Attitude torque jets
      drawPlume(13, 12, Math.PI * 0.5, thrusters.ccw * 0.85);
      drawPlume(-14, -12, -Math.PI * 0.5, thrusters.ccw * 0.85);
      drawPlume(13, -12, -Math.PI * 0.5, thrusters.cw * 0.85);
      drawPlume(-14, 12, Math.PI * 0.5, thrusters.cw * 0.85);
    }

    // Small aft solar stabilizer finlets
    ctx.fillStyle = "#1e3a8a";
    ctx.strokeStyle = "#93c5fd";
    ctx.lineWidth = 1;
    ctx.fillRect(-16, -21, 9, 9);
    ctx.strokeRect(-16, -21, 9, 9);
    ctx.fillRect(-16, 12, 9, 9);
    ctx.strokeRect(-16, 12, 9, 9);

    // Aft heat shield / service ring
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-21, -12, 9, 24, 3);
    ctx.fill();
    ctx.stroke();

    // Main G0694 capsule hull (ceramic white / metallic)
    const hullGrad = ctx.createLinearGradient(0, -14, 0, 14);
    hullGrad.addColorStop(0, damageFlash > 0.2 ? "#fda4af" : "#f8fafc");
    hullGrad.addColorStop(0.45, damageFlash > 0.2 ? "#f43f5e" : "#cbd5e1");
    hullGrad.addColorStop(1, "#64748b");

    ctx.fillStyle = hullGrad;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, -13);
    ctx.lineTo(4, -12);
    ctx.quadraticCurveTo(18, -9, 20, -5);
    ctx.lineTo(20, 5);
    ctx.quadraticCurveTo(18, 9, 4, 12);
    ctx.lineTo(-14, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mission ID orange/cyan chevron stripe
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(-10, -12, 5, 24);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(-3, -11, 2.5, 22);

    // Glowing cockpit cupola window
    ctx.fillStyle = "#0284c7";
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(8, 0, 5.5, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
    ctx.beginPath();
    ctx.arc(9.5, -1.3, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Nose Docking Probe Collar (critical visual cue matching station port!)
    ctx.fillStyle = "#475569";
    ctx.fillRect(19, -6, 6, 12);
    ctx.fillStyle = lockProgress > 0 ? "#4ade80" : "#38bdf8";
    ctx.shadowColor = lockProgress > 0 ? "#4ade80" : "#38bdf8";
    ctx.shadowBlur = lockProgress > 0 ? 16 : 6;
    ctx.fillRect(24, -4.5, 3, 9);
    ctx.shadowBlur = 0;

    // Gentle running strobe on capsule dorsal side
    const navBlink = Math.sin(time * 6) > 0.4;
    if (navBlink) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(-8, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawParticles(ctx, particles) {
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha * p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.grow ? 1 + (1 - alpha) * 1.4 : alpha), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPopups(ctx, popups) {
    ctx.save();
    for (const pop of popups) {
      const t = 1 - pop.life / pop.maxLife;
      if (pop.kind === "ring") {
        ctx.strokeStyle = pop.color;
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.lineWidth = 3 * (1 - t) + 0.8;
        ctx.beginPath();
        ctx.arc(pop.x, pop.y, pop.radius + t * pop.expand, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        ctx.font = "800 13px 'JetBrains Mono', monospace";
        ctx.fillStyle = pop.color;
        ctx.textAlign = "center";
        ctx.fillText(pop.text, pop.x, pop.y - t * 34);
      }
    }
    ctx.restore();
  }

  drawVignette(ctx, damageFlash, dockFlash) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.5,
      Math.min(this.width, this.height) * 0.34,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.72
    );
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(2, 6, 15, 0.48)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    if (damageFlash > 0.01) {
      ctx.fillStyle = `rgba(244, 63, 94, ${damageFlash * 0.28})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    if (dockFlash > 0.01) {
      ctx.fillStyle = `rgba(74, 222, 128, ${dockFlash * 0.24})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.restore();
  }

  drawOffscreenIndicator(ctx, camera, station, player) {
    const port = station.portWorld;
    const sx = (port.x - camera.x) * camera.zoom + this.width * 0.5;
    const sy = (port.y - camera.y) * camera.zoom + this.height * 0.5;
    const pad = 42;
    if (sx >= pad && sx <= this.width - pad && sy >= pad && sy <= this.height - pad) {
      return;
    }

    const ang = Math.atan2(port.y - player.y, port.x - player.x);
    const ix = Math.max(pad, Math.min(this.width - pad, this.width * 0.5 + Math.cos(ang) * (this.width * 0.42)));
    const iy = Math.max(pad + 60, Math.min(this.height - pad - 30, this.height * 0.5 + Math.sin(ang) * (this.height * 0.38)));

    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(ang);
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
