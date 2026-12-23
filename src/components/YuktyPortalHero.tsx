'use client';

import React, { useRef } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowDown, ArrowUpRight, Cpu, ShieldCheck, Sparkles } from 'lucide-react';
import { DroneSwarmCanvas } from '@/components/DroneSwarmCanvas';
import { MotionButton, PORTAL_EASE } from '@/components/MotionPrimitives';

interface YuktyPortalHeroProps {
  onEnterPortal: () => void;
  onQuickDemo: () => void;
  fileName: string;
  score: number;
}

const MARQUEE_ITEMS = [
  'ATS NEURAL SCANNER V1.0',
  'PDF & DOCX GEOMETRY ENGINE',
  '38-POINT RUBRIC TELEMETRY',
  'STRONGEST EDGE DETECTION',
  'CHANGING POINTS ENGINE',
  'ZERO FABRICATED METRICS',
  'CLEAN SINGLE-COLUMN EXPORT',
];

/**
 * World 01: Futuristic Yukty ATS Scanner Portal.
 * Renders the complete, razor-sharp 3D golden Yukty Y emblem inside
 * counter-rotating holographic HUD targeting rings & orbital drones.
 */
export function YuktyPortalHero({
  onEnterPortal,
  onQuickDemo,
  fileName,
  score,
}: YuktyPortalHeroProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const coreAnchorRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end start'],
  });

  const smoothWarp = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
    mass: 0.4,
  });

  const emblemScale = useTransform(smoothWarp, [0, 0.68], [1, 3.8]);
  const emblemOpacity = useTransform(smoothWarp, [0, 0.35, 0.62], [1, 0.72, 0]);
  const emblemY = useTransform(smoothWarp, [0, 0.68], [0, -24]);

  const hudScale = useTransform(smoothWarp, [0, 0.78], [1, 5.2]);
  const hudOpacity = useTransform(smoothWarp, [0, 0.48, 0.78], [1, 0.65, 0]);

  const horizonScaleX = useTransform(smoothWarp, [0, 0.72], [1, 2.5]);
  const horizonOpacity = useTransform(smoothWarp, [0, 0.45, 0.75], [0.85, 0.6, 0]);

  const editorialScale = useTransform(smoothWarp, [0, 0.65], [1, 1.1]);
  const editorialY = useTransform(smoothWarp, [0, 0.65], [0, -44]);
  const editorialOpacity = useTransform(smoothWarp, [0, 0.42, 0.68], [1, 0.65, 0]);

  return (
    <section
      id="scene-drone-world"
      ref={containerRef}
      aria-label="Yukty Futuristic ATS Scanner Portal"
      className="relative h-[150vh]"
    >
      <div className="sticky top-0 flex h-screen w-full flex-col justify-between overflow-hidden pt-20">
        {/* Batched Golden Particle-Y Drone Swarm + Perimeter Telemetry + Hyperspace Warp */}
        <DroneSwarmCanvas scrollProgress={smoothWarp} anchorRef={coreAnchorRef} />

        {/* Centerpiece: Golden Particle Yukty Y Emblem inside Futuristic HUD Scanner Rings */}
        <div className="pointer-events-none relative flex flex-1 flex-col items-center justify-center pb-2">
          <div ref={coreAnchorRef} className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52">
            {/* Counter-Rotating Futuristic HUD Reticle SVG */}
            <motion.div
              style={{
                scale: hudScale,
                opacity: hudOpacity,
                willChange: 'transform, opacity',
              }}
              className="pointer-events-none absolute flex items-center justify-center"
            >
              <motion.svg
                width="312"
                height="312"
                viewBox="0 0 312 312"
                animate={{ rotate: 360 }}
                transition={{ duration: 34, repeat: Infinity, ease: 'linear' }}
                className="h-[244px] w-[244px] sm:h-[304px] sm:w-[304px]"
              >
                <circle
                  cx="156"
                  cy="156"
                  r="146"
                  fill="none"
                  stroke="rgba(245, 208, 97, 0.22)"
                  strokeWidth="1"
                  strokeDasharray="10 8 2 8"
                />
                <circle
                  cx="156"
                  cy="156"
                  r="134"
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.3)"
                  strokeWidth="1.25"
                  strokeDasharray="48 164"
                />
              </motion.svg>

              <motion.svg
                width="264"
                height="264"
                viewBox="0 0 264 264"
                animate={{ rotate: -360 }}
                transition={{ duration: 22, repeat: Infinity, ease: 'linear' }}
                className="absolute h-[206px] w-[206px] sm:h-[256px] sm:w-[256px]"
              >
                <circle
                  cx="132"
                  cy="132"
                  r="120"
                  fill="none"
                  stroke="rgba(245, 208, 97, 0.34)"
                  strokeWidth="1.25"
                  strokeDasharray="24 58"
                />
              </motion.svg>
            </motion.div>

            {/* Transparent Stippled Particle Yukty Y Layer (locks in sync with canvas drones) */}
            <motion.div
              style={{
                scale: emblemScale,
                opacity: emblemOpacity,
                y: emblemY,
                willChange: 'transform, opacity',
              }}
              className="relative flex h-full w-full items-center justify-center"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(245,208,97,0.28)_0%,rgba(56,189,248,0.08)_50%,transparent_72%)] blur-xl animate-portal-pulse"
              />
              <motion.img
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 0.92, scale: 1 }}
                transition={{ duration: 0.85, delay: 0.55, ease: PORTAL_EASE }}
                src="/yukty-particle-y.png"
                alt="Yukty Golden Particle Y Emblem"
                className="relative h-full w-full select-none object-contain drop-shadow-[0_0_28px_rgba(245,208,97,0.55)]"
              />
              {/* Futuristic Scanning Laser Sweep across the Particle Y */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 h-[1.5px] bg-gradient-to-r from-transparent via-[#38bdf8] to-transparent opacity-80 shadow-[0_0_14px_rgba(56,189,248,0.95)] animate-gold-laser"
              />
            </motion.div>
          </div>

          {/* Futuristic HUD Telemetry Strip Below the Scanner Core */}
          <motion.div
            style={{ opacity: horizonOpacity }}
            className="mt-4 flex flex-wrap items-center justify-center gap-4 text-[10px] font-semibold uppercase tracking-[0.26em] text-zinc-400"
          >
            <span className="inline-flex items-center gap-1.5 text-[#38bdf8]">
              <Cpu className="h-3.5 w-3.5" />
              PARTICLE-Y SWARM ACTIVE
            </span>
            <span className="text-white/20">|</span>
            <span className="inline-flex items-center gap-1.5 text-[#f5d061]">
              <ShieldCheck className="h-3.5 w-3.5" />
              RUBRIC V1.0.0 VERIFIED
            </span>
          </motion.div>

          {/* Horizon Beam */}
          <motion.div
            style={{ scaleX: horizonScaleX, opacity: horizonOpacity }}
            className="mt-3 h-[1px] w-full max-w-6xl bg-gradient-to-r from-transparent via-[#f5d061]/70 to-transparent shadow-[0_0_20px_rgba(245,208,97,0.45)]"
          />
        </div>

        {/* Kinetic Gen-Z Futuristic Editorial Block */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.15, ease: PORTAL_EASE }}
          style={{
            scale: editorialScale,
            y: editorialY,
            opacity: editorialOpacity,
            willChange: 'transform, opacity',
          }}
          className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-7 sm:px-10"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/35 bg-[#38bdf8]/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#bae6fd] backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#38bdf8] animate-ping" />
            FUTURISTIC ATS DIAGNOSTIC PORTAL
          </div>

          <h1 className="mt-4 max-w-3xl font-display text-4xl font-bold leading-[1.06] tracking-[-0.03em] text-white sm:text-5xl lg:text-[56px]">
            Decode your resume.
            <br />
            <span className="bg-gradient-to-r from-[#fff3c4] via-[#f5d061] to-[#38bdf8] bg-clip-text text-transparent">
              Own the ATS shortlist.
            </span>
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300/90">
            Drop your PDF or DOCX into our precision scanner to unlock exact rubric scoring, strongest verified edges, and high-impact edits.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <MotionButton
              type="button"
              shimmer
              onClick={onEnterPortal}
              className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#f5d061] via-[#eab308] to-[#f5d061] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.18em] text-[#05050a] shadow-[0_0_32px_rgba(245,208,97,0.45)] hover:shadow-[0_0_46px_rgba(245,208,97,0.7)]"
            >
              <span>Launch ATS Scanner</span>
              <ArrowUpRight className="h-4 w-4" />
            </MotionButton>

            <MotionButton
              type="button"
              onClick={onQuickDemo}
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white backdrop-blur-md hover:border-[#38bdf8]/60 hover:bg-[#38bdf8]/15"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#38bdf8]" />
              <span>Benchmark Demo (100/100)</span>
            </MotionButton>

            <div className="ml-auto hidden items-center gap-2.5 rounded-full border border-white/10 bg-black/50 px-4 py-2 text-xs text-zinc-300 backdrop-blur-md md:inline-flex">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="max-w-[200px] truncate">{fileName}</span>
              <span className="font-bold text-[#f5d061] tabular-nums">{score}/100</span>
              <ArrowDown className="h-3.5 w-3.5 animate-bounce text-[#f5d061]" />
            </div>
          </div>
        </motion.div>

        {/* Kinetic Telemetry Marquee */}
        <motion.div
          style={{ opacity: editorialOpacity }}
          className="relative z-10 overflow-hidden border-t border-white/10 bg-black/45 py-2.5 backdrop-blur-md"
        >
          <div className="flex w-max items-center gap-8 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.26em] text-zinc-400 animate-marquee">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, i) => (
              <span key={i} className="inline-flex items-center gap-8">
                <span className={i % 2 === 0 ? 'text-[#f5d061]' : 'text-zinc-300'}>{item}</span>
                <span className="text-[#38bdf8]">✦</span>
              </span>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
