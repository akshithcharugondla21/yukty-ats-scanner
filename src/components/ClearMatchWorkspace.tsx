'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  HelpCircle,
  Info,
  Layers,
  PenLine,
  RefreshCw,
  RotateCcw,
  SearchCheck,
  Shield,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AtsAuditReport,
  EditableBlock,
  MatchStatus,
  Severity,
} from '@/lib/types';
import { buildEditedResumeLines } from '@/lib/export/exporters';
import { ScoreRing } from '@/components/ScoreRing';
import { ScanStudioPanel } from '@/components/ScanStudioPanel';
import { PrivacyDrawer } from '@/components/PrivacyDrawer';
import { YuktyPortalHero } from '@/components/YuktyPortalHero';
import {
  CinemaScene,
  MotionButton,
  PORTAL_EASE,
  RightTickRuler,
  ScrollProgressCinemaBar,
  SlideReveal,
} from '@/components/MotionPrimitives';

interface ClearMatchWorkspaceProps {
  initialReport: AtsAuditReport;
}

type TabId =
  | 'overview'
  | 'job_match'
  | 'ats_format'
  | 'grammar'
  | 'sections'
  | 'recommendations'
  | 'editor_export';

const SEVERITY_BADGE: Record<Severity, string> = {
  critical: 'border-rose-400/50 bg-rose-950/60 text-rose-200',
  high: 'border-orange-400/50 bg-orange-950/50 text-orange-200',
  medium: 'border-amber-400/40 bg-amber-950/40 text-amber-200',
  low: 'border-white/20 bg-white/5 text-zinc-300',
};

const MATCH_BADGE: Record<MatchStatus, string> = {
  Found: 'border-emerald-400/40 bg-emerald-950/40 text-emerald-300',
  'Partial evidence': 'border-amber-400/40 bg-amber-950/40 text-amber-200',
  'Not found': 'border-rose-400/40 bg-rose-950/40 text-rose-300',
  Ambiguous: 'border-white/20 bg-white/5 text-zinc-300',
};

export function ClearMatchWorkspace({ initialReport }: ClearMatchWorkspaceProps) {
  const [report, setReport] = useState<AtsAuditReport>(initialReport);
  const [editableBlocks, setEditableBlocks] = useState<EditableBlock[]>(initialReport.editableBlocks);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [showReturnWarp, setShowReturnWarp] = useState(false);

  const [showAllStrengths, setShowAllStrengths] = useState(false);
  const [showAllChanges, setShowAllChanges] = useState(false);

  const [keywordFilter, setKeywordFilter] = useState<'All' | MatchStatus>('All');
  const [formatSeverityFilter, setFormatSeverityFilter] = useState<'All' | Severity>('All');
  const [grammarSeverityFilter, setGrammarSeverityFilter] = useState<'All' | Severity>('All');
  const [activePagePreview, setActivePagePreview] = useState<number>(0);

  const [removeBenchmarkNote, setRemoveBenchmarkNote] = useState(true);
  const [removeDupGithub, setRemoveDupGithub] = useState(true);
  const [removePortfolioPlaceholder, setRemovePortfolioPlaceholder] = useState(true);
  const [exportBusy, setExportBusy] = useState<'pdf' | 'docx' | 'markdown' | null>(null);
  const [rescoreBusy, setRescoreBusy] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setShowReturnWarp(window.scrollY > window.innerHeight * 0.75);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const applyNewReport = (next: AtsAuditReport, msg?: string) => {
    setReport(next);
    setEditableBlocks(next.editableBlocks);
    setActivePagePreview(0);
    setShowAllStrengths(false);
    setShowAllChanges(false);
    if (msg) setBannerMessage(msg);
  };

  const scrollToScene = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLoadFixture = async (
    fixture: 'uploaded' | 'benchmark',
    scrollTarget?: string
  ) => {
    setBannerMessage(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fixture }),
      });
      const data = (await res.json()) as { report?: AtsAuditReport; error?: string };
      if (res.ok && data.report) {
        applyNewReport(
          data.report,
          fixture === 'benchmark'
            ? 'Loaded 1-page clean benchmark demo scan (scored dynamically from parsed text).'
            : 'Loaded uploaded 2-page Arjun Mehta resume audit.'
        );
        if (scrollTarget) {
          setTimeout(() => scrollToScene(scrollTarget), 120);
        }
      }
    } catch {
      setBannerMessage('Unable to load scan fixture.');
    }
  };

  const updateBlockStatus = (id: string, status: EditableBlock['status'], customText?: string) => {
    setEditableBlocks((prev) =>
      prev.map((b) => {
        if (b.id !== id) return b;
        if (status === 'accepted') return { ...b, status, currentText: b.suggestedText };
        if (status === 'rejected') return { ...b, status, currentText: b.originalText };
        if (status === 'custom' && customText !== undefined) {
          return { ...b, status: 'custom', currentText: customText };
        }
        return { ...b, status: 'pending', currentText: b.originalText };
      })
    );
  };

  const editedPreviewLines = useMemo(
    () =>
      buildEditedResumeLines(report.parsedResume, editableBlocks, {
        removeSuspiciousMetaSections: removeBenchmarkNote,
        removeDuplicateLinks: removeDupGithub,
        removePortfolioPlaceholder,
      }),
    [report.parsedResume, editableBlocks, removeBenchmarkNote, removeDupGithub, removePortfolioPlaceholder]
  );

  const handleRescoreEditedDraft = async () => {
    setRescoreBusy(true);
    setBannerMessage(null);
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resumeText: editedPreviewLines.join('\n'),
          fileName: `${report.fileName.replace(/\.(pdf|docx|txt)$/i, '')}_edited.txt`,
          jdText: report.parsedJobDescription?.rawText ?? '',
          customRequirements: report.parsedJobDescription?.requirements,
        }),
      });
      const data = (await res.json()) as { report?: AtsAuditReport; error?: string };
      if (!res.ok || !data.report) throw new Error(data.error ?? 'Re-score failed');
      applyNewReport(
        data.report,
        `Re-scored updated draft: ${data.report.overallScore}/100 (${data.report.rawScoreExact.toFixed(2)} exact).`
      );
      setActiveTab('overview');
      setTimeout(() => scrollToScene('scene-score'), 120);
    } catch (e) {
      setBannerMessage(e instanceof Error ? e.message : 'Unable to re-score edited draft.');
    } finally {
      setRescoreBusy(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'docx' | 'markdown') => {
    setExportBusy(format);
    try {
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          parsedResume: report.parsedResume,
          editableBlocks,
          report,
          exportOptions: {
            removeSuspiciousMetaSections: removeBenchmarkNote,
            removeDuplicateLinks: removeDupGithub,
            removePortfolioPlaceholder,
          },
        }),
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        format === 'markdown'
          ? 'clearmatch-ats-report.md'
          : `yukty-clearmatch-resume.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setBannerMessage(`Failed to export ${format.toUpperCase()} file.`);
    } finally {
      setExportBusy(null);
    }
  };

  const filteredKeywords = useMemo(() => {
    if (keywordFilter === 'All') return report.keywordMatches;
    return report.keywordMatches.filter((k) => k.status === keywordFilter);
  }, [report.keywordMatches, keywordFilter]);

  const filteredFormatWarnings = useMemo(() => {
    if (formatSeverityFilter === 'All') return report.parsedResume.warnings;
    return report.parsedResume.warnings.filter((w) => w.severity === formatSeverityFilter);
  }, [report.parsedResume.warnings, formatSeverityFilter]);

  const filteredGrammarIssues = useMemo(() => {
    if (grammarSeverityFilter === 'All') return report.grammarIssues;
    return report.grammarIssues.filter((g) => g.severity === grammarSeverityFilter);
  }, [report.grammarIssues, grammarSeverityFilter]);

  const totalDeductionsCount = report.categories.reduce((acc, c) => acc + c.deductions.length, 0);

  const visibleStrengths = showAllStrengths
    ? report.strongestPoints
    : report.strongestPoints.slice(0, 4);
  const visibleChanges = showAllChanges
    ? report.changingPoints
    : report.changingPoints.slice(0, 4);

  const tabs: { id: TabId; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'job_match', label: 'Job Match', count: report.keywordMatches.length },
    { id: 'ats_format', label: 'ATS Format', count: report.parsedResume.warnings.length },
    { id: 'grammar', label: 'Grammar & Writing', count: report.grammarIssues.length },
    { id: 'sections', label: 'Sections', count: report.parsedResume.sections.length },
    { id: 'recommendations', label: 'Recommendations', count: totalDeductionsCount },
    { id: 'editor_export', label: 'Editor & Export', count: editableBlocks.length },
  ];

  const layout = report.parsedResume.layoutMetrics;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen text-zinc-100">
        <ScrollProgressCinemaBar />
        <RightTickRuler />

        {/* Sleek Gen-Z Frosted Glass Header with Particle-Y Logo */}
        <header className="fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#05050a]/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="group flex shrink-0 items-center gap-2.5 sm:gap-3"
            >
              <img
                src="/yukty-particle-y.png"
                alt="Yukty Particle Y Emblem"
                className="h-8 w-8 object-contain drop-shadow-[0_0_12px_rgba(245,208,97,0.65)] transition-transform duration-300 group-hover:scale-110"
              />
              <span className="font-display text-sm font-bold uppercase tracking-[0.34em] text-white">
                YUKTY
              </span>
              <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#f5d061] md:inline">
                ATS · {report.rubricVersion}
              </span>
            </a>

            <nav aria-label="Primary actions" className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:gap-2.5">
              <MotionButton
                type="button"
                onClick={() => scrollToScene('scene-upload')}
                className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white sm:px-3.5 sm:text-[11px]"
              >
                Upload
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => handleLoadFixture('uploaded', 'scene-score')}
                className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white sm:px-3.5 sm:text-[11px]"
              >
                Uploaded Audit
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => handleLoadFixture('benchmark', 'scene-score')}
                className="shrink-0 whitespace-nowrap rounded-full border border-[#38bdf8]/35 bg-[#38bdf8]/10 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#bae6fd] hover:bg-[#38bdf8]/20 sm:px-3.5 sm:text-[11px]"
              >
                Demo Scan
              </MotionButton>
              <MotionButton
                type="button"
                onClick={() => handleExport('markdown')}
                disabled={exportBusy !== null}
                className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-300 transition-colors hover:bg-white/10 hover:text-white sm:px-3.5 sm:text-[11px]"
              >
                Report
              </MotionButton>
              <MotionButton
                type="button"
                shimmer
                onClick={() => setPrivacyOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#f5d061]/50 bg-[#f5d061]/15 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#f5d061] hover:bg-[#f5d061] hover:text-[#05050a] sm:px-3.5 sm:text-[11px]"
              >
                <Shield className="h-3 w-3" />
                Privacy
              </MotionButton>
            </nav>
          </div>
        </header>

        {/* WORLD 01: INTERACTIVE DRONE SWARM Y PORTAL */}
        <YuktyPortalHero
          onEnterPortal={() => scrollToScene('scene-upload')}
          onQuickDemo={() => handleLoadFixture('benchmark', 'scene-score')}
          fileName={report.fileName}
          score={report.overallScore}
        />

        {/* DIAGNOSTIC UNIVERSE — GEN-Z ROUNDED GLASS BENTO WORLDS */}
        <main className="relative z-10 mx-auto max-w-6xl space-y-20 px-5 pb-32 sm:px-8">
          <AnimatePresence>
            {bannerMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{ duration: 0.3, ease: PORTAL_EASE }}
                className="flex items-center justify-between gap-4 rounded-2xl border border-[#f5d061]/40 bg-[#0b0d15]/90 px-5 py-3.5 text-sm text-[#ffe89e] shadow-lg backdrop-blur-xl"
              >
                <span className="flex items-center gap-3">
                  <Info className="h-4 w-4 shrink-0 text-[#f5d061]" />
                  {bannerMessage}
                </span>
                <button
                  type="button"
                  onClick={() => setBannerMessage(null)}
                  className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                  aria-label="Dismiss notification"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* WORLD 02: UPLOAD & TARGET STUDIO */}
          <CinemaScene id="scene-upload" className="scroll-mt-24">
            <ScanStudioPanel
              onScanComplete={(next) =>
                applyNewReport(next, `Scan complete for "${next.fileName}" — ${next.overallScore}/100.`)
              }
            />
          </CinemaScene>

          {/* WORLD 03: BENTO SCORE THEATER */}
          <CinemaScene id="scene-score" className="scroll-mt-24">
            <section className="relative overflow-hidden rounded-3xl border border-white/15 bg-white/[0.035] p-7 shadow-[0_24px_80px_-24px_rgba(56,189,248,0.18)] backdrop-blur-2xl sm:p-10">
              <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-6">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/35 bg-[#38bdf8]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#bae6fd]">
                    World 03 · Score Theater
                  </span>
                  <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                    {report.targetRole}
                  </h2>
                  <p className="flex flex-wrap items-center gap-3 text-sm text-zinc-300">
                    <span className="inline-flex items-center gap-2 font-medium text-white">
                      <FileText className="h-4 w-4 text-[#f5d061]" />
                      {report.fileName}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span>Confidence: {report.parsingConfidence}%</span>
                    <span className="text-zinc-600">·</span>
                    <span>{report.parsedResume.lines.length} extracted lines</span>
                  </p>
                </div>

                <span className="rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
                  {new Date(report.scanDateIso).toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>

              <div className="mt-8 grid gap-10 lg:grid-cols-12">
                {/* Left: Glowing Score Ring */}
                <div className="space-y-6 lg:col-span-5">
                  <ScoreRing
                    score={report.overallScore}
                    exactScore={report.rawScoreExact}
                    label={report.scoreLabel}
                  />

                  <p className="text-sm leading-relaxed text-zinc-300">
                    {report.scoreExplanation}
                  </p>

                  <div className="rounded-2xl border border-[#f5d061]/30 bg-[#f5d061]/5 px-4 py-3 text-xs leading-relaxed text-[#ffe89e]/90">
                    {report.disclaimer}
                  </div>

                  {(() => {
                    const gramCat = report.categories.find((c) => c.id === 'grammar');
                    const kwFound = report.keywordMatches.filter((k) => k.status === 'Found').length;
                    const kwTotal = report.keywordMatches.length;
                    const gramPct =
                      gramCat && gramCat.possiblePoints > 0
                        ? Math.round((gramCat.earnedPoints / gramCat.possiblePoints) * 100)
                        : 0;
                    const kwPct =
                      kwTotal > 0 ? Math.round((kwFound / kwTotal) * 100) : null;

                    return (
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="rounded-2xl border border-white/10 bg-black/45 p-3.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                            Writing Quality
                          </div>
                          <div className="mt-1 flex items-baseline justify-between gap-1">
                            <span className="font-display text-lg font-bold tabular-nums text-white">
                              {gramPct}%
                            </span>
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              {report.grammarIssues.length} flag(s)
                            </span>
                          </div>
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-black/45 p-3.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                            Skill Match Proof
                          </div>
                          <div className="mt-1 flex items-baseline justify-between gap-1">
                            <span className="font-display text-lg font-bold tabular-nums text-[#38bdf8]">
                              {kwPct !== null ? `${kwPct}%` : 'N/E'}
                            </span>
                            <span className="text-[11px] text-zinc-400 tabular-nums">
                              {kwTotal > 0 ? `${kwFound}/${kwTotal} applied` : 'Resume-only'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Right: Kinetic Bento Category Cards */}
                <div className="lg:col-span-7">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
                    Category Telemetry (Weights Sum to 100)
                  </h3>
                  <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                    {report.categories.map((cat, idx) => {
                      const pct =
                        cat.evaluated && cat.possiblePoints > 0
                          ? Math.round((cat.earnedPoints / cat.possiblePoints) * 100)
                          : 0;
                      const barGrad =
                        pct >= 90
                          ? 'from-[#f5d061] to-[#38bdf8]'
                          : pct >= 75
                          ? 'from-emerald-400 to-cyan-400'
                          : pct >= 55
                          ? 'from-amber-400 to-orange-400'
                          : 'from-rose-400 to-pink-500';

                      return (
                        <motion.div
                          key={`${report.id}-${cat.id}`}
                          initial={{ opacity: 0, y: 12 }}
                          whileInView={{ opacity: 1, y: 0 }}
                          viewport={{ once: true, amount: 0.15 }}
                          transition={{ duration: 0.4, delay: idx * 0.04, ease: PORTAL_EASE }}
                          whileHover={{ y: -3, scale: 1.015 }}
                          className="rounded-2xl border border-white/10 bg-black/45 p-4 transition-colors hover:border-[#f5d061]/45"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-white">{cat.name}</span>
                            {cat.evaluated ? (
                              <span className="shrink-0 tabular-nums text-sm font-bold text-[#f5d061]">
                                {cat.earnedPoints.toFixed(2)}{' '}
                                <span className="font-normal text-zinc-500">
                                  / {cat.possiblePoints}
                                </span>
                              </span>
                            ) : (
                              <span className="text-xs text-zinc-500">Not evaluated</span>
                            )}
                          </div>

                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                            {cat.evaluated && (
                              <motion.div
                                initial={{ width: 0 }}
                                whileInView={{ width: `${Math.min(100, pct)}%` }}
                                viewport={{ once: true, amount: 0.2 }}
                                transition={{
                                  duration: 0.85,
                                  delay: 0.1 + idx * 0.05,
                                  ease: PORTAL_EASE,
                                }}
                                className={`h-full rounded-full bg-gradient-to-r ${barGrad}`}
                              />
                            )}
                          </div>

                          {cat.evaluated && (
                            <div className="mt-2 flex items-center justify-between text-xs">
                              <span className="text-zinc-500">
                                {cat.deductionPoints > 0
                                  ? `${cat.deductions.length} deduction(s)`
                                  : 'Full credit'}
                              </span>
                              {cat.deductionPoints > 0 && (
                                <span className="tabular-nums font-medium text-rose-300">
                                  −{cat.deductionPoints.toFixed(2)} pts
                                </span>
                              )}
                            </div>
                          )}
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Priority Moves Bento Row */}
              {report.topPriorityFixes.length > 0 && (
                <div className="mt-10 border-t border-white/10 pt-8">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-400">
                    Top Priority Power-Ups
                  </h3>
                  <div className="mt-4 grid gap-4 md:grid-cols-3">
                    {report.topPriorityFixes.map((fix, idx) => (
                      <motion.div
                        key={idx}
                        whileHover={{ y: -5, scale: 1.02 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                        onClick={() => {
                          setActiveTab('recommendations');
                          scrollToScene('scene-audit');
                        }}
                        className="group cursor-pointer rounded-2xl border border-white/10 bg-black/45 p-5 transition-colors hover:border-[#f5d061]/55 hover:bg-white/[0.04]"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="rounded-full bg-[#f5d061]/15 px-2.5 py-0.5 font-bold uppercase tracking-wider text-[#f5d061]">
                            0{idx + 1} · {fix.section}
                          </span>
                          <ArrowUpRight className="h-4 w-4 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#f5d061]" />
                        </div>
                        <div className="mt-3 text-base font-bold text-white">{fix.title}</div>
                        <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{fix.action}</p>
                        <div className="mt-3 text-xs font-semibold tabular-nums text-emerald-400">
                          {fix.impactPoints}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </CinemaScene>

          {/* WORLD 04: STRONGEST POINTS VS CHANGING POINTS */}
          <CinemaScene id="scene-insights" className="scroll-mt-24">
            <section
              aria-label="Strongest Points and Changing Points"
              className="grid gap-6 lg:grid-cols-2"
            >
              {/* Left: Strongest Points Glass Card */}
              <SlideReveal direction="left">
                <div className="h-full rounded-3xl border border-emerald-400/25 bg-gradient-to-b from-emerald-950/20 to-white/[0.03] p-7 backdrop-blur-2xl sm:p-9">
                  <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-5">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300">
                        World 04 · Strengths
                      </span>
                      <h2 className="mt-3 flex items-center gap-2.5 font-display text-2xl font-bold text-white">
                        <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                        Strongest Points
                      </h2>
                    </div>
                    <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold tabular-nums text-emerald-300">
                      {report.strongestPoints.length} verified
                    </span>
                  </div>

                  <ul className="mt-5 space-y-3.5">
                    {visibleStrengths.length > 0 ? (
                      visibleStrengths.map((sp, i) => (
                        <motion.li
                          key={sp.id}
                          initial={{ opacity: 0, x: -10 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true, amount: 0.15 }}
                          transition={{ duration: 0.35, delay: i * 0.04, ease: PORTAL_EASE }}
                          whileHover={{ x: 4 }}
                          className="rounded-2xl border border-white/10 bg-black/45 p-4 transition-colors hover:border-emerald-400/40"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base font-semibold text-white">{sp.title}</span>
                            <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                              {sp.category}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-zinc-300">{sp.evidence}</p>
                        </motion.li>
                      ))
                    ) : (
                      <li className="rounded-2xl border border-white/10 bg-black/45 p-4 text-sm text-zinc-400">
                        Upload a text-based PDF or DOCX resume to surface verified strengths.
                      </li>
                    )}
                  </ul>

                  {report.strongestPoints.length > 4 && (
                    <MotionButton
                      type="button"
                      onClick={() => setShowAllStrengths((v) => !v)}
                      className="mt-5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-300 hover:bg-emerald-500/20"
                    >
                      {showAllStrengths
                        ? 'Show fewer strengths'
                        : `View all ${report.strongestPoints.length} strengths →`}
                    </MotionButton>
                  )}
                </div>
              </SlideReveal>

              {/* Right: Changing Points Glass Card */}
              <SlideReveal direction="right" delay={0.06}>
                <div className="h-full rounded-3xl border border-[#f5d061]/30 bg-gradient-to-b from-[#f5d061]/[0.08] to-white/[0.03] p-7 backdrop-blur-2xl sm:p-9">
                  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f5d061]/40 bg-[#f5d061]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#f5d061]">
                        Level-Up Moves
                      </span>
                      <h2 className="mt-3 flex items-center gap-2.5 font-display text-2xl font-bold text-white">
                        <PenLine className="h-6 w-6 text-[#f5d061]" />
                        Changing Points
                      </h2>
                    </div>
                    <MotionButton
                      type="button"
                      shimmer
                      onClick={() => {
                        setActiveTab('editor_export');
                        setTimeout(() => scrollToScene('scene-audit'), 100);
                      }}
                      className="rounded-full bg-[#f5d061] px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#05050a] shadow-[0_0_24px_rgba(245,208,97,0.35)] hover:bg-[#ffe89e]"
                    >
                      Open Editor ({editableBlocks.length}) →
                    </MotionButton>
                  </div>

                  <ul className="mt-5 space-y-3.5">
                    {visibleChanges.length > 0 ? (
                      visibleChanges.map((cp, i) => (
                        <motion.li
                          key={cp.id}
                          initial={{ opacity: 0, x: 10 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true, amount: 0.15 }}
                          transition={{ duration: 0.35, delay: i * 0.04, ease: PORTAL_EASE }}
                          whileHover={{ x: -4 }}
                          className="rounded-2xl border border-white/10 bg-black/45 p-4 transition-colors hover:border-[#f5d061]/45"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base font-semibold text-white">{cp.area}</span>
                            <span className="rounded-full bg-[#f5d061]/15 px-2.5 py-0.5 text-xs font-semibold text-[#f5d061]">
                              {cp.impactLabel}
                            </span>
                          </div>
                          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                            <span className="font-semibold text-rose-300">Current:</span>{' '}
                            {cp.currentIssue}
                          </p>
                          <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">
                            <span className="font-semibold text-emerald-300">Change to:</span>{' '}
                            {cp.recommendedChange}
                          </p>
                        </motion.li>
                      ))
                    ) : (
                      <li className="rounded-2xl border border-emerald-400/30 bg-emerald-950/25 p-5 text-sm text-emerald-300">
                        No changing points required — all rubric checks are satisfied.
                      </li>
                    )}
                  </ul>

                  {report.changingPoints.length > 4 && (
                    <MotionButton
                      type="button"
                      onClick={() => setShowAllChanges((v) => !v)}
                      className="mt-5 rounded-full border border-[#f5d061]/40 bg-[#f5d061]/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#f5d061] hover:bg-[#f5d061]/20"
                    >
                      {showAllChanges
                        ? 'Show fewer changes'
                        : `View all ${report.changingPoints.length} changing points →`}
                    </MotionButton>
                  )}
                </div>
              </SlideReveal>
            </section>
          </CinemaScene>

          {/* WORLD 05: EVIDENCE & EDITOR LAB */}
          <CinemaScene id="scene-audit" className="scroll-mt-24 space-y-6">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/35 bg-[#38bdf8]/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#bae6fd]">
                World 05 · Evidence &amp; Export Lab
              </span>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white">
                Detailed Audit &amp; Resume Editor
              </h2>
            </div>

            {/* Gen-Z Spring-Sliding Pill Tabs (Wrap-safe, zero horizontal overflow) */}
            <nav
              aria-label="Report sections"
              className="flex flex-wrap gap-1.5 rounded-2xl border border-white/15 bg-white/[0.03] p-1.5 backdrop-blur-xl"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors ${
                      active ? 'text-[#05050a]' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="yukty-active-tab"
                        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#f5d061] to-[#eab308] shadow-[0_0_20px_rgba(245,208,97,0.35)]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                          active ? 'bg-black/20 text-[#05050a]' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <AnimatePresence mode="wait">
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <motion.section
                  key="tab-overview"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6"
                >
                  {report.categories.map((cat) => (
                    <article
                      key={cat.id}
                      className="rounded-3xl border border-white/15 bg-white/[0.035] p-6 backdrop-blur-xl sm:p-8"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
                        <div>
                          <h3 className="font-display text-lg font-bold text-white">{cat.name}</h3>
                          <p className="mt-1 font-mono text-xs text-zinc-400">
                            Formula: {cat.calculationFormula}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          {cat.evaluated ? (
                            <>
                              <span className="rounded-full border border-white/15 bg-black/50 px-3.5 py-1.5 text-sm font-bold tabular-nums text-white">
                                {cat.earnedPoints.toFixed(2)} / {cat.possiblePoints} pts
                              </span>
                              {cat.deductionPoints > 0 ? (
                                <span className="rounded-full border border-rose-400/40 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold tabular-nums text-rose-300">
                                  −{cat.deductionPoints.toFixed(2)} deduction
                                </span>
                              ) : (
                                <span className="rounded-full border border-emerald-400/40 bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                                  Full credit
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-zinc-500">
                              Not evaluated (No JD)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        {cat.subscores.map((sub, i) => (
                          <div key={i} className="rounded-2xl border border-white/10 bg-black/40 p-4">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-zinc-200">{sub.label}</span>
                              <span className="tabular-nums font-bold text-[#f5d061]">
                                {sub.status === 'na_redistributed'
                                  ? 'N/A'
                                  : sub.status === 'not_evaluated'
                                  ? '—'
                                  : `${sub.earned} / ${sub.max}`}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs text-zinc-400">{sub.note}</p>
                          </div>
                        ))}
                      </div>

                      <div className="mt-5 grid gap-5 lg:grid-cols-2">
                        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/15 p-5">
                          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            Observed Evidence
                          </h4>
                          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-zinc-200">
                            {cat.evidence.length > 0 ? (
                              cat.evidence.map((ev, i) => <li key={i}>• {ev}</li>)
                            ) : (
                              <li className="text-zinc-500">No positive evidence recorded.</li>
                            )}
                          </ul>
                        </div>

                        <div className="rounded-2xl border border-rose-400/20 bg-rose-950/15 p-5">
                          <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-rose-300">
                            <AlertTriangle className="h-4 w-4" />
                            Deductions &amp; Exact Reasons
                          </h4>
                          {cat.deductions.length > 0 ? (
                            <ul className="mt-3 space-y-2.5 text-sm">
                              {cat.deductions.map((d, i) => (
                                <li key={i} className="rounded-xl border border-white/10 bg-black/45 p-3.5">
                                  <div className="flex items-center justify-between gap-2 font-semibold text-white">
                                    <span>{d.reason}</span>
                                    <span className="shrink-0 tabular-nums text-rose-300">
                                      −{d.amount.toFixed(2)}
                                    </span>
                                  </div>
                                  <div className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                                    <strong>Location:</strong> {d.location} · <strong>Evidence:</strong>{' '}
                                    {d.evidence}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-3 text-sm text-zinc-500">
                              No points deducted in this category.
                            </p>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </motion.section>
              )}

              {/* TAB 2: JOB MATCH */}
              {activeTab === 'job_match' && (
                <motion.section
                  key="tab-job-match"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6 rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl"
                >
                  {!report.hasJobDescription ? (
                    <div className="rounded-2xl border border-white/10 bg-black/40 p-8 text-center text-sm text-zinc-400">
                      No Job Description was supplied. Scroll to <strong>World 02</strong> to paste a JD and evaluate weighted keyword match.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <h3 className="font-display text-lg font-bold text-white">
                            Job Description Keyword &amp; Requirement Coverage
                          </h3>
                          <p className="mt-1 text-sm text-zinc-400">
                            Required = 3 · Preferred = 2 · Responsibility = 2 · Soft skill = 1. False positives guarded (Java ≠ JavaScript, SQL ≠ NoSQL, AWS ≠ Azure).
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/15 bg-black/50 p-1">
                          {(['All', 'Found', 'Partial evidence', 'Not found'] as const).map((status) => {
                            const active = keywordFilter === status;
                            return (
                              <button
                                key={status}
                                type="button"
                                onClick={() => setKeywordFilter(status)}
                                className={`relative rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors ${
                                  active ? 'text-[#05050a]' : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="yukty-kw-filter"
                                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                                    className="absolute inset-0 rounded-full bg-[#f5d061]"
                                  />
                                )}
                                <span className="relative z-10">{status}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-white/10">
                        <table className="min-w-full divide-y divide-white/10 text-left text-sm">
                          <thead className="bg-black/60 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                            <tr>
                              <th className="px-5 py-4">JD Term</th>
                              <th className="px-5 py-4">Weight</th>
                              <th className="px-5 py-4">Status</th>
                              <th className="px-5 py-4">Credit</th>
                              <th className="px-5 py-4">Resume Evidence &amp; Location</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10 bg-black/25">
                            {filteredKeywords.map((k) => (
                              <tr key={k.requirementId} className="align-top hover:bg-white/[0.02]">
                                <td className="px-5 py-4 font-semibold text-white">{k.term}</td>
                                <td className="px-5 py-4 text-zinc-400">
                                  <div>{k.category.replace('_', ' ')}</div>
                                  <div className="tabular-nums text-xs text-zinc-500">
                                    Weight: {k.weight}
                                  </div>
                                </td>
                                <td className="px-5 py-4">
                                  <span
                                    className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                      MATCH_BADGE[k.status]
                                    }`}
                                  >
                                    {k.status}
                                  </span>
                                </td>
                                <td className="px-5 py-4 tabular-nums font-semibold text-zinc-200">
                                  {k.earnedWeight} / {k.weight}
                                </td>
                                <td className="px-5 py-4 text-zinc-300">
                                  <p className="leading-relaxed">{k.explanation}</p>
                                  {k.evidenceSnippets.length > 0 && (
                                    <div className="mt-2 space-y-1.5">
                                      {k.evidenceSnippets.map((snip, idx) => (
                                        <div
                                          key={idx}
                                          className="rounded-xl border border-white/10 bg-black/50 px-3 py-1.5 font-mono text-xs text-zinc-400"
                                        >
                                          &ldquo;{snip}&rdquo;
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </motion.section>
              )}

              {/* TAB 3: ATS FORMAT & LAYOUT */}
              {activeTab === 'ats_format' && (
                <motion.section
                  key="tab-ats-format"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6"
                >
                  <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
                          Spacing, Formatting &amp; Typography Measurements
                        </h3>
                        <p className="mt-1 text-sm text-zinc-400">
                          Measured from file streams where available; unmeasured values report &ldquo;not measurable from this file&rdquo;.
                        </p>
                      </div>
                      <span className="rounded-full border border-white/10 bg-black/40 px-3.5 py-1.5 text-xs text-zinc-300">
                        Baseline: margins 0.5–1.0 in · body 10–12 pt · line spacing 1.0–1.2
                      </span>
                    </div>

                    <div className="mt-5 overflow-x-auto rounded-2xl border border-white/10">
                      <table className="min-w-full divide-y divide-white/10 text-left text-sm">
                        <thead className="bg-black/60 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-400">
                          <tr>
                            <th className="px-5 py-3.5">Property</th>
                            <th className="px-5 py-3.5">Measured Value</th>
                            <th className="px-5 py-3.5">Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/10 bg-black/25">
                          {[
                            { label: 'Page count', field: layout.pageCount },
                            { label: 'Page dimensions', field: layout.pageDimensions },
                            { label: 'Margins (all sides)', field: layout.margins },
                            { label: 'Body font size', field: layout.bodyFontSizePt },
                            { label: 'Heading font sizes', field: layout.headingFontSizesPt },
                            { label: 'Font families', field: layout.fontFamilies },
                            { label: 'Line spacing', field: layout.lineSpacingRatio },
                            { label: 'Paragraph / bullet spacing', field: layout.paragraphGapConsistency },
                            { label: 'Indentation & bullets', field: layout.indentationAndBullets },
                            { label: 'Date alignment', field: layout.dateAlignment },
                          ].map((row) => (
                            <tr key={row.label} className="hover:bg-white/[0.02]">
                              <td className="px-5 py-3.5 font-medium text-zinc-200">{row.label}</td>
                              <td
                                className={`px-5 py-3.5 ${
                                  row.field.measurable ? 'text-white' : 'italic text-zinc-500'
                                }`}
                              >
                                {row.field.displayValue}
                              </td>
                              <td className="px-5 py-3.5 text-zinc-500">{row.field.source}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        { label: 'Single-column linear flow', ok: !layout.hasColumnsOrSidebars },
                        { label: 'No layout tables', ok: !layout.hasTables },
                        { label: 'No text boxes / floating frames', ok: !layout.hasTextBoxes && !layout.hasFloatingObjects },
                        { label: 'Contact outside headers/footers', ok: !layout.hasHeaderFooterContact },
                        { label: 'No images / skill bars / logos', ok: !layout.hasImagesOrIcons },
                        { label: 'Selectable text layer', ok: layout.hasPdfTextLayer },
                        { label: 'Logical reading order', ok: layout.logicalReadingOrder },
                        { label: 'No color-only meaning reliance', ok: !layout.hasLowContrastOrColorReliance },
                      ].map((sig) => (
                        <div
                          key={sig.label}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs ${
                            sig.ok
                              ? 'border-emerald-400/25 bg-emerald-950/15 text-emerald-200'
                              : 'border-amber-400/30 bg-amber-950/15 text-amber-200'
                          }`}
                        >
                          {sig.ok ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                          )}
                          <span>{sig.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
                          ATS Readability &amp; Compatibility Risks
                        </h3>
                        <p className="mt-1 text-sm text-zinc-400">
                          Parser compatibility varies across ATS engines; every warning includes why it matters and a practical fix.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/15 bg-black/50 p-1">
                        <Filter className="mx-1.5 h-3.5 w-3.5 text-zinc-500" />
                        {(['All', 'critical', 'high', 'medium', 'low'] as const).map((sev) => {
                          const active = formatSeverityFilter === sev;
                          return (
                            <button
                              key={sev}
                              type="button"
                              onClick={() => setFormatSeverityFilter(sev)}
                              className={`relative rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider transition-colors ${
                                active ? 'text-[#05050a]' : 'text-zinc-400'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="yukty-format-sev"
                                  transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                                  className="absolute inset-0 rounded-full bg-[#f5d061]"
                                />
                              )}
                              <span className="relative z-10">{sev}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-5 space-y-3.5">
                      {filteredFormatWarnings.length > 0 ? (
                        filteredFormatWarnings.map((w) => (
                          <div key={w.id} className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                                    SEVERITY_BADGE[w.severity]
                                  }`}
                                >
                                  {w.severity}
                                </span>
                                <span className="font-semibold text-white">{w.title}</span>
                              </div>
                              <span className="text-xs text-zinc-500">
                                {w.affectedPage} · {w.affectedSection}
                              </span>
                            </div>
                            <p className="mt-2.5 leading-relaxed text-zinc-300">
                              <strong className="text-white">Why it matters:</strong> {w.whyItMatters}
                            </p>
                            <p className="mt-1.5 leading-relaxed text-emerald-300">
                              <strong className="text-emerald-200">Practical fix:</strong> {w.practicalFix}
                            </p>
                            <p className="mt-2 font-mono text-xs text-zinc-500">
                              Evidence: {w.evidence}
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm text-zinc-400">
                          No ATS format warnings match the selected severity filter.
                        </p>
                      )}
                    </div>
                  </div>
                </motion.section>
              )}

              {/* TAB 4: GRAMMAR & WRITING */}
              {activeTab === 'grammar' && (
                <motion.section
                  key="tab-grammar"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-white">
                        Grammarly-Style Writing &amp; Clarity Review
                      </h3>
                      <p className="mt-1 text-sm text-zinc-400">
                        Every finding cites its exact location and preserves candidate truthfulness without inventing metrics.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/15 bg-black/50 p-1">
                      <Filter className="mx-1.5 h-3.5 w-3.5 text-zinc-500" />
                      {(['All', 'critical', 'high', 'medium', 'low'] as const).map((sev) => {
                        const active = grammarSeverityFilter === sev;
                        return (
                          <button
                            key={sev}
                            type="button"
                            onClick={() => setGrammarSeverityFilter(sev)}
                            className={`relative rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider transition-colors ${
                              active ? 'text-[#05050a]' : 'text-zinc-400'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="yukty-gram-sev"
                                transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                                className="absolute inset-0 rounded-full bg-[#f5d061]"
                              />
                            )}
                            <span className="relative z-10">{sev}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-5 space-y-4">
                    {filteredGrammarIssues.length > 0 ? (
                      filteredGrammarIssues.map((g) => (
                        <div key={g.id} className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                                  SEVERITY_BADGE[g.severity]
                                }`}
                              >
                                {g.severity}
                              </span>
                              <span className="font-semibold text-white">{g.issueType}</span>
                            </div>
                            <span className="text-xs text-zinc-500">{g.exactLocation}</span>
                          </div>

                          <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <div className="rounded-xl border border-rose-400/25 bg-rose-950/20 p-4">
                              <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
                                Original Phrase
                              </div>
                              <p className="mt-1.5 font-mono text-xs leading-relaxed text-rose-200">
                                {g.originalPhrase}
                              </p>
                            </div>
                            <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/20 p-4">
                              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                                Suggested Revision
                              </div>
                              <p className="mt-1.5 font-mono text-xs leading-relaxed text-emerald-200">
                                {g.suggestedRevision}
                              </p>
                            </div>
                          </div>

                          <p className="mt-3 leading-relaxed text-zinc-300">{g.explanation}</p>
                          {g.atmrCoachingQuestion && (
                            <p className="mt-3 flex items-start gap-2 rounded-xl border border-[#f5d061]/30 bg-[#f5d061]/10 px-4 py-3 text-xs leading-relaxed text-[#ffe89e]">
                              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" />
                              <span>
                                <strong>Fact-first ATMR prompt:</strong> {g.atmrCoachingQuestion}
                              </span>
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm text-zinc-400">
                        No writing issues match the selected filter.
                      </p>
                    )}
                  </div>
                </motion.section>
              )}

              {/* TAB 5: SECTIONS & PARSED TEXT */}
              {activeTab === 'sections' && (
                <motion.section
                  key="tab-sections"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6"
                >
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                        <Layers className="h-4 w-4 text-[#f5d061]" />
                        Recognized Sections &amp; Structure
                      </h3>
                      <div className="mt-5 space-y-2.5">
                        {report.parsedResume.sections.map((sec) => (
                          <div
                            key={sec.id}
                            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
                              sec.isSuspicious
                                ? 'border-rose-400/40 bg-rose-950/20'
                                : sec.pageStart !== sec.pageEnd
                                ? 'border-amber-400/40 bg-amber-950/20'
                                : 'border-white/10 bg-black/40'
                            }`}
                          >
                            <div>
                              <span className="font-semibold text-white">{sec.heading}</span>
                              <span className="ml-2 text-xs text-zinc-500">
                                ({sec.type}) · {sec.lines.length} lines
                              </span>
                              {sec.suspiciousReason && (
                                <div className="mt-1 text-xs text-rose-300">
                                  {sec.suspiciousReason}
                                </div>
                              )}
                            </div>
                            <span className="rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-zinc-300">
                              {sec.pageStart === sec.pageEnd
                                ? `Page ${sec.pageStart}`
                                : `Pages ${sec.pageStart}–${sec.pageEnd}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-6 rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                        <SearchCheck className="h-4 w-4 text-[#f5d061]" />
                        Contact &amp; Date Audit
                      </h3>
                      <dl className="grid grid-cols-2 gap-3 text-sm">
                        {[
                          { k: 'Name', v: report.parsedResume.contact.name },
                          { k: 'Email', v: report.parsedResume.contact.email },
                          { k: 'Phone', v: report.parsedResume.contact.phone },
                          { k: 'Location', v: report.parsedResume.contact.location },
                          { k: 'LinkedIn', v: report.parsedResume.contact.linkedin },
                          { k: 'GitHub', v: report.parsedResume.contact.github },
                        ].map((item) => (
                          <div key={item.k} className="rounded-2xl border border-white/10 bg-black/40 p-3">
                            <dt className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              {item.k}
                            </dt>
                            <dd className="mt-1 truncate text-zinc-200">
                              {item.v ?? <span className="italic text-zinc-600">Not found</span>}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      <div>
                        <h4 className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-400">
                          Extracted Dates ({report.parsedResume.datesFound.length})
                        </h4>
                        <div className="mt-3 space-y-2 text-xs">
                          {report.parsedResume.datesFound.map((d, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-black/40 px-4 py-2.5"
                            >
                              <span className="font-mono text-zinc-200">{d.raw}</span>
                              <span className="text-zinc-500">
                                {d.section} · {d.formatStyle} ({d.dashStyle})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
                          Exact Extracted Text Preview
                        </h3>
                        <p className="mt-1 text-sm text-zinc-400">
                          Verifiable reading-order text extracted prior to scoring.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <MotionButton
                          type="button"
                          onClick={() => setActivePagePreview(0)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                            activePagePreview === 0
                              ? 'border-[#f5d061] bg-[#f5d061] text-[#05050a]'
                              : 'border-white/15 bg-black/50 text-zinc-300'
                          }`}
                        >
                          All Pages
                        </MotionButton>
                        {report.parsedResume.pageTexts.map((_, idx) => (
                          <MotionButton
                            key={idx}
                            type="button"
                            onClick={() => setActivePagePreview(idx + 1)}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                              activePagePreview === idx + 1
                                ? 'border-[#f5d061] bg-[#f5d061] text-[#05050a]'
                                : 'border-white/15 bg-black/50 text-zinc-300'
                            }`}
                          >
                            Page {idx + 1}
                          </MotionButton>
                        ))}
                      </div>
                    </div>

                    <pre className="mt-5 max-h-[500px] overflow-auto rounded-2xl border border-white/10 bg-black p-6 font-mono text-xs leading-relaxed text-zinc-300 whitespace-pre-wrap">
                      {activePagePreview === 0
                        ? report.parsedResume.pageTexts
                            .map((p, i) => `--- PAGE ${i + 1} ---\n${p}`)
                            .join('\n\n')
                        : report.parsedResume.pageTexts[activePagePreview - 1] ?? ''}
                    </pre>
                  </div>
                </motion.section>
              )}

              {/* TAB 6: RECOMMENDATIONS */}
              {activeTab === 'recommendations' && (
                <motion.section
                  key="tab-recommendations"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6 rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl"
                >
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Complete Deduction Audit &amp; Action Plan
                    </h3>
                    <p className="mt-1 text-sm text-zinc-400">
                      Every deduction across all 8 rubric categories paired with exact evidence and next steps.
                    </p>
                  </div>
                  <div className="space-y-5">
                    {report.categories
                      .filter((c) => c.evaluated && (c.deductions.length > 0 || c.improvementActions.length > 0))
                      .map((cat) => (
                        <div key={cat.id} className="rounded-2xl border border-white/10 bg-black/45 p-6 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-display text-base font-bold text-white">{cat.name}</h4>
                            <span className="tabular-nums font-semibold text-rose-300">
                              −{cat.deductionPoints.toFixed(2)} pts ({cat.earnedPoints.toFixed(2)}/{cat.possiblePoints})
                            </span>
                          </div>
                          <ul className="mt-4 space-y-2.5">
                            {cat.deductions.map((d, i) => (
                              <li key={i} className="rounded-xl border border-white/10 bg-black/60 p-3.5">
                                <span className="font-semibold text-white">
                                  [−{d.amount.toFixed(2)}] {d.reason}
                                </span>
                                <div className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                                  <strong>Location:</strong> {d.location} · <strong>Evidence:</strong>{' '}
                                  {d.evidence}
                                </div>
                              </li>
                            ))}
                          </ul>
                          {cat.improvementActions.length > 0 && (
                            <div className="mt-4 rounded-xl border border-[#f5d061]/30 bg-[#f5d061]/10 p-4 text-xs leading-relaxed text-[#ffe89e]">
                              <strong>Recommended Actions:</strong>
                              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                                {cat.improvementActions.map((act, idx) => (
                                  <li key={idx}>{act}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                </motion.section>
              )}

              {/* TAB 7: EDITOR & EXPORT */}
              {activeTab === 'editor_export' && (
                <motion.section
                  key="tab-editor-export"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.28, ease: PORTAL_EASE }}
                  className="space-y-6"
                >
                  <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
                      <div>
                        <h3 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                          <PenLine className="h-4 w-4 text-[#f5d061]" />
                          Resume Editor (Accept / Reject Suggestions)
                        </h3>
                        <p className="mt-1 text-sm text-zinc-400">
                          Original wording is preserved unless you explicitly accept or customize an edit.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <MotionButton
                          type="button"
                          onClick={() =>
                            setEditableBlocks((prev) =>
                              prev.map((b) => ({ ...b, status: 'accepted', currentText: b.suggestedText }))
                            )
                          }
                          className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          Accept All Suggestions
                        </MotionButton>
                        <MotionButton
                          type="button"
                          onClick={() =>
                            setEditableBlocks((prev) =>
                              prev.map((b) => ({ ...b, status: 'pending', currentText: b.originalText }))
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/50 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reset All
                        </MotionButton>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-6 rounded-2xl border border-white/10 bg-black/40 p-4 text-sm text-zinc-300">
                      <label className="inline-flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={removeBenchmarkNote}
                          onChange={(e) => setRemoveBenchmarkNote(e.target.checked)}
                          className="h-4 w-4 accent-[#f5d061]"
                        />
                        Remove &ldquo;BENCHMARK TEST NOTE&rdquo;
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={removeDupGithub}
                          onChange={(e) => setRemoveDupGithub(e.target.checked)}
                          className="h-4 w-4 accent-[#f5d061]"
                        />
                        Remove duplicate GitHub line
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={removePortfolioPlaceholder}
                          onChange={(e) => setRemovePortfolioPlaceholder(e.target.checked)}
                          className="h-4 w-4 accent-[#f5d061]"
                        />
                        Remove &ldquo;Portfolio: Available upon request&rdquo;
                      </label>
                    </div>

                    <div className="mt-6 space-y-4">
                      {editableBlocks.length > 0 ? (
                        editableBlocks.map((block) => (
                          <div key={block.id} className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="font-semibold text-white">
                                  {block.sectionHeading}
                                  {block.entryTitle ? ` · ${block.entryTitle}` : ''}
                                </span>
                                <span className="ml-2.5 rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] uppercase text-[#f5d061]">
                                  {block.status}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <MotionButton
                                  type="button"
                                  onClick={() => updateBlockStatus(block.id, 'accepted')}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
                                >
                                  <Check className="h-3.5 w-3.5" /> Accept
                                </MotionButton>
                                <MotionButton
                                  type="button"
                                  onClick={() => updateBlockStatus(block.id, 'rejected')}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white"
                                >
                                  <XCircle className="h-3.5 w-3.5" /> Reject
                                </MotionButton>
                              </div>
                            </div>

                            <div className="mt-4 grid gap-4 lg:grid-cols-2">
                              <div className="rounded-xl border border-white/10 bg-black/60 p-4">
                                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                                  Original (Preserved)
                                </div>
                                <p className="mt-1.5 font-mono text-xs leading-relaxed text-zinc-300">
                                  {block.originalText}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#f5d061]/30 bg-[#f5d061]/5 p-4">
                                <div className="text-xs font-semibold uppercase tracking-wider text-[#f5d061]">
                                  Editable Draft / Suggested Text
                                </div>
                                <textarea
                                  rows={2}
                                  value={
                                    block.status === 'pending' ? block.suggestedText : block.currentText
                                  }
                                  onChange={(e) => updateBlockStatus(block.id, 'custom', e.target.value)}
                                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-black p-2.5 font-mono text-xs leading-relaxed text-white focus:border-[#f5d061] focus:outline-none"
                                />
                              </div>
                            </div>
                            <p className="mt-3 text-xs leading-relaxed text-zinc-400">
                              <strong className="text-zinc-200">Reason:</strong> {block.reason}
                              {block.missingFactPrompt ? ` — ${block.missingFactPrompt}` : ''}
                            </p>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-2xl border border-white/10 bg-black/45 p-5 text-sm text-zinc-400">
                          No inline phrase rewrites were triggered; export clean single-column PDF or DOCX below.
                        </p>
                      )}
                    </div>

                    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
                      <MotionButton
                        type="button"
                        disabled={rescoreBusy}
                        onClick={handleRescoreEditedDraft}
                        className="inline-flex items-center gap-2 rounded-full border border-[#38bdf8]/45 bg-[#38bdf8]/15 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#bae6fd] hover:bg-[#38bdf8]/25 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${rescoreBusy ? 'animate-spin' : ''}`} />
                        {rescoreBusy ? 'Re-Scoring Draft...' : 'Re-Score Updated Draft'}
                      </MotionButton>

                      <div className="flex flex-wrap items-center gap-3">
                        <MotionButton
                          type="button"
                          disabled={exportBusy !== null}
                          onClick={() => handleExport('docx')}
                          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white hover:border-white/40 disabled:opacity-60"
                        >
                          <FileSpreadsheet className="h-4 w-4 text-[#f5d061]" />
                          {exportBusy === 'docx' ? 'Generating DOCX...' : 'Export Clean DOCX'}
                        </MotionButton>
                        <MotionButton
                          type="button"
                          shimmer
                          disabled={exportBusy !== null}
                          onClick={() => handleExport('pdf')}
                          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f5d061] to-[#eab308] px-6 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#05050a] shadow-[0_0_24px_rgba(245,208,97,0.4)] hover:shadow-[0_0_34px_rgba(245,208,97,0.65)] disabled:opacity-60"
                        >
                          <Download className="h-4 w-4" />
                          {exportBusy === 'pdf' ? 'Generating PDF...' : 'Export Clean PDF'}
                        </MotionButton>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-white/15 bg-white/[0.035] p-7 backdrop-blur-xl">
                    <h4 className="font-display text-base font-bold text-white">
                      Single-Column ATS Export Preview ({editedPreviewLines.length} lines)
                    </h4>
                    <p className="mt-1 text-sm text-zinc-400">
                      Conventional headings, selectable text, zero multi-column traps.
                    </p>
                    <div className="mt-5 max-h-[460px] overflow-auto rounded-2xl border border-white/10 bg-black p-8 font-sans text-sm leading-relaxed text-zinc-300">
                      {editedPreviewLines.map((line, i) => {
                        if (i === 0) {
                          return (
                            <div key={i} className="font-display text-xl font-bold tracking-tight text-white">
                              {line}
                            </div>
                          );
                        }
                        if (/^[A-Z][A-Z0-9 &/\-]{3,45}$/.test(line) && !line.includes('@')) {
                          return (
                            <div
                              key={i}
                              className="mt-4 border-b border-[#f5d061]/30 pb-1 text-xs font-bold tracking-[0.16em] text-[#f5d061]"
                            >
                              {line}
                            </div>
                          );
                        }
                        return (
                          <div key={i} className={line.startsWith('• ') ? 'pl-4' : 'mt-1'}>
                            {line}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </CinemaScene>
        </main>

        {/* Floating Quick-Warp Back to Drone World Pill */}
        <AnimatePresence>
          {showReturnWarp && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="fixed bottom-6 right-8 z-40 inline-flex items-center gap-2 rounded-full border border-[#f5d061]/45 bg-[#090b12]/90 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#f5d061] shadow-[0_0_30px_rgba(245,208,97,0.28)] backdrop-blur-xl hover:bg-[#f5d061] hover:text-[#05050a]"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>Portal Hub</span>
            </motion.button>
          )}
        </AnimatePresence>

        <PrivacyDrawer
          open={privacyOpen}
          onClose={() => setPrivacyOpen(false)}
          currentScanId={report.id}
          onScanDeleted={() =>
            setBannerMessage('Scan deletion executed in private session memory.')
          }
        />
      </div>
    </MotionConfig>
  );
}
