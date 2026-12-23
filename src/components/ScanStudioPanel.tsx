'use client';

import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BENCHMARK_JD_TEXT } from '@/lib/fixtures/benchmark';
import type { AtsAuditReport, JdRequirement, RequirementCategory } from '@/lib/types';
import { MotionButton, PORTAL_EASE } from '@/components/MotionPrimitives';

interface ScanStudioPanelProps {
  onScanComplete: (report: AtsAuditReport) => void;
}

const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  required_skill: 'Required',
  preferred_skill: 'Preferred',
  responsibility: 'Responsibility',
  soft_skill: 'Soft Skill',
};

export function ScanStudioPanel({ onScanComplete }: ScanStudioPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [resumeText, setResumeText] = useState('');
  const [inputMode, setInputMode] = useState<'file' | 'text'>('file');
  const [jdText, setJdText] = useState(BENCHMARK_JD_TEXT);
  const [resumeOnly, setResumeOnly] = useState(false);
  const [extractedReqs, setExtractedReqs] = useState<JdRequirement[] | null>(null);
  const [newTerm, setNewTerm] = useState('');
  const [newCategory, setNewCategory] = useState<RequirementCategory>('required_skill');
  const [loadingJd, setLoadingJd] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExtractJd = async () => {
    setError(null);
    if (!jdText.trim()) {
      setExtractedReqs(null);
      return;
    }
    setLoadingJd(true);
    try {
      const res = await fetch('/api/parse-jd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jdText }),
      });
      const data = (await res.json()) as {
        parsedJobDescription?: { requirements: JdRequirement[] };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'Failed to parse JD');
      setExtractedReqs(data.parsedJobDescription?.requirements ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to extract JD requirements.');
    } finally {
      setLoadingJd(false);
    }
  };

  const toggleRequirement = (id: string) => {
    setExtractedReqs((prev) =>
      prev ? prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)) : null
    );
  };

  const updateWeight = (id: string, weight: number) => {
    setExtractedReqs((prev) =>
      prev ? prev.map((r) => (r.id === id ? { ...r, weight } : r)) : null
    );
  };

  const addCustomRequirement = () => {
    const clean = newTerm.trim();
    if (!clean) return;
    const defaultWeight =
      newCategory === 'required_skill' ? 3 : newCategory === 'soft_skill' ? 1 : 2;
    const item: JdRequirement = {
      id: `custom_${Date.now()}`,
      term: clean,
      category: newCategory,
      weight: defaultWeight,
      aliases: [clean.toLowerCase()],
      sourceText: 'Added by user',
      enabled: true,
    };
    setExtractedReqs((prev) => [...(prev ?? []), item]);
    setNewTerm('');
  };

  const removeRequirement = (id: string) => {
    setExtractedReqs((prev) => (prev ? prev.filter((r) => r.id !== id) : null));
  };

  const handleRunScan = async (fixture?: 'uploaded' | 'benchmark') => {
    setError(null);
    setScanning(true);
    try {
      const form = new FormData();
      if (fixture) {
        form.append('fixture', fixture);
      } else if (inputMode === 'file') {
        if (!selectedFile) {
          throw new Error('Choose a PDF or DOCX resume file, or switch to Paste Text.');
        }
        form.append('file', selectedFile);
      } else {
        if (!resumeText.trim()) {
          throw new Error('Paste your resume text or switch to Upload PDF/DOCX.');
        }
        form.append('resumeText', resumeText);
      }

      if (!resumeOnly && jdText.trim()) {
        form.append('jdText', jdText);
        if (extractedReqs) {
          form.append('customRequirements', JSON.stringify(extractedReqs));
        }
      }

      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: form,
      });
      const data = (await res.json()) as { report?: AtsAuditReport; error?: string };
      if (!res.ok || !data.report) {
        throw new Error(data.error ?? 'Scan failed.');
      }
      onScanComplete(data.report);
      setTimeout(() => {
        document.getElementById('scene-score')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to run ATS scan.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <section
      aria-label="Resume Upload and Job Description Studio"
      className="relative overflow-hidden rounded-3xl border border-white/15 bg-white/[0.035] p-7 shadow-[0_24px_80px_-24px_rgba(245,208,97,0.18)] backdrop-blur-2xl sm:p-10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#38bdf8]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-[#f5d061]/10 blur-3xl"
      />

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-6">
        <div className="space-y-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#f5d061]/35 bg-[#f5d061]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#f5d061]">
            World 02 · Diagnostic Studio
          </span>
          <h2 className="font-display text-3xl font-bold tracking-tight text-white">
            Upload Resume &amp; Target Role
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
            Drop a PDF or DOCX resume to calculate your ATS score, strongest verified points, and exact changing points.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <MotionButton
            type="button"
            disabled={scanning}
            onClick={() => handleRunScan('uploaded')}
            className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-200 hover:border-white/35 hover:bg-white/10"
          >
            Load Uploaded Audit
          </MotionButton>
          <MotionButton
            type="button"
            disabled={scanning}
            onClick={() => handleRunScan('benchmark')}
            className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/40 bg-[#38bdf8]/15 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#bae6fd] hover:bg-[#38bdf8]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Run Demo Benchmark
          </MotionButton>
        </div>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="relative z-10 mt-6 flex items-start gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/50 px-5 py-4 text-sm text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              <strong className="font-semibold">Validation / Parsing Error:</strong> {error}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 mt-8 grid gap-8 lg:grid-cols-2">
        {/* Left: Resume Upload */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-300">
              01 · Resume File (PDF / DOCX)
            </span>
            <div className="relative inline-flex rounded-full border border-white/15 bg-black/50 p-1 text-xs">
              {(['file', 'text'] as const).map((mode) => {
                const active = inputMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setInputMode(mode)}
                    className={`relative rounded-full px-3.5 py-1 font-semibold transition-colors ${
                      active ? 'text-[#05050a]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="yukty-upload-mode"
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="absolute inset-0 rounded-full bg-[#f5d061]"
                      />
                    )}
                    <span className="relative z-10">
                      {mode === 'file' ? 'Upload File' : 'Paste Text'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {inputMode === 'file' ? (
            <motion.div
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) setSelectedFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`group relative flex min-h-[205px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border border-dashed p-8 text-center transition-all ${
                isDragging
                  ? 'border-[#f5d061] bg-[#f5d061]/15 shadow-[0_0_40px_rgba(245,208,97,0.25)]'
                  : selectedFile
                  ? 'border-emerald-400/70 bg-emerald-950/25'
                  : 'border-white/20 bg-black/45 hover:border-[#38bdf8]/60 hover:bg-[#38bdf8]/5'
              }`}
            >
              {/* Futuristic Corner HUD Reticles */}
              <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 rounded-tl-lg border-l-2 border-t-2 border-[#f5d061]/70" />
              <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4 rounded-tr-lg border-r-2 border-t-2 border-[#38bdf8]/70" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-[#38bdf8]/70" />
              <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 rounded-br-lg border-b-2 border-r-2 border-[#f5d061]/70" />
              {/* Subtle Continuous Scanner Sweep */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 h-[1.5px] bg-gradient-to-r from-transparent via-[#38bdf8]/70 to-transparent shadow-[0_0_14px_rgba(56,189,248,0.85)] animate-gold-laser"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setSelectedFile(f);
                }}
              />

              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#f5d061]/40 bg-gradient-to-br from-[#f5d061]/20 to-[#38bdf8]/15 text-[#f5d061] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                <FileUp className="h-6 w-6" />
              </div>

              {selectedFile ? (
                <div className="mt-4 space-y-1">
                  <p className="inline-flex items-center gap-2 text-base font-semibold text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Click to replace file
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-1.5">
                  <p className="text-base font-semibold text-white">
                    Drop PDF or DOCX resume here, or click to browse
                  </p>
                  <p className="text-sm text-zinc-400">
                    Inspects margins, font sizes, reading order &amp; rubric coverage
                  </p>
                </div>
              )}
            </motion.div>
          ) : (
            <textarea
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              rows={7}
              placeholder="Paste resume text here..."
              className="w-full rounded-2xl border border-white/15 bg-black/50 p-4 font-mono text-sm leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-[#f5d061] focus:outline-none"
            />
          )}
        </div>

        {/* Right: Job Description */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-300">
              02 · Target Job Description (Optional)
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-zinc-300">
              <input
                type="checkbox"
                checked={resumeOnly}
                onChange={(e) => setResumeOnly(e.target.checked)}
                className="h-4 w-4 accent-[#f5d061]"
              />
              Resume-only mode
            </label>
          </div>

          {!resumeOnly ? (
            <>
              <textarea
                value={jdText}
                onChange={(e) => {
                  setJdText(e.target.value);
                  setExtractedReqs(null);
                }}
                rows={6}
                placeholder="Paste job description here..."
                className="w-full rounded-2xl border border-white/15 bg-black/50 p-4 text-sm leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-[#f5d061] focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <MotionButton
                  type="button"
                  onClick={handleExtractJd}
                  disabled={loadingJd || !jdText.trim()}
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-200 hover:border-[#f5d061]/50 hover:text-white disabled:opacity-50"
                >
                  {loadingJd ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[#f5d061]" />
                  )}
                  Extract &amp; Edit JD Terms
                </MotionButton>
                <button
                  type="button"
                  onClick={() => {
                    setJdText(BENCHMARK_JD_TEXT);
                    setExtractedReqs(null);
                  }}
                  className="text-xs font-medium uppercase tracking-[0.14em] text-[#f5d061]/90 hover:text-[#ffe89e]"
                >
                  Reset Benchmark JD
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-black/40 p-6 text-sm leading-relaxed text-zinc-300">
              <strong className="text-white">Resume-Only Mode enabled:</strong> Job-match categories are marked{' '}
              <em>Not evaluated</em> and remaining weights (Parsing 37.5, Achievements 25, Grammar 25, Completeness 12.5) renormalize cleanly to 100.
            </div>
          )}
        </div>
      </div>

      {/* Editable Extracted JD Requirements */}
      <AnimatePresence>
        {!resumeOnly && extractedReqs && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease: PORTAL_EASE }}
            className="relative z-10 mt-7 overflow-hidden rounded-2xl border border-white/15 bg-black/50 p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#f5d061]">
                  Extracted JD Terms ({extractedReqs.filter((r) => r.enabled).length} active)
                </h3>
                <p className="mt-1 text-xs text-zinc-400">
                  Toggle terms, adjust weights (3 / 2 / 1), or add custom requirements before scoring.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newTerm}
                  onChange={(e) => setNewTerm(e.target.value)}
                  placeholder="Add skill..."
                  className="rounded-full border border-white/15 bg-black px-3.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[#f5d061] focus:outline-none"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as RequirementCategory)}
                  className="rounded-full border border-white/15 bg-black px-3 py-1.5 text-xs text-zinc-200"
                >
                  <option value="required_skill">Required (3)</option>
                  <option value="preferred_skill">Preferred (2)</option>
                  <option value="responsibility">Responsibility (2)</option>
                  <option value="soft_skill">Soft Skill (1)</option>
                </select>
                <MotionButton
                  type="button"
                  onClick={addCustomRequirement}
                  className="inline-flex items-center gap-1 rounded-full bg-[#f5d061] px-3.5 py-1.5 text-xs font-bold text-[#05050a]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </MotionButton>
              </div>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {extractedReqs.map((req) => (
                <div
                  key={req.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                    req.enabled
                      ? 'border-white/15 bg-white/5 text-zinc-100'
                      : 'border-white/5 bg-black/40 text-zinc-500 opacity-60'
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={req.enabled}
                      onChange={() => toggleRequirement(req.id)}
                      className="h-3.5 w-3.5 accent-[#f5d061]"
                    />
                    <span className="truncate font-medium">{req.term}</span>
                  </label>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="text-[11px] text-zinc-400">
                      {CATEGORY_LABELS[req.category]}
                    </span>
                    <select
                      value={req.weight}
                      onChange={(e) => updateWeight(req.id, Number(e.target.value))}
                      aria-label={`Weight for ${req.term}`}
                      className="rounded-lg border border-white/15 bg-black px-1.5 py-0.5 text-[11px] tabular-nums text-zinc-200"
                    >
                      <option value={3}>w=3</option>
                      <option value={2}>w=2</option>
                      <option value={1}>w=1</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => removeRequirement(req.id)}
                      className="p-0.5 text-zinc-500 hover:text-rose-400"
                      aria-label={`Remove ${req.term}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
        <span className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
          Deterministic Rubric v1.0.0 · No fabricated metrics
        </span>
        <MotionButton
          type="button"
          shimmer
          disabled={scanning}
          onClick={() => handleRunScan()}
          className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#f5d061] via-[#eab308] to-[#f5d061] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.18em] text-[#05050a] shadow-[0_0_28px_rgba(245,208,97,0.38)] hover:shadow-[0_0_40px_rgba(245,208,97,0.65)] disabled:opacity-60"
        >
          {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {scanning ? 'Scanning Resume...' : 'Check ATS Score & Recommendations'}
        </MotionButton>
      </div>
    </section>
  );
}
