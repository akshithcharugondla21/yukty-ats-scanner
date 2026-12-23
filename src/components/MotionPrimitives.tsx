'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useInView,
  useScroll,
  useSpring,
  useTransform,
  type HTMLMotionProps,
} from 'framer-motion';

export const PORTAL_EASE = [0.22, 1, 0.36, 1] as const;

export function ScrollProgressCinemaBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2.5px] bg-white/5"
    >
      <motion.div
        style={{ scaleX, transformOrigin: '0% 50%' }}
        className="h-full w-full bg-gradient-to-r from-[#d4af37] via-[#f5d061] to-[#38bdf8] shadow-[0_0_14px_rgba(245,208,97,0.7)]"
      />
    </div>
  );
}

/**
 * Architectural vertical ruler along the right edge with glowing gold depth indicator
 * and clickable quick-warp dots for each world.
 */
export function RightTickRuler() {
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, { stiffness: 160, damping: 24 });
  const markerTop = useTransform(smooth, [0, 1], ['6%', '92%']);

  const ticks = Array.from({ length: 28 });

  return (
    <aside
      aria-hidden="true"
      className="pointer-events-none fixed bottom-6 right-3 top-20 z-30 hidden flex-col items-end justify-between lg:flex"
    >
      {ticks.map((_, idx) => (
        <span
          key={idx}
          className={`block h-[1px] ${
            idx % 5 === 0 ? 'w-4 bg-[#f5d061]/40' : 'w-2 bg-white/15'
          }`}
        />
      ))}
      <motion.div
        style={{ top: markerTop }}
        className="absolute right-0 flex -translate-y-1/2 items-center"
      >
        <span className="h-[2.5px] w-6 rounded-full bg-gradient-to-r from-[#38bdf8] to-[#f5d061] shadow-[0_0_12px_rgba(245,208,97,0.95)]" />
      </motion.div>
    </aside>
  );
}

interface CinemaSceneProps {
  id?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Bidirectional scroll-linked dimensional entrance:
 * Scrolling down zooms smoothly from depth (0.91 -> 1.0);
 * scrolling back up cleanly recedes back toward the previous world.
 */
export function CinemaScene({ id, children, className = '' }: CinemaSceneProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start 0.99', 'start 0.72'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 155,
    damping: 25,
    mass: 0.42,
  });

  const scale = useTransform(smoothProgress, [0, 1], [0.91, 1]);
  const y = useTransform(smoothProgress, [0, 1], [54, 0]);
  const opacity = useTransform(smoothProgress, [0, 0.4, 1], [0.22, 0.9, 1]);

  return (
    <motion.div
      id={id}
      ref={ref}
      style={{ scale, y, opacity, willChange: 'transform, opacity' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SlideReveal({
  children,
  direction = 'up',
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  direction?: 'left' | 'right' | 'up';
  delay?: number;
  className?: string;
}) {
  const initialOffset =
    direction === 'left'
      ? { x: -34, y: 0 }
      : direction === 'right'
      ? { x: 34, y: 0 }
      : { x: 0, y: 24 };

  return (
    <motion.div
      initial={{ opacity: 0, ...initialOffset, scale: 0.97 }}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.55, delay, ease: PORTAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface MotionButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  shimmer?: boolean;
  children?: React.ReactNode;
}

export function MotionButton({
  shimmer = false,
  className = '',
  children,
  disabled,
  ...rest
}: MotionButtonProps) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { scale: 1.035, y: -1.5 }}
      whileTap={disabled ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      disabled={disabled}
      className={`relative overflow-hidden ${className}`}
      {...rest}
    >
      {shimmer && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-gold-shimmer"
        />
      )}
      {children}
    </motion.button>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
}: {
  value: number;
  decimals?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (!inView) return;
    const durationMs = 820;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(value * eased);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, inView]);

  return (
    <span ref={ref} className="tabular-nums">
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display)}
    </span>
  );
}
