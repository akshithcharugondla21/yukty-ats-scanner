'use client';

import React from 'react';
import { motion } from 'framer-motion';
import type { ScoreLabel } from '@/lib/types';
import { AnimatedNumber, PORTAL_EASE } from '@/components/MotionPrimitives';

interface ScoreRingProps {
  score: number;
  exactScore: number;
  label: ScoreLabel;
}

export function ScoreRing({ score, exactScore, label }: ScoreRingProps) {
  const radius = 68;
  const stroke = 9;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const clamped = Math.max(0, Math.min(100, exactScore));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const tone =
    score >= 85
      ? {
          ringStart: '#f5d061',
          ringEnd: '#38bdf8',
          glow: 'rgba(245, 208, 97, 0.34)',
          badge: 'border-[#f5d061]/50 bg-[#f5d061]/15 text-[#ffe89e]',
        }
      : score >= 75
      ? {
          ringStart: '#34d399',
          ringEnd: '#38bdf8',
          glow: 'rgba(52, 211, 153, 0.3)',
          badge: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
        }
      : score >= 60
      ? {
          ringStart: '#fbbf24',
          ringEnd: '#f97316',
          glow: 'rgba(251, 191, 36, 0.28)',
          badge: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
        }
      : {
          ringStart: '#fb7185',
          ringEnd: '#e11d48',
          glow: 'rgba(251, 113, 133, 0.28)',
          badge: 'border-rose-400/50 bg-rose-500/15 text-rose-200',
        };

  return (
    <div className="flex flex-wrap items-center gap-7">
      <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full blur-2xl animate-portal-pulse"
          style={{ backgroundColor: tone.glow }}
        />
        {/* Outer rotating futuristic scanner ticks */}
        <motion.svg
          width="160"
          height="160"
          viewBox="0 0 160 160"
          animate={{ rotate: 360 }}
          transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
          className="pointer-events-none absolute inset-0"
        >
          <circle
            cx="80"
            cy="80"
            r="76"
            fill="none"
            stroke="rgba(56,189,248,0.28)"
            strokeWidth="1"
            strokeDasharray="4 10"
          />
        </motion.svg>

        <svg height={radius * 2} width={radius * 2} className="relative -rotate-90">
          <defs>
            <linearGradient id="yuktyRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={tone.ringStart} />
              <stop offset="100%" stopColor={tone.ringEnd} />
            </linearGradient>
          </defs>
          <circle
            stroke="rgba(255,255,255,0.08)"
            fill="transparent"
            strokeWidth={stroke}
            r={normalizedRadius}
            cx={radius}
            cy={radius}
          />
          <motion.circle
            key={`${score}-${exactScore}`}
            stroke="url(#yuktyRingGrad)"
            fill="transparent"
            strokeWidth={stroke}
            strokeDasharray={`${circumference} ${circumference}`}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 1.1, ease: PORTAL_EASE }}
            strokeLinecap="round"
            r={normalizedRadius}
            cx={radius}
            cy={radius}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display tabular-nums text-[44px] font-bold leading-none tracking-tight text-white">
            <AnimatedNumber value={score} />
          </span>
          <span className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
            / 100
          </span>
        </div>
      </div>

      <div className="space-y-3">
        <motion.span
          key={label}
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: PORTAL_EASE }}
          className={`inline-flex items-center rounded-full border px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] ${tone.badge}`}
        >
          {label}
        </motion.span>
        <div className="tabular-nums text-sm text-zinc-400">
          Weighted exact:{' '}
          <strong className="font-semibold text-white">
            <AnimatedNumber value={exactScore} decimals={2} />
          </strong>{' '}
          / 100
        </div>
      </div>
    </div>
  );
}
