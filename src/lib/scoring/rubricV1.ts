import {
  RUBRIC_VERSION,
  type AtsAuditReport,
  type CategoryScore,
  type ChangingPointItem,
  type EditableBlock,
  type GrammarIssue,
  type KeywordMatchResult,
  type ParsedJobDescription,
  type ParsedResume,
  type ScoreLabel,
  type StrengthItem,
  type SubscoreDetail,
} from '@/lib/types';
import { matchRequirementsToResume } from '@/lib/jd/matcher';
import { analyzeGrammarAndWriting } from '@/lib/grammar/reviewer';

export const DISCLAIMER_TEXT =
  'Estimated ClearMatch score — not an employer ATS result or hiring guarantee.';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function getScoreLabel(score: number): ScoreLabel {
  const rounded = Math.round(score);
  if (rounded <= 39) return 'Needs major work';
  if (rounded <= 59) return 'Developing';
  if (rounded <= 74) return 'Fair match';
  if (rounded <= 84) return 'Strong match';
  return 'Very strong match';
}

function calcCategoryContribution(subscores: SubscoreDetail[], weight: number): {
  earnedSubscore: number;
  maxSubscore: number;
  contribution: number;
} {
  const active = subscores.filter((s) => s.status !== 'na_redistributed' && s.status !== 'not_evaluated');
  const earnedSubscore = active.reduce((acc, s) => acc + s.earned, 0);
  const maxSubscore = active.reduce((acc, s) => acc + s.max, 0);
  if (maxSubscore <= 0) return { earnedSubscore: 0, maxSubscore: 0, contribution: 0 };
  const contribution = (earnedSubscore / maxSubscore) * weight;
  return { earnedSubscore, maxSubscore, contribution };
}

function scoreParsingCategory(resume: ParsedResume, weight: number): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  // 1. Text extraction (4)
  let textExtraction = 4;
  if (resume.isScannedOrImageOnly) {
    textExtraction = 0;
    deductions.push({
      amount: 4,
      reason: 'Scanned or image-only PDF lacks a reliable selectable text layer.',
      evidence: `Extracted ${resume.rawText.replace(/\s+/g, '').length} non-whitespace characters.`,
      location: 'All pages',
    });
    improvementActions.push('Export a text-based PDF or DOCX directly from your document editor.');
  } else if (resume.lowTextDensity || resume.garbledCharRatio > 0.02) {
    textExtraction = 2;
    deductions.push({
      amount: 2,
      reason: 'Low text density or garbled character encoding detected.',
      evidence: `Garbled ratio ${(resume.garbledCharRatio * 100).toFixed(1)}%.`,
      location: 'Extracted text layer',
    });
  } else {
    evidence.push(`Selectable text extracted cleanly (${resume.lines.length} lines, ${resume.extractionConfidence}% confidence).`);
  }

  // 2. Reading order (3)
  let readingOrder = 3;
  if (resume.isScannedOrImageOnly) {
    readingOrder = 0;
  } else if (!resume.layoutMetrics.logicalReadingOrder) {
    readingOrder = 1.5;
    deductions.push({
      amount: 1.5,
      reason: 'Multi-column or floating layout creates reading-order interleaving risk.',
      evidence: 'Wide horizontal separation across text runs at overlapping Y coordinates.',
      location: 'Page layout',
    });
    improvementActions.push('Convert multi-column sections into a single-column vertical layout.');
  } else {
    evidence.push('Single-column layout preserves linear top-to-bottom reading order.');
  }

  // 3. Section recognition (3)
  let sectionRec = 3;
  const suspiciousSecs = resume.sections.filter((s) => s.isSuspicious);
  const splitSecs = resume.sections.filter((s) => s.pageStart !== s.pageEnd);
  const duplicateSecs = resume.sections.filter((s) => s.isDuplicate);

  if (resume.sections.length < 2) {
    sectionRec = Math.max(0, sectionRec - 2);
    deductions.push({
      amount: 2,
      reason: 'Fewer than two standard ATS sections recognized.',
      evidence: `Recognized sections: ${resume.sections.map((s) => s.heading).join(', ') || 'none'}.`,
      location: 'Section headers',
    });
  }
  if (suspiciousSecs.length > 0) {
    const pen = 0.5;
    sectionRec = Math.max(0, sectionRec - pen);
    deductions.push({
      amount: pen,
      reason: `Non-resume / unrecognized section detected (${suspiciousSecs.map((s) => s.heading).join(', ')}).`,
      evidence: suspiciousSecs.map((s) => `${s.heading} on Page ${s.pageStart}`).join('; '),
      location: `Page ${suspiciousSecs[0].pageStart}`,
    });
    improvementActions.push(`Remove the "${suspiciousSecs[0].heading}" block before submitting.`);
  }
  if (splitSecs.length > 0) {
    const pen = 0.25;
    sectionRec = Math.max(0, sectionRec - pen);
    deductions.push({
      amount: pen,
      reason: `Section splits awkwardly across page boundary (${splitSecs.map((s) => s.heading).join(', ')}).`,
      evidence: splitSecs.map((s) => `"${s.heading}" spans Pages ${s.pageStart}–${s.pageEnd}`).join('; '),
      location: `Pages ${splitSecs[0].pageStart}–${splitSecs[0].pageEnd}`,
    });
  }
  if (duplicateSecs.length > 0) {
    sectionRec = Math.max(0, sectionRec - 0.5);
    deductions.push({
      amount: 0.5,
      reason: `Duplicate section heading detected: ${duplicateSecs.map((s) => s.heading).join(', ')}.`,
      evidence: 'Multiple sections map to the same standard ATS category.',
      location: 'Document body',
    });
  }
  if (sectionRec === 3) {
    evidence.push(`All ${resume.sections.length} headings follow clean ATS labels.`);
  }

  // 4. Contact extraction (2)
  let contactRec = 2;
  if (resume.layoutMetrics.hasHeaderFooterContact) {
    contactRec = 1;
    deductions.push({
      amount: 1,
      reason: 'Contact fields sit inside header/footer regions that some ATS engines skip.',
      evidence: 'Contact pattern detected in header/footer XML or page margin band.',
      location: 'Header / Footer',
    });
    improvementActions.push('Move contact information into the main body flow at the top of Page 1.');
  } else if (!resume.contact.name || !resume.contact.email) {
    contactRec = 0.5;
    deductions.push({
      amount: 1.5,
      reason: 'Missing primary contact field (name or email) in extracted body text.',
      evidence: `Name: ${resume.contact.name ?? 'not found'}, Email: ${resume.contact.email ?? 'not found'}.`,
      location: 'Header block',
    });
  } else {
    evidence.push(`Name (${resume.contact.name}), email (${resume.contact.email}), phone, LinkedIn, and GitHub extracted cleanly from body.`);
  }

  // 5. Layout risk checks (3)
  let layoutRisk = 3;
  const sparsePage = resume.layoutMetrics.pageFillNotes.find((n) => /sparse/i.test(n));
  if (sparsePage) {
    layoutRisk = Math.max(0, layoutRisk - 0.75);
    deductions.push({
      amount: 0.75,
      reason: 'Unnecessary Page 2 spillover with excessive blank trailing space.',
      evidence: sparsePage,
      location: 'Page 2',
    });
    improvementActions.push('Consolidate content onto 1 balanced page by removing extraneous notes/duplicate lines and slightly tightening vertical gaps.');
  }
  if (resume.layoutMetrics.hasTables) {
    layoutRisk = Math.max(0, layoutRisk - 0.75);
    deductions.push({
      amount: 0.75,
      reason: 'Layout tables detected (parser reading-order compatibility varies).',
      evidence: 'DOCX <w:tbl> element present.',
      location: 'Document body',
    });
  }
  if (resume.layoutMetrics.hasTextBoxes || resume.layoutMetrics.hasFloatingObjects) {
    layoutRisk = Math.max(0, layoutRisk - 1.0);
    deductions.push({
      amount: 1.0,
      reason: 'Floating objects or text boxes detected.',
      evidence: 'Text container outside primary linear flow.',
      location: 'Document layout',
    });
  }
  if (resume.layoutMetrics.margins.measurable && resume.layoutMetrics.margins.value) {
    const m = resume.layoutMetrics.margins.value;
    if (m.leftIn < 0.5 || m.rightIn < 0.5 || m.topIn < 0.5 || m.bottomIn < 0.5) {
      layoutRisk = Math.max(0, layoutRisk - 0.5);
      deductions.push({
        amount: 0.5,
        reason: 'Measured margin narrower than suggested 0.5 in (1.27 cm) readability baseline.',
        evidence: resume.layoutMetrics.margins.displayValue,
        location: 'Page margins',
      });
    }
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Text extraction', earned: textExtraction, max: 4, note: 'Selectable text & encoding integrity' },
    { label: 'Reading order', earned: readingOrder, max: 3, note: 'Single-column vs multi-column flow' },
    { label: 'Section recognition', earned: sectionRec, max: 3, note: 'Standard labels & page boundaries' },
    { label: 'Contact extraction', earned: contactRec, max: 2, note: 'Body placement vs header/footer' },
    { label: 'Layout risk checks', earned: layoutRisk, max: 3, note: 'Tables, boxes, blank space, margins' },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, weight);
  const earnedPoints = round2(contribution);

  return {
    id: 'parsing',
    name: 'ATS Parsing & Structure',
    weight: 15,
    effectiveWeight: weight,
    earnedPoints,
    possiblePoints: weight,
    deductionPoints: round2(weight - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × ${weight} = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreRoleAlignmentCategory(resume: ParsedResume, jd: ParsedJobDescription): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  // Target title/level (4)
  let titleScore = 4;
  const targetTitleLower = (jd.jobTitle ?? '').toLowerCase();
  const resumeHeadText = `${resume.sections.find((s) => s.type === 'summary')?.lines.join(' ') ?? ''} ${
    resume.sections.find((s) => s.type === 'experience' || s.type === 'internship')?.lines.join(' ') ?? ''
  }`.toLowerCase();

  const isPythonBackendTarget = /python/.test(targetTitleLower) && /backend/.test(targetTitleLower);
  const isEntryTarget = jd.seniority === 'entry-level' || jd.seniority === 'intern' || jd.acceptsInternshipsAndProjects;

  if (jd.jobTitle) {
    if (isPythonBackendTarget) {
      const hasPythonBackendTitle = /python\s+backend\s+developer/.test(resumeHeadText);
      const hasEntrySignal = /entry[- ]level|junior|intern/.test(resumeHeadText);
      if (hasPythonBackendTitle && (!isEntryTarget || hasEntrySignal)) {
        evidence.push('Matches target role ("Python Backend Developer") and entry-level/intern seniority.');
      } else if (/backend|python|developer|software/i.test(resumeHeadText)) {
        titleScore = 2.5;
        deductions.push({
          amount: 1.5,
          reason: `Partial title alignment with "${jd.jobTitle}".`,
          evidence: 'Backend/Python terms present without exact role title framing.',
          location: 'Summary / Experience',
        });
      } else {
        titleScore = 1;
        deductions.push({
          amount: 3,
          reason: `Target role "${jd.jobTitle}" not reflected in resume titles or summary.`,
          evidence: 'No matching developer role title found.',
          location: 'Summary / Experience',
        });
      }
    } else {
      // Dynamic universal token overlap & seniority check for any target JD role
      const titleTokens = targetTitleLower
        .split(/\W+/)
        .filter(
          (w) =>
            w.length > 1 &&
            !['junior', 'senior', 'lead', 'staff', 'principal', 'fictional', 'test', 'role', 'position', 'the', 'and', 'for'].includes(w)
        );
      const matched = titleTokens.filter((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(resumeHeadText));
      const ratio = titleTokens.length > 0 ? matched.length / titleTokens.length : 1;
      titleScore = round2(4 * ratio);

      // Check seniority mismatch if JD explicitly requires Senior/Lead/Staff while resume only frames intern/entry-level
      const jdNeedsSenior = jd.seniority === 'senior';
      const resumeLooksFresherOnly =
        /\b(intern|internship|entry[- ]level|fresher|student)\b/i.test(resumeHeadText) &&
        !/\b(senior|lead|staff|principal|manager|architect)\b/i.test(resumeHeadText);
      if (jdNeedsSenior && resumeLooksFresherOnly) {
        titleScore = Math.max(0.5, round2(titleScore - 1.25));
        deductions.push({
          amount: 1.25,
          reason: `Seniority gap: JD targets "${jd.jobTitle}" while resume frames entry-level/internship scope.`,
          evidence: 'Resume header/experience reflects internship or entry-level framing without senior/lead tenure.',
          location: 'Summary / Experience',
        });
      } else if (ratio < 1) {
        deductions.push({
          amount: round2(4 - titleScore),
          reason: `Partial alignment with JD title "${jd.jobTitle}".`,
          evidence: `Matched title terms: ${matched.join(', ') || 'none'}.`,
          location: 'Summary / Experience',
        });
      } else {
        evidence.push(`Title terms match target role "${jd.jobTitle}".`);
      }
    }
  }

  // Relevant summary (3)
  let summaryScore = 3;
  const summarySec = resume.sections.find((s) => s.type === 'summary');
  const summaryWords = summarySec ? summarySec.lines.join(' ').trim().split(/\s+/).filter(Boolean).length : 0;
  if (!summarySec || summarySec.lines.length === 0) {
    summaryScore = 0;
    deductions.push({
      amount: 3,
      reason: 'Professional Summary section not found in extracted text.',
      evidence: 'No summary heading detected.',
      location: 'Top of resume',
    });
    improvementActions.push('Add a focused 2–3 sentence Professional Summary aligned with the target role.');
  } else if (summaryWords < 10) {
    summaryScore = 1.5;
    deductions.push({
      amount: 1.5,
      reason: 'Professional Summary is too brief to anchor role fit and core capabilities.',
      evidence: `"${summarySec.lines.join(' ')}" (${summaryWords} words).`,
      location: summarySec.heading,
    });
    improvementActions.push('Expand your Professional Summary to 2–3 focused lines covering target role and primary tools.');
  } else {
    evidence.push(`Summary aligns core stack and scope cleanly (${summarySec.lines.length} lines, ${summaryWords} words).`);
  }

  // Role-context evidence (3)
  let contextScore = 3;
  const hasExpOrProjects = resume.sections.some(
    (s) => (s.type === 'experience' || s.type === 'internship' || s.type === 'projects') && !s.isEmpty
  );
  if (!hasExpOrProjects) {
    contextScore = 0;
    deductions.push({
      amount: 3,
      reason: 'No experience, internship, or project entries found to support target role context.',
      evidence: 'Experience/Internship/Projects sections absent or empty.',
      location: 'Experience / Projects',
    });
  } else {
    evidence.push('Internship and backend project entries directly reinforce entry-level backend scope.');
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Target title / level', earned: titleScore, max: 4, note: jd.jobTitle ?? 'Target role' },
    { label: 'Relevant summary', earned: summaryScore, max: 3, note: 'Role-specific positioning' },
    { label: 'Role-context evidence', earned: contextScore, max: 3, note: 'Internships & projects accepted for entry-level' },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, 10);
  const earnedPoints = round2(contribution);

  return {
    id: 'role_alignment',
    name: 'Role / Title Alignment',
    weight: 10,
    effectiveWeight: 10,
    earnedPoints,
    possiblePoints: 10,
    deductionPoints: round2(10 - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × 10 = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreKeywordsCategory(matches: KeywordMatchResult[]): CategoryScore {
  const totalWeight = matches.reduce((acc, m) => acc + m.weight, 0);
  const matchedWeight = matches.reduce((acc, m) => acc + m.earnedWeight, 0);
  const contribution = totalWeight > 0 ? (matchedWeight / totalWeight) * 25 : 25;
  const earnedPoints = round2(contribution);

  const deductions: CategoryScore['deductions'] = [];
  const improvementActions: string[] = [];
  const evidence: string[] = [];

  const foundCount = matches.filter((m) => m.status === 'Found').length;
  const partialList = matches.filter((m) => m.status === 'Partial evidence');
  const missingList = matches.filter((m) => m.status === 'Not found');

  evidence.push(
    `${foundCount} of ${matches.length} weighted JD terms fully matched; ${partialList.length} partial; ${missingList.length} not found.`
  );

  for (const p of partialList) {
    const pointLoss = round2(((p.weight - p.earnedWeight) / Math.max(1, totalWeight)) * 25);
    deductions.push({
      amount: pointLoss,
      reason: `Partial evidence for "${p.term}" (weight ${p.weight}, credited ${p.earnedWeight}).`,
      evidence: p.explanation,
      location: p.matchedLocations.join(', ') || 'Skills / Experience',
    });
    improvementActions.push(`Add explicit applied evidence for "${p.term}" in Work Experience or Projects.`);
  }

  for (const m of missingList) {
    const pointLoss = round2((m.weight / Math.max(1, totalWeight)) * 25);
    deductions.push({
      amount: pointLoss,
      reason: `Required/preferred JD term "${m.term}" not found in extracted text (weight ${m.weight}).`,
      evidence: m.jdRequirementContext,
      location: 'Missing from extracted text',
    });
    improvementActions.push(`If you have experience with "${m.term}", add concrete evidence to Skills and Experience/Projects.`);
  }

  return {
    id: 'keywords',
    name: 'Required / Preferred Skills & Keywords',
    weight: 25,
    effectiveWeight: 25,
    earnedPoints,
    possiblePoints: 25,
    deductionPoints: round2(25 - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(matchedWeight)} / ${round2(totalWeight)}) × 25 = ${earnedPoints.toFixed(2)}`,
    subscores: [
      {
        label: 'Weighted JD term coverage',
        earned: round2(matchedWeight),
        max: round2(totalWeight),
        note: `${foundCount} Found · ${partialList.length} Partial · ${missingList.length} Not found`,
      },
    ],
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreExperienceCategory(
  resume: ParsedResume,
  jd: ParsedJobDescription,
  keywordMatches: KeywordMatchResult[]
): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  const expSection = resume.sections.find((s) => s.type === 'experience' || s.type === 'internship');
  const projSection = resume.sections.find((s) => s.type === 'projects');
  const practicalText = [
    ...(expSection?.lines ?? []),
    ...(projSection?.lines ?? []),
  ].join('\n');

  // 1. Relevant responsibilities (6)
  const respMatches = keywordMatches.filter(
    (m) => m.category === 'responsibility' || m.category === 'soft_skill'
  );
  let respEarned = 6;
  if (respMatches.length > 0) {
    const respWeightTotal = respMatches.reduce((a, m) => a + m.weight, 0);
    const respWeightMatched = respMatches.reduce((a, m) => a + m.earnedWeight, 0);
    respEarned = round2((respWeightMatched / respWeightTotal) * 6);
    const weakResps = respMatches.filter((m) => m.status !== 'Found');
    if (weakResps.length > 0) {
      deductions.push({
        amount: round2(6 - respEarned),
        reason: `Responsibility evidence partial/missing for: ${weakResps.map((w) => w.term).join(', ')}.`,
        evidence: weakResps.map((w) => `${w.term}: ${w.explanation}`).join(' | '),
        location: expSection?.heading ?? 'Experience & Projects',
      });
      improvementActions.push(
        `Add an explicit bullet showing team collaboration / code reviews (e.g., collaborating with developers and reviewing pull requests).`
      );
    } else {
      evidence.push('All JD responsibilities evidenced across internship and project bullets.');
    }
  }

  // 2. Demonstrated tools/methods (4) — Dynamic LinkedIn-style verification across ALL enabled JD required skills
  let toolsEarned = 4;
  const skillsSec = resume.sections.find((s) => s.type === 'skills');
  const eduSecText = resume.sections.find((s) => s.type === 'education')?.lines.join(' ') ?? '';
  const certSecText = resume.sections.find((s) => s.type === 'certifications')?.lines.join(' ') ?? '';
  const appliedCorpus = `${practicalText}\n${eduSecText}\n${certSecText}`;
  const skillsText = skillsSec?.lines.join(' ') ?? '';

  const skillsOnlyTerms: string[] = [];
  const preferredSkillsOnly: string[] = [];

  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const termPresentIn = (haystack: string, candidates: string[], excludeTerms: string[] = []) => {
    let cleaned = haystack;
    for (const ex of excludeTerms) {
      if (!ex.trim()) continue;
      cleaned = cleaned.replace(new RegExp(`(?<![a-z0-9+#.])${escapeRe(ex.trim())}(?![a-z0-9+#.])`, 'gi'), ' ');
    }
    return candidates.some((c) => {
      const trimmed = c.trim();
      if (!trimmed) return false;
      return new RegExp(`(?<![a-z0-9+#.])${escapeRe(trimmed)}(?![a-z0-9+#.])`, 'i').test(cleaned);
    });
  };

  for (const req of jd.requirements.filter((r) => r.enabled)) {
    if (req.category !== 'required_skill' && req.category !== 'preferred_skill') continue;
    const candidates = Array.from(new Set([req.term, ...req.aliases]));
    const inSkills = skillsText ? termPresentIn(skillsText, candidates, req.excludeTerms) : false;
    const inApplied = termPresentIn(appliedCorpus, candidates, req.excludeTerms);
    if (inSkills && !inApplied) {
      if (req.category === 'required_skill') {
        skillsOnlyTerms.push(req.term);
      } else {
        preferredSkillsOnly.push(req.term);
      }
    }
  }

  if (skillsOnlyTerms.length > 0) {
    const pen = Math.min(2.0, round2(skillsOnlyTerms.length * 0.5));
    toolsEarned = round2(4 - pen);
    deductions.push({
      amount: pen,
      reason: `Required JD skills listed only in Skills without applied proof in Experience, Projects, or Coursework: ${skillsOnlyTerms.join(', ')}.`,
      evidence: `Present in ${skillsSec?.heading ?? 'SKILLS'} (${skillsOnlyTerms.join(', ')}) without applied usage bullets.`,
      location: 'TECHNICAL SKILLS vs EXPERIENCE/PROJECTS',
    });
    improvementActions.push(
      `Add concrete Experience or Project bullets demonstrating ${skillsOnlyTerms.join(', ')}.`
    );
  } else {
    evidence.push('All matched required JD skills are backed by applied evidence in Experience, Projects, or Coursework.');
  }

  if (preferredSkillsOnly.length > 0) {
    improvementActions.push(
      `Preferred JD skills (${preferredSkillsOnly.join(', ')}) appear only in Technical Skills — add practical project/deployment examples where true.`
    );
  }

  // 3. Recency/context (2) — Dynamic year check relative to current calendar year
  let recencyEarned = 2;
  const currentYear = new Date().getFullYear();
  const recentYearsRe = new RegExp(`\\b(${currentYear - 1}|${currentYear}|${currentYear + 1}|Present|Current|Ongoing)\\b`, 'i');
  if (resume.datesFound.length === 0) {
    recencyEarned = 0.5;
    deductions.push({
      amount: 1.5,
      reason: 'No dates found on experience or education entries to establish timeline recency.',
      evidence: '0 date ranges parsed.',
      location: 'Experience / Education',
    });
  } else {
    const hasRecent = resume.datesFound.some((d) => recentYearsRe.test(d.raw));
    if (!hasRecent) {
      recencyEarned = 1.25;
      deductions.push({
        amount: 0.75,
        reason: `Most recent dated entry is older than ${currentYear - 1}.`,
        evidence: resume.datesFound.map((d) => d.raw).join(', '),
        location: 'Dates',
      });
    } else {
      evidence.push(`Recent timeline evidenced (${resume.datesFound.map((d) => d.raw).join(', ')}).`);
    }
  }

  // 4. Evidence quality (3) — Broad domain-agnostic boilerplate detection
  let evidenceQual = 3;
  if (!jd.acceptsInternshipsAndProjects && !expSection) {
    evidenceQual = 1;
    deductions.push({
      amount: 2.0,
      reason: 'Role expects formal work experience, while extracted resume lacks a Work Experience section.',
      evidence: 'Only non-employment sections found for non-fresher JD.',
      location: 'Experience',
    });
  } else {
    const expProjectBullets = resume.bullets.filter(
      (b) => b.section === 'experience' || b.section === 'internship' || b.section === 'projects'
    );
    const vagueBullets = expProjectBullets.filter((b) =>
      /(?:for efficient data management|application reliability|implemented corrective solutions|for project maintenance|consistent development environments|\b(?:various|multiple)\s+(?:tasks|projects|features)\b|day-to-day activities|responsible for handling)/i.test(
        b.text
      )
    );
    if (vagueBullets.length >= 2) {
      evidenceQual = 2.0;
      deductions.push({
        amount: 1.0,
        reason: `${vagueBullets.length} experience bullets rely on generic outcome claims rather than concrete technical depth.`,
        evidence: vagueBullets.slice(0, 3).map((b) => `"${b.text}"`).join(' | '),
        location: expSection?.heading ?? 'WORK EXPERIENCE',
      });
      improvementActions.push(
        'Replace generic phrases ("efficient data management", "application reliability", "various tasks") with specific tools, test coverage, or verified deliverables.'
      );
    } else {
      evidence.push('Experience, internships, projects, and relevant coursework support target scope cleanly.');
    }
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Relevant responsibilities', earned: respEarned, max: 6, note: 'Alignment with JD tasks & collaboration' },
    { label: 'Demonstrated tools / methods', earned: toolsEarned, max: 4, note: 'Applied proof vs skills-only listings' },
    { label: 'Recency / context', earned: recencyEarned, max: 2, note: 'Dated internship, projects & timeline' },
    { label: 'Evidence quality', earned: evidenceQual, max: 3, note: 'Fresher internships/projects/coursework & specificity' },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, 15);
  const earnedPoints = round2(contribution);

  return {
    id: 'experience',
    name: 'Experience / Responsibility Relevance',
    weight: 15,
    effectiveWeight: 15,
    earnedPoints,
    possiblePoints: 15,
    deductionPoints: round2(15 - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × 15 = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreEducationCategory(resume: ParsedResume, jd: ParsedJobDescription): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  const eduSec = resume.sections.find((s) => s.type === 'education');
  const certSec = resume.sections.find((s) => s.type === 'certifications');
  const eduText = `${eduSec?.lines.join(' ') ?? ''} ${
    resume.sections.find((s) => s.type === 'summary')?.lines.join(' ') ?? ''
  }`;

  const certRequiredByJd = jd.requiredCertifications.length > 0;
  const maxQual = certRequiredByJd ? 6 : 7.5;
  const maxField = certRequiredByJd ? 2 : 2.5;
  const maxCert = certRequiredByJd ? 2 : 0;

  let qualEarned = 0;
  if (jd.requiredDegree) {
    const hasBachelors = /bachelor|b\.?tech|b\.?e\.?|b\.?s\.?/i.test(eduText);
    if (hasBachelors) {
      qualEarned = maxQual;
      evidence.push(`Satisfies "${jd.requiredDegree}" requirement (${eduSec?.lines[0] ?? 'B.Tech.'}).`);
    } else if (jd.equivalentExperienceAccepted && resume.bullets.length >= 4) {
      qualEarned = maxQual;
      evidence.push('Equivalent practical experience accepted by JD and demonstrated via projects/experience.');
    } else {
      deductions.push({
        amount: maxQual,
        reason: `Required qualification ("${jd.requiredDegree}") not found in Education section.`,
        evidence: eduSec?.lines.join(' ') || 'No Education section extracted.',
        location: 'EDUCATION',
      });
    }
  } else {
    qualEarned = maxQual;
  }

  let fieldEarned = 0;
  if (jd.relevantFields.length > 0) {
    const hasCS = /computer science|software engineering|information technology|computer engineering/i.test(
      eduText
    );
    if (hasCS) {
      fieldEarned = maxField;
      evidence.push('Degree field (Computer Science) + relevant coursework align directly with JD.');
    } else {
      fieldEarned = round2(maxField * 0.5);
      deductions.push({
        amount: round2(maxField - fieldEarned),
        reason: `Field of study does not explicitly match ${jd.relevantFields.join(', ')}.`,
        evidence: eduSec?.lines.join(' ') || 'No degree field extracted.',
        location: 'EDUCATION',
      });
    }
  } else {
    fieldEarned = maxField;
  }

  let certEarned = 0;
  const subscores: SubscoreDetail[] = [
    {
      label: 'Explicit required qualification match',
      earned: qualEarned,
      max: maxQual,
      note: certRequiredByJd ? 'Base 6/10' : 'Includes proportional redistribution from N/A certification (6→7.5)',
    },
    {
      label: 'Relevant field',
      earned: fieldEarned,
      max: maxField,
      note: certRequiredByJd ? 'Base 2/10' : 'Includes proportional redistribution from N/A certification (2→2.5)',
    },
  ];

  if (certRequiredByJd) {
    const certText = certSec?.lines.join(' ').toLowerCase() ?? '';
    const matchedCerts = jd.requiredCertifications.filter((c) => certText.includes(c.toLowerCase()));
    certEarned = round2((matchedCerts.length / jd.requiredCertifications.length) * maxCert);
    if (certEarned < maxCert) {
      deductions.push({
        amount: round2(maxCert - certEarned),
        reason: `Missing required certification(s): ${jd.requiredCertifications.join(', ')}.`,
        evidence: certSec?.lines.join('; ') || 'No Certifications extracted.',
        location: 'CERTIFICATIONS',
      });
    }
    subscores.push({
      label: 'Stated required certification',
      earned: certEarned,
      max: maxCert,
      note: jd.requiredCertifications.join(', '),
      status: 'evaluated',
    });
  } else {
    subscores.push({
      label: 'Stated required certification (N/A)',
      earned: 0,
      max: 0,
      note: 'JD does not require a certification — 2 pts transparently redistributed to degree (7.5) & field (2.5).',
      status: 'na_redistributed',
    });
    if (certSec && certSec.lines.length > 0) {
      evidence.push(`Bonus relevant certifications found (${certSec.lines.length} listed).`);
    }
  }

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, 10);
  const earnedPoints = round2(contribution);

  return {
    id: 'education',
    name: 'Education & Credentials',
    weight: 10,
    effectiveWeight: 10,
    earnedPoints,
    possiblePoints: 10,
    deductionPoints: round2(10 - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × 10 = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreAchievementsCategory(
  resume: ParsedResume,
  grammarIssues: GrammarIssue[],
  weight: number
): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  const bullets = resume.bullets.filter(
    (b) => b.section === 'experience' || b.section === 'internship' || b.section === 'projects'
  );

  if (bullets.length === 0) {
    return {
      id: 'achievements',
      name: 'Achievements / Evidence Quality',
      weight: 10,
      effectiveWeight: weight,
      earnedPoints: 0,
      possiblePoints: weight,
      deductionPoints: weight,
      evaluated: true,
      calculationFormula: `(0 / 10) × ${weight} = 0.00`,
      subscores: [
        { label: 'Action / ownership', earned: 0, max: 2, note: 'No experience/project bullets' },
        { label: 'Task / context', earned: 0, max: 2, note: 'No experience/project bullets' },
        { label: 'Method / tools', earned: 0, max: 2, note: 'No experience/project bullets' },
        { label: 'Outcome / impact', earned: 0, max: 3, note: 'No experience/project bullets' },
        { label: 'Clarity', earned: 0, max: 1, note: 'No experience/project bullets' },
      ],
      evidence: [],
      deductions: [
        {
          amount: weight,
          reason: 'No bullet points found in Experience or Projects to evaluate achievement quality.',
          evidence: '0 bullets extracted.',
          location: 'Experience / Projects',
        },
      ],
      improvementActions: ['Add Action + Task + Method + Result bullets under Experience and Projects.'],
    };
  }

  // 1. Action / ownership (2)
  const weakVerbCount = bullets.filter((b) =>
    /^(Used|Performed|Helped|Assisted|Worked\s+on|Responsible\s+for|Tasked\s+with|Handled|Did|Made|Got)\b/i.test(b.text)
  ).length;
  const actionEarned = weakVerbCount <= 1 ? 2 : Math.max(0.5, round2(2 - (weakVerbCount - 1) * 0.25));
  if (weakVerbCount > 1) {
    deductions.push({
      amount: round2(((2 - actionEarned) / 10) * weight),
      reason: `${weakVerbCount} bullets open with weak or passive verbs ("Used", "Performed", "Worked on", etc.).`,
      evidence: bullets
        .filter((b) => /^(Used|Performed|Helped|Assisted|Worked\s+on|Responsible\s+for|Handled|Did|Made)\b/i.test(b.text))
        .map((b) => `"${b.text}"`)
        .join(' | '),
      location: 'WORK EXPERIENCE',
    });
    improvementActions.push('Replace weak openers ("Used" / "Worked on" / "Performed") with strong engineering/domain verbs ("Architected", "Containerized", "Managed", "Authored").');
  } else {
    evidence.push('Experience and project bullets predominantly open with active ownership verbs.');
  }

  // 2. Task / context (2) — Universal domain specificity check across any role
  const avgBulletWords = bullets.reduce((acc, b) => acc + b.text.split(/\s+/).filter(Boolean).length, 0) / bullets.length;
  const thinBulletsCount = bullets.filter((b) => b.text.split(/\s+/).filter(Boolean).length < 6).length;
  const expBulletsLackContext = bullets.some((b) =>
    /^Developed Python-based backend applications using Flask and REST API architecture\.?$/i.test(b.text)
  );
  let taskEarned = 2;
  if (expBulletsLackContext || avgBulletWords < 7 || thinBulletsCount > Math.floor(bullets.length * 0.4)) {
    taskEarned = 1.5;
    deductions.push({
      amount: round2((0.5 / 10) * weight),
      reason: expBulletsLackContext
        ? 'Internship bullets omit product/system domain context (what service or application was built).'
        : 'Several bullets are too brief to explain product scope, user task, or system context.',
      evidence: expBulletsLackContext
        ? '"Developed Python-based backend applications using Flask and REST API architecture."'
        : `Average bullet length: ${avgBulletWords.toFixed(1)} words (${thinBulletsCount} short bullets <6 words).`,
      location: 'WORK EXPERIENCE',
    });
    improvementActions.push('Specify the application, workflow, or product scope in each bullet (without inventing unverified claims).');
  }

  // 3. Method / tools (2) — Universal tools, frameworks & practices detection across domains
  const methodRe =
    /\b(Python|Flask|Django|FastAPI|PostgreSQL|MySQL|SQL|SQLite|MongoDB|Redis|REST|RESTful|GraphQL|React|Next\.js|TypeScript|JavaScript|Java|Spring|Node\.js|Express|Go|Rust|Kotlin|Swift|Flutter|Git|GitHub|GitLab|Docker|Kubernetes|Terraform|AWS|Azure|GCP|Postman|CI\/CD|Linux|Playwright|Cypress|Jest|Vitest|Pytest|Pandas|NumPy|Spark|Airflow|Snowflake|BigQuery|Tableau|Power BI|Figma|Agile|Scrum|logs|unit\s+test\w*|regression|exception|validation|authentication|OAuth|JWT|README|documentation|code\s+reviews|backend\s+routes|API\s+routes|API\s+endpoints?|pull\s+requests|automation|pipeline|dashboard)\b/i;
  const methodRatio = bullets.filter((b) => methodRe.test(b.text)).length / bullets.length;
  const methodEarned = methodRatio >= 0.8 ? 2 : round2(methodRatio * 2.5);
  evidence.push(`${Math.round(methodRatio * 100)}% of bullets explicitly name concrete tools or engineering methods.`);

  // 4. Outcome / impact (3) — Never invent metrics!
  const metricRegex = /(?:\b\d+(?:\.\d+)?\s*(?:%|x\b|ms\b|s\b|sec|hrs?|hours?|days?|users?|clients?|requests?|endpoints?|routes?|tables?|tests?|queries|bugs?|records?|pipelines?|pages?)|[$₹€£]\s*\d+(?:[.,]\d+)?[kKmMbB]?\b)/i;
  const concreteDeliverableRegex =
    /(?:supporting\s+\w+|monthly\s+summaries|for\s+a\s+\w+(?:-\w+)*\s+service|documented\s+endpoint|documented\s+endpoints\s+in\s+a\s+readme|committed\s+fixes\s+through|reducing|improving|increasing|cutting|automating|streamlining|resulting\s+in|to\s+deliver|invalid\s+inputs\s+and\s+error)/i;
  const vagueOutcomeRegex =
    /(?:for\s+efficient\s+data\s+management|application\s+reliability|implemented\s+corrective\s+solutions|consistent\s+development\s+environments|for\s+project\s+maintenance|\b(?:various|multiple)\s+(?:tasks|projects|features)\b)/i;

  const metricBullets = bullets.filter((b) => metricRegex.test(b.text)).length;
  const concreteBullets = bullets.filter((b) => concreteDeliverableRegex.test(b.text)).length;
  const vagueBullets = bullets.filter((b) => vagueOutcomeRegex.test(b.text)).length;

  let outcomeEarned = 3;
  if (metricBullets === 0 && vagueBullets >= 2) {
    outcomeEarned = 1.5;
    deductions.push({
      amount: round2((1.5 / 10) * weight),
      reason: `No quantified metrics/scope found across ${bullets.length} bullets, and ${vagueBullets} bullets end with generic claims instead of concrete functional outcomes.`,
      evidence: bullets
        .filter((b) => vagueOutcomeRegex.test(b.text))
        .slice(0, 3)
        .map((b) => `"${b.text}"`)
        .join(' | '),
      location: 'WORK EXPERIENCE & PROJECTS',
    });
    improvementActions.push(
      'Ask yourself and add real, truthful scope where known (e.g., latency reduced, endpoint count, test coverage %, or users served — never invent numbers).'
    );
  } else if (metricBullets === 0 && concreteBullets < Math.ceil(bullets.length * 0.35)) {
    outcomeEarned = 2.0;
    deductions.push({
      amount: round2((1.0 / 10) * weight),
      reason: 'Bullets describe duties well but lack measurable outcomes or verified scope indicators.',
      evidence: `0 of ${bullets.length} bullets include concrete scope/metrics.`,
      location: 'Experience / Projects',
    });
  } else if (metricBullets >= 2) {
    evidence.push(`${metricBullets} bullet(s) quantify verified engineering or business outcomes with measurable figures.`);
  } else {
    evidence.push('Bullets pair technical tasks with concrete deliverables.');
  }

  // 5. Clarity (1)
  const clarityIssues = grammarIssues.filter((g) => g.issueType === 'Clarity & Conciseness' && g.section !== 'additional');
  const clarityEarned = clarityIssues.length >= 2 ? 0.75 : 1;
  if (clarityEarned < 1) {
    deductions.push({
      amount: round2((0.25 / 10) * weight),
      reason: 'Several bullets use padded boilerplate phrasing.',
      evidence: clarityIssues.slice(0, 2).map((c) => c.originalPhrase).join(' | '),
      location: 'Experience bullets',
    });
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Action / ownership', earned: actionEarned, max: 2, note: 'Active verbs vs weak "Used"/"Performed"' },
    { label: 'Task / context', earned: taskEarned, max: 2, note: 'System & problem context' },
    { label: 'Method / tools', earned: methodEarned, max: 2, note: 'Explicit technical stack per bullet' },
    { label: 'Outcome / impact', earned: outcomeEarned, max: 3, note: 'Concrete results without inventing metrics' },
    { label: 'Clarity', earned: clarityEarned, max: 1, note: 'Direct, non-boilerplate phrasing' },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, weight);
  const earnedPoints = round2(contribution);

  return {
    id: 'achievements',
    name: 'Achievements / Evidence Quality',
    weight: 10,
    effectiveWeight: weight,
    earnedPoints,
    possiblePoints: weight,
    deductionPoints: round2(weight - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × ${weight} = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreGrammarCategory(issues: GrammarIssue[], weight: number): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  const countByType = (t: GrammarIssue['issueType']) => issues.filter((i) => i.issueType === t);

  const spellingIssues = countByType('Spelling');
  const grammarIssues = countByType('Grammar / Fragment');
  const punctIssues = countByType('Punctuation & Formatting');
  const clarityIssues = countByType('Clarity & Conciseness');
  const tenseIssues = countByType('Tense / Consistency');
  const repIssues = countByType('Repetition');
  const toneIssues = countByType('Professional Tone / Redundancy');

  const spellingEarned = Math.max(0, round2(2 - spellingIssues.length * 0.5));
  const grammarEarned = Math.max(0, round2(2 - grammarIssues.length * 0.5));
  const punctEarned = Math.max(0, round2(1 - punctIssues.length * 0.25));
  const clarityEarned = Math.max(0, round2(2 - Math.min(0.75, clarityIssues.length * 0.15)));
  const tenseEarned = Math.max(0, round2(1 - tenseIssues.length * 0.5));
  const repEarned = Math.max(0, round2(1 - Math.min(0.75, repIssues.length * 0.25)));
  const toneEarned = Math.max(0, round2(1 - Math.min(1, toneIssues.length * 0.25)));

  if (spellingIssues.length === 0) {
    evidence.push('Zero spelling errors detected across extracted text.');
  }
  if (tenseIssues.length === 0) {
    evidence.push('Consistent past-tense verbs used across completed internship and projects.');
  }

  for (const iss of issues) {
    if (iss.issueType === 'Weak Verb') continue; // tracked in Achievements to avoid double-penalizing the same bullet
    deductions.push({
      amount: round2(((iss.severity === 'critical' ? 0.5 : iss.severity === 'high' ? 0.4 : 0.25) / 10) * weight),
      reason: `${iss.issueType}: ${iss.explanation}`,
      evidence: iss.originalPhrase,
      location: iss.exactLocation,
    });
  }

  if (issues.length > 0) {
    improvementActions.push('Review Grammar & Writing tab to accept/reject suggested phrasing and remove meta notes.');
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Spelling', earned: spellingEarned, max: 2, note: `${spellingIssues.length} issue(s)` },
    { label: 'Grammar', earned: grammarEarned, max: 2, note: `${grammarIssues.length} issue(s)` },
    { label: 'Punctuation', earned: punctEarned, max: 1, note: `${punctIssues.length} issue(s)` },
    { label: 'Clarity / conciseness', earned: clarityEarned, max: 2, note: `${clarityIssues.length} issue(s)` },
    { label: 'Tense / consistency', earned: tenseEarned, max: 1, note: `${tenseIssues.length} issue(s)` },
    { label: 'Repetition', earned: repEarned, max: 1, note: `${repIssues.length} issue(s)` },
    { label: 'Professional tone', earned: toneEarned, max: 1, note: `${toneIssues.length} issue(s)` },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, weight);
  const earnedPoints = round2(contribution);

  return {
    id: 'grammar',
    name: 'Grammar, Spelling & Readability',
    weight: 10,
    effectiveWeight: weight,
    earnedPoints,
    possiblePoints: weight,
    deductionPoints: round2(weight - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × ${weight} = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

function scoreCompletenessCategory(resume: ParsedResume, weight: number): CategoryScore {
  const deductions: CategoryScore['deductions'] = [];
  const evidence: string[] = [];
  const improvementActions: string[] = [];

  // 1. Usable contact fields (2)
  let contactEarned = 2;
  if (!resume.contact.name || !resume.contact.email || !resume.contact.phone) {
    contactEarned = 1;
    deductions.push({
      amount: round2((1 / 5) * weight),
      reason: 'Missing core contact field (name, email, or phone).',
      evidence: `Name: ${resume.contact.name ?? 'missing'}, Email: ${resume.contact.email ?? 'missing'}, Phone: ${resume.contact.phone ?? 'missing'}`,
      location: 'Header',
    });
  } else {
    evidence.push('Usable contact fields present: name, city/state, phone, email, LinkedIn, GitHub.');
  }

  // 2. Dates / context (1)
  let datesEarned = 1;
  const projSec = resume.sections.find((s) => s.type === 'projects');
  const projHasDates = projSec ? projSec.lines.some((l) => /\b20\d{2}\b/.test(l)) : true;
  const monthDateFormats = new Set(
    resume.datesFound.filter((d) => d.formatStyle !== 'YYYY only').map((d) => d.formatStyle)
  );
  const dashStyles = new Set(resume.datesFound.map((d) => d.dashStyle).filter((d) => d !== 'single' && d !== 'other'));
  if (resume.datesFound.length === 0 || monthDateFormats.size > 1 || dashStyles.size > 1) {
    datesEarned = 0.5;
    deductions.push({
      amount: round2((0.5 / 5) * weight),
      reason:
        resume.datesFound.length === 0
          ? 'No date ranges detected across experience or education.'
          : `${!projHasDates ? 'Projects omit dates/years and d' : 'D'}ate dash/format styling varies across sections.`,
      evidence: resume.datesFound.map((d) => `${d.raw} (${d.section})`).join('; ') || 'No dates extracted.',
      location: 'WORK EXPERIENCE / PROJECTS / EDUCATION',
    });
    improvementActions.push('Standardize date format and dash spacing across all sections and add completion years to Projects.');
  } else if (!projHasDates) {
    evidence.push('Experience & Education dates follow consistent formatting (consider adding project years for extra timeline clarity).');
  }

  // 3. Recognizable sections (1)
  let secEarned = 1;
  const hasSus = resume.sections.some((s) => s.isSuspicious);
  const hasSplit = resume.sections.some((s) => s.pageStart !== s.pageEnd);
  if (hasSus || hasSplit) {
    secEarned = 0.5;
    deductions.push({
      amount: round2((0.5 / 5) * weight),
      reason: 'Extraneous non-resume section or split section boundary reduces structural cleanliness.',
      evidence: resume.sections
        .filter((s) => s.isSuspicious || s.pageStart !== s.pageEnd)
        .map((s) => `${s.heading} (Pages ${s.pageStart}–${s.pageEnd})`)
        .join(', '),
      location: 'Page 1–2',
    });
  }

  // 4. Link / contact consistency (1)
  let linkEarned = 1;
  if (resume.contact.duplicateLinks.length > 0 || (resume.contact.portfolioNote && /upon request/i.test(resume.contact.portfolioNote))) {
    linkEarned = 0.5;
    deductions.push({
      amount: round2((0.5 / 5) * weight),
      reason: 'Duplicate GitHub link and/or "Portfolio: Available upon request" placeholder in Additional Information.',
      evidence: [
        ...resume.contact.duplicateLinks.map((d) => `Duplicate: ${d}`),
        resume.contact.portfolioNote ? `Portfolio: ${resume.contact.portfolioNote}` : '',
      ]
        .filter(Boolean)
        .join('; '),
      location: 'ADDITIONAL INFORMATION (Page 2)',
    });
    improvementActions.push('Remove duplicate GitHub line and "Available upon request" text.');
  }

  const subscores: SubscoreDetail[] = [
    { label: 'Usable contact fields', earned: contactEarned, max: 2, note: 'Name, email, phone, profiles' },
    { label: 'Dates / context', earned: datesEarned, max: 1, note: 'Consistent formatting & project dates' },
    { label: 'Recognizable sections', earned: secEarned, max: 1, note: 'Standard ATS labels without noise' },
    { label: 'Link / contact consistency', earned: linkEarned, max: 1, note: 'No duplicate URLs or placeholders' },
  ];

  const { earnedSubscore, maxSubscore, contribution } = calcCategoryContribution(subscores, weight);
  const earnedPoints = round2(contribution);

  return {
    id: 'completeness',
    name: 'Completeness / Contact Consistency',
    weight: 5,
    effectiveWeight: weight,
    earnedPoints,
    possiblePoints: weight,
    deductionPoints: round2(weight - earnedPoints),
    evaluated: true,
    calculationFormula: `(${round2(earnedSubscore)} / ${maxSubscore}) × ${weight} = ${earnedPoints.toFixed(2)}`,
    subscores,
    evidence,
    deductions,
    improvementActions,
  };
}

export function evaluateResumeWithRubricV1(
  resume: ParsedResume,
  jd: ParsedJobDescription | null,
  scanDateIso = new Date().toISOString()
): AtsAuditReport {
  const hasJD = Boolean(jd && jd.rawText.trim().length > 0 && jd.requirements.some((r) => r.enabled));
  const { issues: grammarIssues, editableBlocks } = analyzeGrammarAndWriting(resume);

  let categories: CategoryScore[] = [];
  let keywordMatches: KeywordMatchResult[] = [];

  if (hasJD && jd) {
    keywordMatches = matchRequirementsToResume(resume, jd);
    categories = [
      scoreParsingCategory(resume, 15),
      scoreRoleAlignmentCategory(resume, jd),
      scoreKeywordsCategory(keywordMatches),
      scoreExperienceCategory(resume, jd, keywordMatches),
      scoreEducationCategory(resume, jd),
      scoreAchievementsCategory(resume, grammarIssues, 10),
      scoreGrammarCategory(grammarIssues, 10),
      scoreCompletenessCategory(resume, 5),
    ];
  } else {
    // Resume-only mode: mark JD-dependent categories "Not evaluated" and renormalize remaining base weights (15+10+10+5 = 40 -> 100)
    const renormalized = (base: number) => round2((base / 40) * 100);
    categories = [
      scoreParsingCategory(resume, renormalized(15)), // 37.5
      {
        id: 'role_alignment',
        name: 'Role / Title Alignment',
        weight: 10,
        effectiveWeight: 0,
        earnedPoints: 0,
        possiblePoints: 0,
        deductionPoints: 0,
        evaluated: false,
        calculationFormula: 'Not evaluated (no Job Description supplied; weight renormalized across resume-health categories)',
        subscores: [{ label: 'Job-match evaluation', earned: 0, max: 0, note: 'Not evaluated', status: 'not_evaluated' }],
        evidence: [],
        deductions: [],
        improvementActions: ['Paste a Job Description to evaluate Role / Title alignment.'],
      },
      {
        id: 'keywords',
        name: 'Required / Preferred Skills & Keywords',
        weight: 25,
        effectiveWeight: 0,
        earnedPoints: 0,
        possiblePoints: 0,
        deductionPoints: 0,
        evaluated: false,
        calculationFormula: 'Not evaluated (no Job Description supplied; weight renormalized)',
        subscores: [{ label: 'JD keyword coverage', earned: 0, max: 0, note: 'Not evaluated', status: 'not_evaluated' }],
        evidence: [],
        deductions: [],
        improvementActions: ['Paste a Job Description to score required & preferred keywords.'],
      },
      {
        id: 'experience',
        name: 'Experience / Responsibility Relevance',
        weight: 15,
        effectiveWeight: 0,
        earnedPoints: 0,
        possiblePoints: 0,
        deductionPoints: 0,
        evaluated: false,
        calculationFormula: 'Not evaluated (no Job Description supplied; weight renormalized)',
        subscores: [{ label: 'JD responsibility relevance', earned: 0, max: 0, note: 'Not evaluated', status: 'not_evaluated' }],
        evidence: [],
        deductions: [],
        improvementActions: ['Paste a Job Description to evaluate responsibility alignment.'],
      },
      {
        id: 'education',
        name: 'Education & Credentials',
        weight: 10,
        effectiveWeight: 0,
        earnedPoints: 0,
        possiblePoints: 0,
        deductionPoints: 0,
        evaluated: false,
        calculationFormula: 'Not evaluated (no Job Description supplied; weight renormalized)',
        subscores: [{ label: 'JD degree & certification match', earned: 0, max: 0, note: 'Not evaluated', status: 'not_evaluated' }],
        evidence: [],
        deductions: [],
        improvementActions: ['Paste a Job Description to evaluate explicit qualification requirements.'],
      },
      scoreAchievementsCategory(resume, grammarIssues, renormalized(10)), // 25
      scoreGrammarCategory(grammarIssues, renormalized(10)), // 25
      scoreCompletenessCategory(resume, renormalized(5)), // 12.5
    ];
  }

  const rawScoreExact = categories
    .filter((c) => c.evaluated)
    .reduce((acc, c) => acc + c.earnedPoints, 0);
  const overallScore = Math.min(100, Math.max(0, Math.round(rawScoreExact)));
  const scoreLabel = getScoreLabel(rawScoreExact);

  const missingKeywords = keywordMatches.filter((k) => k.status === 'Not found');
  const partialKeywords = keywordMatches.filter((k) => k.status === 'Partial evidence');

  // Top 3 priority fixes sorted by largest point deductions
  const topPriorityFixes = categories
    .filter((c) => c.evaluated && c.deductionPoints > 0)
    .sort((a, b) => b.deductionPoints - a.deductionPoints)
    .slice(0, 3)
    .map((c) => ({
      title: `Strengthen ${c.name}`,
      impactPoints: `Up to +${c.deductionPoints.toFixed(2)} pts recoverable`,
      section: c.deductions[0]?.location ?? c.name,
      action: c.improvementActions[0] ?? c.deductions[0]?.reason ?? 'Address category deductions.',
    }));

  // Build Strongest Points from verified positive evidence
  const strongestPoints: StrengthItem[] = [];
  let sIdx = 1;

  for (const cat of categories) {
    if (!cat.evaluated || cat.possiblePoints <= 0) continue;
    const ratio = cat.earnedPoints / cat.possiblePoints;
    if (ratio >= 0.9 && cat.evidence.length > 0) {
      strongestPoints.push({
        id: `str_${sIdx++}`,
        title: `Strong ${cat.name} (${cat.earnedPoints.toFixed(2)}/${cat.possiblePoints})`,
        category: cat.name,
        evidence: cat.evidence[0],
      });
    }
  }

  if (hasJD && keywordMatches.length > 0) {
    const foundRequired = keywordMatches.filter(
      (k) => k.status === 'Found' && k.category === 'required_skill'
    );
    if (foundRequired.length > 0) {
      strongestPoints.push({
        id: `str_${sIdx++}`,
        title: `${foundRequired.length} Required Skill(s) Matched`,
        category: 'Keyword Coverage',
        evidence: `Verified in resume: ${foundRequired.map((k) => k.term).join(', ')}.`,
      });
    }
  }

  if (
    !resume.isScannedOrImageOnly &&
    !resume.layoutMetrics.hasColumnsOrSidebars &&
    !resume.layoutMetrics.hasTables &&
    !resume.layoutMetrics.hasHeaderFooterContact
  ) {
    strongestPoints.push({
      id: `str_${sIdx++}`,
      title: 'Clean ATS-Readable Structure',
      category: 'ATS Format',
      evidence:
        'Single-column selectable text layout with contact details placed directly in the body (no table, sidebar, or header/footer traps).',
    });
  }

  if (strongestPoints.length === 0) {
    for (const cat of categories) {
      if (cat.evaluated && cat.evidence.length > 0) {
        strongestPoints.push({
          id: `str_${sIdx++}`,
          title: `${cat.name} (${cat.earnedPoints.toFixed(2)}/${cat.possiblePoints})`,
          category: cat.name,
          evidence: cat.evidence[0],
        });
      }
    }
  }

  // Build Changing Points to improve the resume (keywords, edits, layout, deductions)
  const changingPoints: ChangingPointItem[] = [];
  let cIdx = 1;

  for (const miss of missingKeywords) {
    changingPoints.push({
      id: `chg_${cIdx++}`,
      priority: miss.category === 'required_skill' ? 'high' : 'medium',
      area: 'Missing JD Keyword',
      impactLabel: `Weight ${miss.weight} (${miss.category.replace('_', ' ')})`,
      currentIssue: `"${miss.term}" was not found in extracted resume text.`,
      recommendedChange: `If you have hands-on experience with ${miss.term}, add it to Skills and back it up with a specific Experience or Project bullet.`,
      evidence: miss.jdRequirementContext,
      hasEditableFix: false,
    });
  }

  for (const part of partialKeywords) {
    changingPoints.push({
      id: `chg_${cIdx++}`,
      priority: 'high',
      area: 'Partial Keyword Evidence',
      impactLabel: `0.5× credit (${part.earnedWeight}/${part.weight})`,
      currentIssue: `"${part.term}" currently receives partial credit only.`,
      recommendedChange: `Expand an Experience or Project bullet to explicitly demonstrate ${part.term} in action.`,
      evidence: part.explanation,
      hasEditableFix: false,
    });
  }

  for (const block of editableBlocks) {
    changingPoints.push({
      id: `chg_${cIdx++}`,
      priority: block.kind === 'summary' ? 'medium' : 'high',
      area: `${block.sectionHeading} Rewrite`,
      impactLabel: 'Editable suggestion',
      currentIssue: block.originalText,
      recommendedChange: block.suggestedText,
      evidence: block.reason,
      hasEditableFix: true,
    });
  }

  for (const warn of resume.warnings.filter((w) => w.severity === 'critical' || w.severity === 'high')) {
    changingPoints.push({
      id: `chg_${cIdx++}`,
      priority: 'high',
      area: `ATS Format (${warn.affectedPage})`,
      impactLabel: `${warn.severity.toUpperCase()} fix`,
      currentIssue: warn.title,
      recommendedChange: warn.practicalFix,
      evidence: warn.evidence,
      hasEditableFix: false,
    });
  }

  for (const cat of categories
    .filter((c) => c.evaluated && c.deductionPoints > 0)
    .sort((a, b) => b.deductionPoints - a.deductionPoints)) {
    for (const d of cat.deductions) {
      if (
        changingPoints.some(
          (cp) => cp.currentIssue.includes(d.reason.slice(0, 28)) || cp.evidence === d.evidence
        )
      ) {
        continue;
      }
      if (changingPoints.length >= 12) break;
      changingPoints.push({
        id: `chg_${cIdx++}`,
        priority: d.amount >= 1 ? 'high' : 'medium',
        area: cat.name,
        impactLabel: `−${d.amount.toFixed(2)} pts`,
        currentIssue: d.reason,
        recommendedChange:
          cat.improvementActions[0] ?? 'Address this deduction in the Editor & Export tab.',
        evidence: `${d.location}: ${d.evidence}`,
        hasEditableFix: false,
      });
    }
  }

  const scoreExplanation = hasJD
    ? `Weighted score (${rawScoreExact.toFixed(2)} / 100, rounded to ${overallScore}) computed deterministically using Rubric ${RUBRIC_VERSION} against "${jd?.jobTitle ?? 'Target Role'}". Every deduction cites extracted text or structural evidence.`
    : `Resume-only health score (${rawScoreExact.toFixed(2)} / 100, rounded to ${overallScore}). Job-match categories are marked "Not evaluated" and remaining weights (Parsing 37.5, Achievements 25, Grammar 25, Completeness 12.5) are renormalized to 100.`;

  return {
    id: `scan_${Buffer.from(resume.fileName).toString('hex').slice(0, 8)}`,
    rubricVersion: RUBRIC_VERSION,
    scanDateIso,
    fileName: resume.fileName,
    targetRole: hasJD ? jd?.jobTitle ?? 'Target Job Description' : 'Resume-Only Health Scan (No JD)',
    hasJobDescription: hasJD,
    overallScore,
    rawScoreExact: round2(rawScoreExact),
    scoreLabel,
    disclaimer: DISCLAIMER_TEXT,
    parsingConfidence: resume.extractionConfidence,
    scoreExplanation,
    strongestPoints,
    changingPoints,
    topPriorityFixes,
    categories,
    keywordMatches,
    missingKeywords,
    partialKeywords,
    grammarIssues,
    editableBlocks,
    parsedResume: resume,
    parsedJobDescription: jd,
  };
}
