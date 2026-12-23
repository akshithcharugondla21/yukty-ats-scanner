'use client';

import React, { useEffect, useRef } from 'react';
import type { MotionValue } from 'framer-motion';
import { YUKTY_DRONE_POINTS } from '@/lib/yuktyDronePoints';

interface SwarmDrone {
  nx: number;
  ny: number;
  brightness: number;
  isCore: boolean;
  spawnAngle: number;
  spawnDist: number;
  size: number;
  phase: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tone: 0 | 1 | 2; // 0 = gold, 1 = champagne, 2 = cyan
}

interface PerimeterDrone {
  baseAngle: number;
  orbitRadiusFactor: number;
  speed: number;
  size: number;
  phase: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tone: 0 | 2;
}

interface AmbientStar {
  xFrac: number;
  yFrac: number;
  size: number;
  phase: number;
  speed: number;
}

interface DroneSwarmCanvasProps {
  scrollProgress: MotionValue<number>;
  anchorRef?: React.RefObject<HTMLDivElement | null>;
}

const CORE_TO_CANVAS_BOX_RATIO = 66 / 87;

/**
 * Futuristic Yukty Particle-Y Swarm & Hyperspace Portal Canvas:
 * - 900 batched golden micro-drones fly in and lock tightly onto the stippled Yukty Y coordinates
 *   matching public/yukty-particle-y.png with minimal Canvas 2D draw calls (<1ms/frame).
 * - Outer orbital gold & cyan telemetry drones circle the holographic scanner rings.
 * - Pauses particle rendering automatically once warped past the hero section (warp >= 0.99)
 *   and reassembles cleanly into the particle Y when scrolling back up.
 */
export function DroneSwarmCanvas({ scrollProgress, anchorRef }: DroneSwarmCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = canvas.clientWidth || 800;
    let height = canvas.clientHeight || 560;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!canvas) return;
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight * 0.72;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const initCenter = { x: width * 0.5, y: height * 0.34 };

    // Take 900 well-distributed points (points array is already deterministically shuffled)
    const activePoints = YUKTY_DRONE_POINTS.slice(0, 900);
    const swarm: SwarmDrone[] = activePoints.map(([nx, ny, brightness, isCore], i) => {
      const spawnAngle = Math.atan2(ny, nx) + ((i % 7) - 3) * 0.24;
      const spawnDist = 200 + (i % 19) * 16;
      return {
        nx,
        ny,
        brightness,
        isCore: isCore === 1,
        spawnAngle,
        spawnDist,
        size: isCore === 1 ? 1.05 + (i % 3) * 0.36 : 0.78 + (i % 3) * 0.26,
        phase: (i * 0.37) % (Math.PI * 2),
        x: prefersReducedMotion
          ? initCenter.x + nx * 82
          : initCenter.x + Math.cos(spawnAngle) * spawnDist,
        y: prefersReducedMotion
          ? initCenter.y + ny * 82
          : initCenter.y + Math.sin(spawnAngle) * spawnDist,
        vx: 0,
        vy: 0,
        tone: isCore === 1 ? (i % 4 === 0 ? 1 : 0) : i % 7 === 0 ? 2 : 0,
      };
    });

    const perimeter: PerimeterDrone[] = Array.from({ length: 56 }).map((_, i) => {
      const ring = i % 2;
      const baseAngle = (i / 56) * Math.PI * 2;
      const orbitRadiusFactor = ring === 0 ? 1.2 : 1.5;
      return {
        baseAngle,
        orbitRadiusFactor,
        speed: (ring === 0 ? 1 : -1) * (0.18 + (i % 4) * 0.04),
        size: 1.35 + (i % 3) * 0.5,
        phase: i * 0.43,
        x: initCenter.x + Math.cos(baseAngle) * 140,
        y: initCenter.y + Math.sin(baseAngle) * 140,
        vx: 0,
        vy: 0,
        tone: i % 3 === 0 ? 2 : 0,
      };
    });

    const stars: AmbientStar[] = Array.from({ length: 72 }).map((_, i) => ({
      xFrac: ((i * 73 + 17) % 100) / 100,
      yFrac: ((i * 41 + 29) % 100) / 100,
      size: 0.75 + (i % 3) * 0.45,
      phase: i * 0.6,
      speed: 0.5 + (i % 5) * 0.25,
    }));

    let rafId = 0;
    const startTime = performance.now();

    const draw = (now: number) => {
      const warp = Math.max(0, Math.min(1, scrollProgress.get()));

      // Skip all canvas drawing cleanly once scrolled past the Hero warp zone
      if (warp >= 0.985) {
        ctx.clearRect(0, 0, width, height);
        rafId = requestAnimationFrame(draw);
        return;
      }

      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.001;
      ctx.clearRect(0, 0, width, height);

      let centerX = width * 0.5;
      let centerY = height * 0.34;
      let emblemHalfBox = Math.min(width, height) * 0.14;

      const anchorEl = anchorRef?.current;
      if (anchorEl) {
        const canvasRect = canvas.getBoundingClientRect();
        const anchorRect = anchorEl.getBoundingClientRect();
        if (anchorRect.width > 10 && canvasRect.width > 10) {
          centerX = anchorRect.left + anchorRect.width * 0.5 - canvasRect.left;
          centerY = anchorRect.top + anchorRect.height * 0.5 - canvasRect.top;
          emblemHalfBox = anchorRect.width * 0.5;
        }
      }

      const formationSpan = emblemHalfBox * CORE_TO_CANVAS_BOX_RATIO;
      const warpExpand = 1 + Math.pow(warp, 1.45) * 5.0;
      const swarmAlpha = Math.max(0, 1 - Math.pow(warp, 1.3) * 1.15);

      // 1. Batched ambient stars
      ctx.fillStyle = `rgba(245, 208, 97, ${(0.28 * (1 - warp * 0.4)).toFixed(3)})`;
      ctx.beginPath();
      for (const s of stars) {
        const sx0 = s.xFrac * width;
        const sy0 = s.yFrac * height;
        const streak = 1 + Math.pow(warp, 1.3) * 3.4;
        const sx = centerX + (sx0 - centerX) * streak;
        const sy = centerY + (sy0 - centerY) * streak;
        ctx.moveTo(sx + s.size, sy);
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      }
      ctx.fill();

      // 2. Warm golden volumetric glow behind Y emblem
      const auraAlpha = Math.max(0, 0.28 * (1 - warp * 1.15));
      if (auraAlpha > 0.01) {
        const auraRadius = emblemHalfBox * (2.3 + warp * 1.5);
        const grad = ctx.createRadialGradient(centerX, centerY, 8, centerX, centerY, auraRadius);
        grad.addColorStop(0, `rgba(245, 208, 97, ${auraAlpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(234, 179, 8, ${(auraAlpha * 0.3).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(5, 5, 10, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, auraRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      const introProgress = prefersReducedMotion ? 1 : Math.min(1, t / 1.05);
      const easeIntro = 1 - Math.pow(1 - introProgress, 3);
      const spiralFactor = (1 - easeIntro);

      // Update positions and collect batched draw paths by tone (3 fill calls total instead of 900!)
      const goldPath = new Path2D();
      const champagnePath = new Path2D();
      const cyanPath = new Path2D();
      const warpTrailPath = warp > 0.06 ? new Path2D() : null;

      for (const d of swarm) {
        const restX = centerX + d.nx * formationSpan * warpExpand;
        const restY = centerY + d.ny * formationSpan * warpExpand;
        const swirlAngle = d.spawnAngle + spiralFactor * 1.7;
        const spiralOffset = spiralFactor * (135 + d.spawnDist * 0.42);
        const targetX = restX + Math.cos(swirlAngle) * spiralOffset;
        const targetY = restY + Math.sin(swirlAngle) * spiralOffset;

        if (prefersReducedMotion) {
          d.x = restX;
          d.y = restY;
        } else {
          const springK = warp > 0.05 ? 0.28 : d.isCore ? 0.28 : 0.16;
          const damping = warp > 0.05 ? 0.72 : 0.64;

          d.vx = (d.vx + (targetX - d.x) * springK) * damping;
          d.vy = (d.vy + (targetY - d.y) * springK) * damping;

          if (!d.isCore && warp < 0.12 && easeIntro > 0.9) {
            d.vx += Math.cos(t * 1.4 + d.phase) * 0.08;
            d.vy += Math.sin(t * 1.2 + d.phase) * 0.08;
          }

          if (mouseRef.current.active && warp < 0.3) {
            const mdx = d.x - mouseRef.current.x;
            const mdy = d.y - mouseRef.current.y;
            const mdist = Math.hypot(mdx, mdy);
            if (mdist > 1 && mdist < 62) {
              const force = ((62 - mdist) / 62) * (d.isCore ? 2.6 : 4.0);
              d.vx += (mdx / mdist) * force;
              d.vy += (mdy / mdist) * force;
            }
          }

          d.x += d.vx;
          d.y += d.vy;
        }

        if (swarmAlpha <= 0.02) continue;

        const pulse = d.isCore ? 0.8 + 0.2 * Math.sin(t * 3.1 + d.phase) : 0.55 + 0.35 * Math.sin(t * 2.2 + d.phase);
        const radius = Math.max(0.6, d.size * pulse * (1 + warp * 0.55));
        const targetPath = d.tone === 2 ? cyanPath : d.tone === 1 ? champagnePath : goldPath;
        targetPath.moveTo(d.x + radius, d.y);
        targetPath.arc(d.x, d.y, radius, 0, Math.PI * 2);

        if (warpTrailPath) {
          const outAngle = Math.atan2(d.ny, d.nx);
          warpTrailPath.moveTo(d.x, d.y);
          warpTrailPath.lineTo(
            d.x - Math.cos(outAngle) * warp * 30,
            d.y - Math.sin(outAngle) * warp * 30
          );
        }
      }

      // Perimeter scanner drones
      for (const p of perimeter) {
        const angle = p.baseAngle + t * p.speed;
        const r = emblemHalfBox * p.orbitRadiusFactor * warpExpand + Math.sin(t * 2.0 + p.phase) * 3;
        const targetX = centerX + Math.cos(angle) * r;
        const targetY = centerY + Math.sin(angle) * r;

        if (prefersReducedMotion) {
          p.x = targetX;
          p.y = targetY;
        } else {
          p.vx = (p.vx + (targetX - p.x) * 0.16) * 0.72;
          p.vy = (p.vy + (targetY - p.y) * 0.16) * 0.72;
          p.x += p.vx;
          p.y += p.vy;
        }

        if (swarmAlpha <= 0.02) continue;

        const radius = p.size * (1 + warp * 0.6);
        const targetPath = p.tone === 2 ? cyanPath : champagnePath;
        targetPath.moveTo(p.x + radius, p.y);
        targetPath.arc(p.x, p.y, radius, 0, Math.PI * 2);
      }

      if (swarmAlpha > 0.02) {
        if (warpTrailPath) {
          ctx.strokeStyle = `rgba(245, 208, 97, ${(swarmAlpha * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke(warpTrailPath);
        }
        ctx.fillStyle = `rgba(245, 208, 97, ${(swarmAlpha * 0.88).toFixed(3)})`;
        ctx.fill(goldPath);

        ctx.fillStyle = `rgba(255, 244, 194, ${(swarmAlpha * 0.94).toFixed(3)})`;
        ctx.fill(champagnePath);

        ctx.fillStyle = `rgba(125, 211, 252, ${(swarmAlpha * 0.82).toFixed(3)})`;
        ctx.fill(cyanPath);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    const handleMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        active: true,
      };
    };
    const handleLeave = () => {
      mouseRef.current.active = false;
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    canvas.addEventListener('mouseleave', handleLeave);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMove);
      canvas.removeEventListener('mouseleave', handleLeave);
    };
  }, [scrollProgress, anchorRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-auto absolute inset-0 h-full w-full"
    />
  );
}
