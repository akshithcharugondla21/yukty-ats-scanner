import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { BENCHMARK_JD_TEXT } from '@/lib/fixtures/benchmark';
import { parseJobDescription } from '@/lib/jd/parser';
import { matchRequirementsToResume } from '@/lib/jd/matcher';
import {
  parseCleanBenchmarkFixture,
  parseResumeFile,
  parseResumeText,
  parseUploadedResumeFixture,
} from '@/lib/parsers/resumeParser';
import { validateUploadedFile } from '@/lib/parsers/validateFile';
import { evaluateResumeWithRubricV1, getScoreLabel } from '@/lib/scoring/rubricV1';

describe('ClearMatch Rubric v1.0.0 Scoring & Matching Rules', () => {
  it('sums all active category weights strictly to 100 with JD and when renormalized without JD', () => {
    const resume = parseUploadedResumeFixture();
    const jd = parseJobDescription(BENCHMARK_JD_TEXT);

    const withJd = evaluateResumeWithRubricV1(resume, jd, '2026-12-22T00:00:00.000Z');
    const weightSumWithJd = withJd.categories.reduce((acc, c) => acc + c.effectiveWeight, 0);
    expect(weightSumWithJd).toBe(100);

    const noJd = evaluateResumeWithRubricV1(resume, null, '2026-12-22T00:00:00.000Z');
    const evaluatedWeights = noJd.categories
      .filter((c) => c.evaluated)
      .reduce((acc, c) => acc + c.effectiveWeight, 0);
    expect(evaluatedWeights).toBe(100);

    const notEvaluated = noJd.categories.filter((c) => !c.evaluated);
    expect(notEvaluated.map((c) => c.id)).toEqual([
      'role_alignment',
      'keywords',
      'experience',
      'education',
    ]);
  });

  it('prevents false-positive keyword matches (Java vs JavaScript, SQL vs NoSQL, AWS vs Azure, C vs CI/CD)', () => {
    const resume = parseResumeText(
      `JANE DOE
jane@example.com | +1 555 010 9988
SKILLS
Languages: JavaScript, TypeScript
Databases: NoSQL, MongoDB
Cloud: Azure, CI/CD`
    );
    const jd = parseJobDescription(
      'Required: Java, SQL, AWS, C\nResponsibilities: build web services'
    );

    const matches = matchRequirementsToResume(resume, jd);
    const byTerm = new Map(matches.map((m) => [m.term.toLowerCase(), m]));

    expect(byTerm.get('java')?.status).toBe('Not found');
    expect(byTerm.get('sql')?.status).toBe('Not found');
    expect(byTerm.get('aws')?.status).toBe('Not found');
    expect(byTerm.get('c')?.status).toBe('Not found');
  });

  it('credits valid semantic aliases without rewarding keyword stuffing', () => {
    const clean = parseResumeText(
      `ALEX RAY
alex@example.com | +1 555 010 2233
SUMMARY
Python developer building RESTful APIs and automated unit tests.
EXPERIENCE
Backend Intern | Jan 2026 – Apr 2026
• Built RESTful API endpoints using Python and Flask; wrote unit tests for routes.
EDUCATION
B.Tech. in Computer Science | 2022 – 2026`
    );
    const stuffed = parseResumeText(
      `ALEX RAY
alex@example.com | +1 555 010 2233
SUMMARY
Python Python Python Python REST APIs REST APIs REST APIs.
EXPERIENCE
Backend Intern | Jan 2026 – Apr 2026
• Built RESTful API endpoints using Python and Flask; wrote unit tests for routes.
EDUCATION
B.Tech. in Computer Science | 2022 – 2026`
    );
    const jd = parseJobDescription('Required: Python, REST APIs, unit testing');

    const mClean = matchRequirementsToResume(clean, jd);
    const mStuffed = matchRequirementsToResume(stuffed, jd);
    expect(mClean.every((m) => m.status === 'Found')).toBe(true);
    expect(mStuffed.reduce((a, m) => a + m.earnedWeight, 0)).toBe(
      mClean.reduce((a, m) => a + m.earnedWeight, 0)
    );
  });

  it('does NOT assume 100 for the uploaded 2-page Arjun Mehta PDF and detects every real deduction', () => {
    const uploaded = parseUploadedResumeFixture();
    const jd = parseJobDescription(BENCHMARK_JD_TEXT);
    const report = evaluateResumeWithRubricV1(uploaded, jd, '2026-12-22T00:00:00.000Z');

    expect(report.overallScore).toBeLessThan(100);
    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.partialKeywords.some((k) => k.term.toLowerCase().includes('collaborate'))).toBe(true);
    expect(report.parsedResume.warnings.some((w) => /page 2|sparse/i.test(w.title))).toBe(true);
    expect(report.parsedResume.warnings.some((w) => /benchmark test note/i.test(w.title))).toBe(true);
    expect(report.parsedResume.warnings.some((w) => /date/i.test(w.title))).toBe(true);
    expect(report.grammarIssues.some((g) => g.issueType === 'Weak Verb')).toBe(true);
    expect(report.grammarIssues.some((g) => g.issueType === 'Grammar / Fragment')).toBe(true);
    expect(report.strongestPoints.length).toBeGreaterThanOrEqual(3);
    expect(report.changingPoints.length).toBeGreaterThanOrEqual(4);
    expect(report.changingPoints.some((c) => c.hasEditableFix)).toBe(true);

    // Measurable typography properties not present in text-only/chat fixture must not invent numbers
    expect(report.parsedResume.layoutMetrics.margins.measurable).toBe(false);
    expect(report.parsedResume.layoutMetrics.margins.displayValue).toContain('not measurable');
    expect(report.parsedResume.layoutMetrics.bodyFontSizePt.measurable).toBe(false);
    expect(report.parsedResume.layoutMetrics.bodyFontSizePt.displayValue).toContain('not measurable');
  });

  it('computes clean 1-page benchmark demo deterministically from parsed evidence', () => {
    const clean = parseCleanBenchmarkFixture();
    const jd = parseJobDescription(BENCHMARK_JD_TEXT);

    const run1 = evaluateResumeWithRubricV1(clean, jd, '2026-12-22T00:00:00.000Z');
    const run2 = evaluateResumeWithRubricV1(clean, jd, '2026-12-22T00:00:00.000Z');

    expect(run1.rawScoreExact).toBe(run2.rawScoreExact);
    expect(run1.overallScore).toBe(100);
    expect(run1.scoreLabel).toBe('Very strong match');
  });

  it('credits fresher internships, projects, and coursework without requiring full-time employment', () => {
    const fresher = parseResumeText(
      `PRIYA SHARMA
priya@example.com | +91 98000 11111
SUMMARY
Final-year CS student skilled in Python, Flask, SQL, PostgreSQL, Git, REST APIs, and unit testing.
PROJECTS
Library API | Python, Flask, PostgreSQL, Git
• Built REST API endpoints, designed PostgreSQL tables, wrote SQL queries, and authored unit tests.
• Debugged defects and documented API endpoints in a README; collaborated with teammates via pull requests.
EDUCATION
Bachelor of Technology in Computer Science | 2022 – 2026
Relevant Coursework: Data Structures, Database Management Systems`
    );
    const jd = parseJobDescription(BENCHMARK_JD_TEXT);
    const report = evaluateResumeWithRubricV1(fresher, jd, '2026-12-22T00:00:00.000Z');

    const expCat = report.categories.find((c) => c.id === 'experience');
    expect(expCat?.earnedPoints).toBeGreaterThanOrEqual(13);
    expect(report.overallScore).toBeGreaterThanOrEqual(85);
  });

  it('detects scanned/image-only PDFs, corrupt files, and encrypted files', async () => {
    // Corrupt PDF
    const corruptRes = await validateUploadedFile(
      new Uint8Array(Buffer.from('not a real pdf')),
      'resume.pdf',
      'application/pdf'
    );
    expect(corruptRes.ok).toBe(false);
    expect(corruptRes.errorCode).toBe('CORRUPT_FILE');

    // Encrypted PDF signature check
    const encryptedRes = await validateUploadedFile(
      new Uint8Array(Buffer.from('%PDF-1.7\n1 0 obj\n<< /Encrypt 2 0 R >>\nendobj')),
      'locked.pdf',
      'application/pdf'
    );
    expect(encryptedRes.ok).toBe(false);
    expect(encryptedRes.errorCode).toBe('ENCRYPTED_FILE');

    // Scanned / blank text-layer PDF
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const blankPdfBytes = await doc.save();
    const parsedScanned = await parseResumeFile(blankPdfBytes, 'scanned.pdf', 'application/pdf');
    expect(parsedScanned.isScannedOrImageOnly).toBe(true);
    expect(parsedScanned.extractionConfidence).toBeLessThan(30);
    expect(parsedScanned.warnings.some((w) => w.severity === 'critical')).toBe(true);
  });

  it('maps score boundaries accurately to ClearMatch labels', () => {
    expect(getScoreLabel(0)).toBe('Needs major work');
    expect(getScoreLabel(39)).toBe('Needs major work');
    expect(getScoreLabel(40)).toBe('Developing');
    expect(getScoreLabel(59)).toBe('Developing');
    expect(getScoreLabel(60)).toBe('Fair match');
    expect(getScoreLabel(74)).toBe('Fair match');
    expect(getScoreLabel(75)).toBe('Strong match');
    expect(getScoreLabel(84)).toBe('Strong match');
    expect(getScoreLabel(85)).toBe('Very strong match');
    expect(getScoreLabel(100)).toBe('Very strong match');
  });

  it('catches Grammarly-style writing issues (typos, passive voice, first-person, past-role present tense, run-on bullets)', () => {
    const draft = parseResumeText(
      `MAYA LIN
maya@example.com | +1 555 222 3344
SUMMARY
I am definately a team player with strong seperate backend skils.
EXPERIENCE
Software Engineer | Acme Corp | Jan 2022 – Dec 2023
• Builds scalable microservices that were developed by me across my team while coordinating extensive cross-functional deliverables, integration checkpoints, production monitoring alerts, deployment reviews, documentation updates, and stakeholder alignment meetings every single week.
EDUCATION
B.S. in Computer Science | 2018 – 2022`
    );
    const jd = parseJobDescription('Required: Python, Microservices\nResponsibilities: build services');
    const report = evaluateResumeWithRubricV1(draft, jd, '2026-12-23T00:00:00.000Z');
    const types = new Set(report.grammarIssues.map((g) => g.issueType));

    expect(types.has('Spelling')).toBe(true);
    expect(types.has('Professional Tone / Redundancy')).toBe(true);
    expect(types.has('Grammar / Fragment')).toBe(true);
    expect(types.has('Tense / Consistency')).toBe(true);
    expect(types.has('Clarity & Conciseness')).toBe(true);
  });

  it('enforces LinkedIn-style dynamic skills-in-experience verification and seniority matching on non-Python JDs', () => {
    const skillsDumped = parseResumeText(
      `SAMIR KHAN
samir@example.com | +1 555 909 1122
SUMMARY
Entry-level intern exploring frontend UI templates.
TECHNICAL SKILLS
Frontend: React, TypeScript, Next.js, GraphQL
INTERNSHIP EXPERIENCE
Web Intern | Startup Studio | Jan 2026 – Apr 2026
• Built basic static HTML pages and CSS styling templates.
EDUCATION
Bachelor of Technology in Computer Science | 2022 – 2026`
    );
    const seniorFrontendJd = parseJobDescription(
      `Job Title: Senior Frontend Engineer
Required: React, TypeScript, Next.js, GraphQL
Responsibilities: architect accessible web applications and collaborate with a team
Education: Bachelor's degree in Computer Science`
    );
    const report = evaluateResumeWithRubricV1(skillsDumped, seniorFrontendJd, '2026-12-23T00:00:00.000Z');
    const kwCat = report.categories.find((c) => c.id === 'keywords');
    const expCat = report.categories.find((c) => c.id === 'experience');
    const roleCat = report.categories.find((c) => c.id === 'role_alignment');

    // Skills-only required terms must be capped at partial credit and penalized in Experience
    expect(report.partialKeywords.length).toBeGreaterThanOrEqual(4);
    expect(kwCat!.earnedPoints).toBeLessThan(20);
    expect(expCat!.deductions.some((d) => /listed only in Skills/i.test(d.reason))).toBe(true);
    // Senior JD vs Entry-level/Intern profile triggers seniority gap deduction
    expect(roleCat!.deductions.some((d) => /Seniority gap/i.test(d.reason))).toBe(true);
  });
});
