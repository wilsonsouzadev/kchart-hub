/**
 * Interactive Architectural Energy Grid Background for K-Chart Hub.
 * Renders a razor-sharp obsidian architectural grid with continuous orthogonal
 * energy/laser streams that travel strictly along grid rails, bend 90 degrees
 * at intersections, and react organically to pointer movement, clicks, and
 * live chart sync events.
 *
 * Performance & Accessibility:
 * - Single fixed <canvas>, zero DOM thrashing, zero scroll listeners.
 * - Auto-pauses when tab is hidden.
 * - Renders a clean static architectural grid when prefers-reduced-motion is active.
 */
(function () {
  "use strict";

  const CELL = 52;
  const MAX_BEAMS = 32;
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];

  const PALETTES = [
    // Broadcast Emerald (Melon / Signal Jade)
    {
      core: "#10D978",
      glow: "rgba(16, 217, 120, 0.50)",
      tailRgb: "16, 217, 120",
      tip: "#DCFFE9",
    },
    // Seoul Champagne Gold (#1 / All-Kill Prestige)
    {
      core: "#F2B84B",
      glow: "rgba(242, 184, 75, 0.48)",
      tailRgb: "242, 184, 75",
      tip: "#FFF5D6",
    },
    // Alabaster Silver Filament
    {
      core: "#B4C2E8",
      glow: "rgba(180, 194, 232, 0.36)",
      tailRgb: "180, 194, 232",
      tip: "#FFFFFF",
    },
    // Subtle Crimson-Rose Pulse (Bugs/VIBE/YouTube accent)
    {
      core: "#FF3B6B",
      glow: "rgba(255, 59, 107, 0.38)",
      tailRgb: "255, 59, 107",
      tip: "#FFD6E2",
    },
  ];

  function pickPalette(mode) {
    const r = Math.random();
    if (mode === "gold") {
      return r < 0.65 ? PALETTES[1] : PALETTES[0];
    }
    if (mode === "jade") {
      return r < 0.65 ? PALETTES[0] : PALETTES[1];
    }
    if (r < 0.40) return PALETTES[0];
    if (r < 0.72) return PALETTES[1];
    if (r < 0.90) return PALETTES[2];
    return PALETTES[3];
  }

  function snap(v) {
    return Math.round(v / CELL) * CELL;
  }

  function initEnergyGrid() {
    const canvas = document.getElementById("energyGridCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reduceQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pointer = {
      x: width * 0.5,
      y: height * 0.35,
      tx: width * 0.5,
      ty: height * 0.35,
      active: false,
      lastNodeKey: "",
      lastSpawnAt: 0,
      lastX: 0,
      lastY: 0,
    };

    const beams = [];
    const ripples = [];
    let rafId = 0;
    let lastTs = 0;
    let ambientTimer = 0;

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (reducedMotion) {
        drawStaticGrid();
      }
    }

    function spawnBeam(opts) {
      if (beams.length >= MAX_BEAMS) {
        const ambientIdx = beams.findIndex((b) => b.source === "ambient");
        if (ambientIdx !== -1) {
          beams.splice(ambientIdx, 1);
        } else {
          beams.shift();
        }
      }

      const pal = pickPalette(opts.paletteMode);
      const sx = snap(opts.x);
      const sy = snap(opts.y);
      const dir = opts.dir != null ? opts.dir : Math.floor(Math.random() * 4);
      const isPulse = opts.source === "pulse";
      const isMouse = opts.source === "mouse";

      beams.push({
        points: [
          { x: sx, y: sy },
          { x: sx, y: sy },
        ],
        dir,
        speed: isPulse ? 370 + Math.random() * 110 : isMouse ? 280 + Math.random() * 120 : 145 + Math.random() * 95,
        maxLength: isPulse ? 170 + Math.random() * 90 : isMouse ? 145 + Math.random() * 110 : 120 + Math.random() * 130,
        distTraveled: 0,
        maxDist: isPulse ? 420 + Math.random() * 240 : isMouse ? 380 + Math.random() * 280 : 460 + Math.random() * 480,
        distToNextNode: CELL,
        pal,
        width: isPulse ? 1.85 : isMouse ? 1.55 : 1.15,
        alpha: isPulse ? 0.92 : isMouse ? 0.78 : 0.44,
        source: opts.source || "ambient",
      });
    }

    function spawnAmbient() {
      const cols = Math.max(2, Math.floor(width / CELL));
      const rows = Math.max(2, Math.floor(height / CELL));
      const edge = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      let dir = 0;
      if (edge === 0) {
        x = 0;
        y = Math.floor(Math.random() * rows) * CELL;
        dir = 0;
      } else if (edge === 1) {
        x = Math.floor(Math.random() * cols) * CELL;
        y = 0;
        dir = 1;
      } else if (edge === 2) {
        x = cols * CELL;
        y = Math.floor(Math.random() * rows) * CELL;
        dir = 2;
      } else {
        x = Math.floor(Math.random() * cols) * CELL;
        y = rows * CELL;
        dir = 3;
      }
      spawnBeam({ x, y, dir, source: "ambient" });
    }

    function burstAt(x, y, paletteMode) {
      if (reducedMotion) return;
      const sx = snap(x);
      const sy = snap(y);
      for (let d = 0; d < 4; d++) {
        spawnBeam({
          x: sx,
          y: sy,
          dir: d,
          source: "pulse",
          paletteMode: paletteMode || (d % 2 === 0 ? "jade" : "gold"),
        });
      }
      ripples.push({
        x: sx,
        y: sy,
        r: 4,
        maxR: 130,
        alpha: 0.55,
        color: paletteMode === "gold" ? "242, 184, 75" : "16, 217, 120",
      });
    }

    function trimTail(beam) {
      const pts = beam.points;
      let total = 0;
      for (let i = pts.length - 1; i > 0; i--) {
        const dx = pts[i].x - pts[i - 1].x;
        const dy = pts[i].y - pts[i - 1].y;
        const seg = Math.hypot(dx, dy);
        if (total + seg > beam.maxLength) {
          const keep = Math.max(0, beam.maxLength - total);
          const ratio = seg > 0 ? keep / seg : 0;
          pts[i - 1] = {
            x: pts[i].x - dx * ratio,
            y: pts[i].y - dy * ratio,
          };
          if (i - 1 > 0) {
            pts.splice(0, i - 1);
          }
          return;
        }
        total += seg;
      }
    }

    function updateBeam(beam, dt) {
      let step = beam.speed * dt;
      beam.distTraveled += step;

      while (step > 0) {
        const head = beam.points[beam.points.length - 1];
        if (step < beam.distToNextNode) {
          head.x += DX[beam.dir] * step;
          head.y += DY[beam.dir] * step;
          beam.distToNextNode -= step;
          step = 0;
        } else {
          head.x += DX[beam.dir] * beam.distToNextNode;
          head.y += DY[beam.dir] * beam.distToNextNode;
          head.x = snap(head.x);
          head.y = snap(head.y);
          step -= beam.distToNextNode;
          beam.distToNextNode = CELL;

          // Decide straight vs 90-deg turn at grid intersection (never 180-deg reversal)
          const turnRoll = Math.random();
          let nextDir = beam.dir;
          if (turnRoll < 0.24) {
            nextDir = (beam.dir + 1) % 4;
          } else if (turnRoll < 0.48) {
            nextDir = (beam.dir + 3) % 4;
          }

          if (nextDir !== beam.dir) {
            beam.dir = nextDir;
            beam.points.push({ x: head.x, y: head.y });
          }
        }
      }

      trimTail(beam);

      const head = beam.points[beam.points.length - 1];
      const outOfBounds =
        head.x < -CELL * 4 ||
        head.x > width + CELL * 4 ||
        head.y < -CELL * 4 ||
        head.y > height + CELL * 4;
      const done = beam.distTraveled > beam.maxDist + beam.maxLength;
      return !(outOfBounds || done);
    }

    function drawStaticGrid() {
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.028)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += CELL) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += CELL) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawGridAndCursorAura() {
      // Base subtle architectural rails
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.026)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += CELL) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += CELL) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();

      // Pointer conductive rail illumination
      if (pointer.active) {
        const radius = 240;
        const minX = Math.max(0, Math.floor((pointer.x - radius) / CELL) * CELL);
        const maxX = Math.min(width, Math.ceil((pointer.x + radius) / CELL) * CELL);
        const minY = Math.max(0, Math.floor((pointer.y - radius) / CELL) * CELL);
        const maxY = Math.min(height, Math.ceil((pointer.y + radius) / CELL) * CELL);

        const railGrad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          8,
          pointer.x,
          pointer.y,
          radius
        );
        railGrad.addColorStop(0, "rgba(16, 217, 120, 0.22)");
        railGrad.addColorStop(0.45, "rgba(242, 184, 75, 0.09)");
        railGrad.addColorStop(1, "rgba(16, 217, 120, 0)");

        ctx.strokeStyle = railGrad;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = minX; x <= maxX; x += CELL) {
          ctx.moveTo(x + 0.5, minY);
          ctx.lineTo(x + 0.5, maxY);
        }
        for (let y = minY; y <= maxY; y += CELL) {
          ctx.moveTo(minX, y + 0.5);
          ctx.lineTo(maxX, y + 0.5);
        }
        ctx.stroke();

        // Micro crosshair accents on intersections closest to cursor
        for (let x = minX; x <= maxX; x += CELL) {
          for (let y = minY; y <= maxY; y += CELL) {
            const dist = Math.hypot(x - pointer.x, y - pointer.y);
            if (dist < radius * 0.72) {
              const strength = 1 - dist / (radius * 0.72);
              ctx.strokeStyle = `rgba(242, 184, 75, ${(strength * 0.28).toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(x - 3.5 + 0.5, y + 0.5);
              ctx.lineTo(x + 3.5 + 0.5, y + 0.5);
              ctx.moveTo(x + 0.5, y - 3.5 + 0.5);
              ctx.lineTo(x + 0.5, y + 3.5 + 0.5);
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();
    }

    function drawBeam(beam) {
      const pts = beam.points;
      if (pts.length < 2) return;

      const fadeIn = Math.min(1, beam.distTraveled / 44);
      const remaining = beam.maxDist + beam.maxLength - beam.distTraveled;
      const fadeOut = Math.max(0, Math.min(1, remaining / beam.maxLength));
      const opacity = beam.alpha * fadeIn * fadeOut;
      if (opacity <= 0.01) return;

      let totalLen = 0;
      const segLens = [];
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        segLens.push(len);
        totalLen += len;
      }
      if (totalLen < 2) return;

      const head = pts[pts.length - 1];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      let acc = 0;
      for (let i = 0; i < segLens.length; i++) {
        const len = segLens[i];
        if (len < 0.2) continue;
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const t0 = acc / totalLen;
        const t1 = (acc + len) / totalLen;
        acc += len;

        const a0 = t0 * t0;
        const a1 = t1 * t1;

        // Pass 1: Outer luminous aura
        const glowGrad = ctx.createLinearGradient(
          p0.x + 0.5,
          p0.y + 0.5,
          p1.x + 0.5,
          p1.y + 0.5
        );
        glowGrad.addColorStop(
          0,
          `rgba(${beam.pal.tailRgb}, ${(a0 * opacity * 0.25).toFixed(3)})`
        );
        glowGrad.addColorStop(1, beam.pal.glow);
        ctx.globalAlpha = Math.max(0.04, a1 * opacity * 0.48);
        ctx.strokeStyle = glowGrad;
        ctx.lineWidth = beam.width * 3.8;
        ctx.beginPath();
        ctx.moveTo(p0.x + 0.5, p0.y + 0.5);
        ctx.lineTo(p1.x + 0.5, p1.y + 0.5);
        ctx.stroke();

        // Pass 2: Razor-sharp continuous laser core
        const coreGrad = ctx.createLinearGradient(
          p0.x + 0.5,
          p0.y + 0.5,
          p1.x + 0.5,
          p1.y + 0.5
        );
        coreGrad.addColorStop(
          0,
          `rgba(${beam.pal.tailRgb}, ${(a0 * opacity).toFixed(3)})`
        );
        coreGrad.addColorStop(1, t1 > 0.88 ? beam.pal.tip : beam.pal.core);
        ctx.globalAlpha = Math.max(0.08, a1 * opacity);
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = beam.width;
        ctx.beginPath();
        ctx.moveTo(p0.x + 0.5, p0.y + 0.5);
        ctx.lineTo(p1.x + 0.5, p1.y + 0.5);
        ctx.stroke();
      }

      // Pass 3: Incandescent leading tip flare
      const flareR = beam.width * 5.2;
      const tipGrad = ctx.createRadialGradient(
        head.x + 0.5,
        head.y + 0.5,
        0,
        head.x + 0.5,
        head.y + 0.5,
        flareR
      );
      tipGrad.addColorStop(0, beam.pal.tip);
      tipGrad.addColorStop(0.35, beam.pal.core);
      tipGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalAlpha = opacity * 0.85;
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.arc(head.x + 0.5, head.y + 0.5, flareR, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function drawRipples(dt) {
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += dt * 210;
        rp.alpha = Math.max(0, 0.55 * (1 - rp.r / rp.maxR));
        if (rp.r >= rp.maxR) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.strokeStyle = `rgba(${rp.color}, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(rp.x + 0.5, rp.y + 0.5, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function tick(ts) {
      if (reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      // Smooth pointer tracking
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 14);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 14);

      // Ambient autonomous beams
      ambientTimer -= dt;
      const ambientCount = beams.filter((b) => b.source === "ambient").length;
      if (ambientTimer <= 0 && ambientCount < 6) {
        spawnAmbient();
        ambientTimer = 0.75 + Math.random() * 1.1;
      }

      ctx.clearRect(0, 0, width, height);
      drawGridAndCursorAura();
      drawRipples(dt);

      for (let i = beams.length - 1; i >= 0; i--) {
        if (!updateBeam(beams[i], dt)) {
          beams.splice(i, 1);
        } else {
          drawBeam(beams[i]);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (reducedMotion) {
        drawStaticGrid();
        return;
      }
      if (!rafId) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    // Seed initial ambient beams for immediate atmosphere
    if (!reducedMotion) {
      for (let i = 0; i < 5; i++) {
        spawnAmbient();
      }
    }

    window.addEventListener("resize", resize, { passive: true });

    window.addEventListener(
      "pointermove",
      (e) => {
        pointer.tx = e.clientX;
        pointer.ty = e.clientY;
        pointer.active = true;

        if (reducedMotion) return;
        const nx = snap(e.clientX);
        const ny = snap(e.clientY);
        const key = nx + ":" + ny;
        const now = performance.now();
        if (key !== pointer.lastNodeKey && now - pointer.lastSpawnAt > 85) {
          const dx = e.clientX - pointer.lastX;
          const dy = e.clientY - pointer.lastY;
          let dir = 0;
          if (Math.abs(dx) >= Math.abs(dy)) {
            dir = dx >= 0 ? 0 : 2;
          } else {
            dir = dy >= 0 ? 1 : 3;
          }
          spawnBeam({ x: nx, y: ny, dir, source: "mouse" });
          if (Math.random() < 0.35) {
            const perp = (dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
            spawnBeam({ x: nx, y: ny, dir: perp, source: "mouse" });
          }
          pointer.lastNodeKey = key;
          pointer.lastSpawnAt = now;
        }
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerleave",
      () => {
        pointer.active = false;
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerdown",
      (e) => {
        if (reducedMotion) return;
        burstAt(e.clientX, e.clientY);
      },
      { passive: true }
    );

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        startLoop();
      }
    });

    if (reduceQuery.addEventListener) {
      reduceQuery.addEventListener("change", (e) => {
        reducedMotion = e.matches;
        if (reducedMotion) {
          beams.length = 0;
          drawStaticGrid();
        } else {
          startLoop();
        }
      });
    }

    // Public trigger for sync / all-kill celebrations
    window.KChartGrid = {
      burstAt,
      pulseCenter: (mode) => burstAt(width * 0.5, Math.min(height * 0.28, 240), mode || "jade"),
    };

    resize();
    startLoop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEnergyGrid);
  } else {
    initEnergyGrid();
  }
})();
