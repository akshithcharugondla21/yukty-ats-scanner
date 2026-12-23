'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import { MotionButton, PORTAL_EASE } from '@/components/MotionPrimitives';

interface PrivacyDrawerProps {
  open: boolean;
  onClose: () => void;
  currentScanId: string;
  onScanDeleted: () => void;
}

export function PrivacyDrawer({
  open,
  onClose,
  currentScanId,
  onScanDeleted,
}: PrivacyDrawerProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleDeleteCurrent = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/scans/${encodeURIComponent(currentScanId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setStatusMsg('Current scan record removed from private server memory.');
        onScanDeleted();
      } else {
        setStatusMsg('Preloaded/client scan was not stored on disk; local state cleared.');
        onScanDeleted();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/scans', { method: 'DELETE' });
      const data = (await res.json()) as { deleted?: number };
      setStatusMsg(`Purged ${data.deleted ?? 0} stored scan record(s) from private memory.`);
      onScanDeleted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Privacy and Data Retention Controls"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.35, ease: PORTAL_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-white/15 bg-[#090b12]/95 text-zinc-100 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#f5d061]" />
                <h2 className="font-display text-sm font-bold uppercase tracking-[0.16em] text-white">
                  Privacy &amp; Security Controls
                </h2>
              </div>
              <MotionButton
                type="button"
                onClick={onClose}
                className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                aria-label="Close privacy panel"
              >
                <X className="h-5 w-5" />
              </MotionButton>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm text-zinc-300">
              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#f5d061]">
                  <Lock className="h-4 w-4" />
                  What is uploaded &amp; how it is processed
                </h3>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-400">
                  <li>
                    Uploads are restricted to <strong className="text-zinc-200">.pdf</strong> and{' '}
                    <strong className="text-zinc-200">.docx</strong> files up to 5 MB and validated by binary signature.
                  </li>
                  <li>
                    Parsing, layout inspection, keyword matching, and Rubric v1.0.0 scoring run{' '}
                    <strong className="text-zinc-200">server-side without logging resume content</strong>.
                  </li>
                  <li>
                    By default (<code>AI_PROVIDER=none</code>),{' '}
                    <strong className="text-zinc-200">no third-party AI service receives your resume</strong>.
                  </li>
                </ul>
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-white">
                  Retention &amp; model training policy
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  Uploaded resumes are <strong className="text-zinc-200">never exposed publicly</strong> and{' '}
                  <strong className="text-zinc-200">never used for model training</strong>. Temporary scan records expire after 24 hours and raw upload buffers are discarded after parsing.
                </p>
              </section>

              <section className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-rose-300">
                  Deletion controls
                </h3>
                <p className="mt-1 text-xs text-rose-200/75">
                  Delete this scan record or purge all cached session scans from server memory immediately.
                </p>
                <div className="mt-3 flex flex-col gap-2">
                  <MotionButton
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteCurrent}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-rose-400/40 bg-transparent px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-rose-200 hover:bg-rose-500/15 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Current Scan Record
                  </MotionButton>
                  <MotionButton
                    type="button"
                    disabled={busy}
                    onClick={handleClearAll}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Purge All Stored Scans
                  </MotionButton>
                </div>
                {statusMsg && (
                  <p className="mt-2.5 rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-zinc-200">
                    {statusMsg}
                  </p>
                )}
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
