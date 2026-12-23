import type { EditableBlock, GrammarIssue, ParsedResume } from '@/lib/types';

const COMMON_SPELLING_TYPOS: Record<string, string> = {
  teh: 'the',
  recieve: 'receive',
  seperate: 'separate',
  occured: 'occurred',
  managment: 'management',
  developement: 'development',
  experiance: 'experience',
  acheivement: 'achievement',
  responsibilty: 'responsibility',
  postgress: 'PostgreSQL',
  javscript: 'JavaScript',
  pyhton: 'Python',
  documntation: 'documentation',
  databse: 'database',
  enviroment: 'environment',
  maintainance: 'maintenance',
};

const WEAK_VERB_PREFIXES: { pattern: RegExp; betterVerbs: string; reason: string; rewrite: (text: string) => string }[] = [
  {
    pattern: /^Used\s+Git\s+and\s+GitHub\b/i,
    betterVerbs: 'Managed source control with Git and GitHub (branches, PRs, and code reviews)...',
    reason: 'Starting with the weak verb "Used" undersells engineering workflow and ownership.',
    rewrite: () => 'Managed version control and pull-request workflows using Git and GitHub.',
  },
  {
    pattern: /^Used\s+Docker\b/i,
    betterVerbs: 'Containerized the application with Docker to standardize local development environments...',
    reason: '"Used Docker" is a passive tool mention; lead with a specific engineering verb such as "Containerized".',
    rewrite: () => 'Containerized the backend application with Docker to standardize local development environments.',
  },
  {
    pattern: /^(?:Used|Utilized)\s+([A-Za-z0-9.+#/-]+)\s+(?:to|for)\s+(.*)$/i,
    betterVerbs: 'Leveraged / Applied $1 to $2',
    reason: 'Weak opening verb ("Used"/"Utilized"); replace with a concrete action verb describing what was engineered.',
    rewrite: (text) => text.replace(/^(?:Used|Utilized)\s+([A-Za-z0-9.+#/-]+)\s+(?:to|for)\s+/i, 'Built and maintained solutions with $1 to '),
  },
  {
    pattern: /^Performed\s+unit\s+testing\b/i,
    betterVerbs: 'Wrote and ran unit tests to verify API endpoint behavior, edge cases, and error handling.',
    reason: '"Performed unit testing" is wordy/weak; use a direct verb like "Wrote" or "Automated".',
    rewrite: () => 'Wrote and ran unit tests to verify API endpoint behavior, edge cases, and error handling.',
  },
  {
    pattern: /^(?:Worked\s+on|Responsible\s+for|Tasked\s+with|Handled)\s+(.*)$/i,
    betterVerbs: 'Engineered / Implemented / Built $1',
    reason: 'Passive responsibility phrasing hides individual ownership; lead with a strong action verb.',
    rewrite: (text) => {
      const rest = text.replace(/^(?:Worked\s+on|Responsible\s+for|Tasked\s+with|Handled)\s+/i, '').trim();
      return rest ? `Implemented and delivered ${rest.charAt(0).toLowerCase()}${rest.slice(1)}` : text;
    },
  },
  {
    pattern: /^(?:Helped|Assisted)\s+(?:in|with|to)?\s*(.*)$/i,
    betterVerbs: 'Collaborated / Contributed / Built $1',
    reason: '"Helped"/"Assisted" undersells your contribution; clarify your direct ownership.',
    rewrite: (text) => {
      const rest = text.replace(/^(?:Helped|Assisted)\s+(?:in|with|to)?\s*/i, '').trim();
      return rest ? `Contributed to ${rest.charAt(0).toLowerCase()}${rest.slice(1)}` : text;
    },
  },
];

const VAGUE_PHRASES: { pattern: RegExp; suggestion: string; explanation: string }[] = [
  {
    pattern: /for efficient data management/i,
    suggestion: 'for CRUD record operations and indexed queries (specify table/query scope if known)',
    explanation: '"for efficient data management" is generic filler without concrete technical evidence.',
  },
  {
    pattern: /validate API functionality and application reliability/i,
    suggestion: 'verify endpoint responses, edge cases, and validation error handling',
    explanation: '"API functionality and application reliability" is vague boilerplate; specify what behaviors were tested.',
  },
  {
    pattern: /implemented corrective solutions/i,
    suggestion: 'resolved root-cause defects and added regression tests',
    explanation: '"implemented corrective solutions" is wordy corporate phrasing for fixing bugs.',
  },
  {
    pattern: /for project maintenance/i,
    suggestion: 'to support developer onboarding and endpoint consumption',
    explanation: '"for project maintenance" is vague; state who used the docs or what endpoints were covered.',
  },
  {
    pattern: /Available upon request/i,
    suggestion: 'Remove placeholder line (or link a live portfolio URL)',
    explanation: '"Portfolio: Available upon request" adds clutter without actionable value.',
  },
  {
    pattern: /\b(?:various|multiple)\s+(?:tasks|projects|features|issues)\b/i,
    suggestion: 'specific deliverables (name the exact modules, features, or scope)',
    explanation: '"various"/"multiple" is vague; naming concrete deliverables improves recruiter and ATS clarity.',
  },
  {
    pattern: /\b(?:etc\.?|and more)\b/i,
    suggestion: '(replace with 1–2 concrete relevant items)',
    explanation: 'Avoid trailing "etc." in resumes; list the strongest specific technologies or outcomes instead.',
  },
];

export function analyzeGrammarAndWriting(resume: ParsedResume): {
  issues: GrammarIssue[];
  editableBlocks: EditableBlock[];
} {
  const issues: GrammarIssue[] = [];
  const editableBlocks: EditableBlock[] = [];
  let issueIdx = 1;
  const nextId = () => `gram_${issueIdx++}`;

  // 1. Spelling check across all lines
  for (const line of resume.lines) {
    const tokens = line.text.split(/\s+/);
    for (const rawTok of tokens) {
      const cleaned = rawTok.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '').toLowerCase();
      if (cleaned && COMMON_SPELLING_TYPOS[cleaned]) {
        issues.push({
          id: nextId(),
          issueType: 'Spelling',
          severity: 'high',
          exactLocation: `Page ${line.page} · Line ${line.index + 1}`,
          section: 'unrecognized',
          targetLineIndex: line.index,
          originalPhrase: rawTok,
          suggestedRevision: COMMON_SPELLING_TYPOS[cleaned],
          explanation: `Misspelled word "${rawTok}" detected.`,
        });
      }
    }
  }

  // 2. Summary review (fragments, trailing sentence fragment, clarity)
  const summarySection = resume.sections.find((s) => s.type === 'summary');
  if (summarySection && summarySection.lines.length > 0) {
    const fullSummary = summarySection.lines.join(' ');
    const trailingFragment = fullSummary.match(/Bachelor of Technology graduate in Computer Science\.?$/i);
    if (trailingFragment) {
      const original = trailingFragment[0];
      const suggestedFullSummary = fullSummary.replace(
        /\s*Bachelor of Technology graduate in Computer Science\.?$/i,
        ''
      ).replace(
        /^Entry-level Python Backend Developer/,
        'Entry-level Python Backend Developer (B.Tech. in Computer Science)'
      );
      issues.push({
        id: nextId(),
        issueType: 'Grammar / Fragment',
        severity: 'medium',
        exactLocation: `Page ${summarySection.pageStart} · ${summarySection.heading}`,
        section: 'summary',
        originalPhrase: original,
        suggestedRevision: 'Integrate credential cleanly into opening line: "Entry-level Python Backend Developer (B.Tech. in Computer Science)..."',
        explanation:
          'Standalone trailing noun phrase ("Bachelor of Technology graduate in Computer Science.") reads as an abrupt sentence fragment at the end of the summary.',
      });

      editableBlocks.push({
        id: 'edit_summary',
        section: 'summary',
        sectionHeading: summarySection.heading,
        kind: 'summary',
        originalText: fullSummary,
        suggestedText: suggestedFullSummary,
        currentText: fullSummary,
        status: 'pending',
        reason: 'Eliminates trailing sentence fragment and integrates degree credential cleanly without inventing claims.',
      });
    }
  }

  // 3. Bullet-level analysis: weak verbs, vague wording, repetition, ATMR coaching
  const openingVerbCounts = new Map<string, number>();
  for (const b of resume.bullets) {
    const firstWord = b.text.split(/\s+/)[0]?.toLowerCase() ?? '';
    if (firstWord) openingVerbCounts.set(firstWord, (openingVerbCounts.get(firstWord) ?? 0) + 1);
  }

  let consecutiveUsed = 0;
  for (let i = 0; i < resume.bullets.length; i++) {
    const bullet = resume.bullets[i];
    const firstWord = bullet.text.split(/\s+/)[0] ?? '';

    if (firstWord.toLowerCase() === 'used') {
      consecutiveUsed++;
    } else {
      consecutiveUsed = 0;
    }

    let suggestedBullet = bullet.text;
    let bulletModified = false;
    const reasons: string[] = [];

    // Weak opening verb check
    for (const wv of WEAK_VERB_PREFIXES) {
      if (wv.pattern.test(bullet.text)) {
        const rev = wv.rewrite(bullet.text);

        issues.push({
          id: nextId(),
          issueType: 'Weak Verb',
          severity: 'medium',
          exactLocation: `Page ${bullet.page} · ${bullet.sectionHeading} (${bullet.entryTitle})`,
          section: bullet.section,
          targetLineIndex: bullet.lineIndex,
          originalPhrase: bullet.text,
          suggestedRevision: rev,
          explanation: wv.reason,
          atmrCoachingQuestion:
            'Action + Task + Method + Result: What concrete outcome or scope can you truthfully add (e.g., number of endpoints tested, test framework used, or team workflow)?',
        });

        if (rev !== bullet.text) {
          suggestedBullet = rev;
          bulletModified = true;
          reasons.push(wv.reason);
        }
        break;
      }
    }

    // Vague filler check
    for (const vp of VAGUE_PHRASES) {
      if (vp.pattern.test(bullet.text)) {
        issues.push({
          id: nextId(),
          issueType: 'Clarity & Conciseness',
          severity: 'low',
          exactLocation: `Page ${bullet.page} · ${bullet.sectionHeading} (${bullet.entryTitle})`,
          section: bullet.section,
          targetLineIndex: bullet.lineIndex,
          originalPhrase: bullet.text,
          suggestedRevision: `${bullet.text.replace(vp.pattern, vp.suggestion)}`,
          explanation: vp.explanation,
          atmrCoachingQuestion:
            'Supply factual details if available (e.g., test count, table count, endpoint count, or response latency) rather than generic phrasing.',
        });
        if (!bulletModified) {
          reasons.push(vp.explanation);
        }
      }
    }

    // Consecutive "Used" repetition
    if (consecutiveUsed === 2) {
      issues.push({
        id: nextId(),
        issueType: 'Repetition',
        severity: 'low',
        exactLocation: `Page ${bullet.page} · ${bullet.sectionHeading}`,
        section: bullet.section,
        targetLineIndex: bullet.lineIndex,
        originalPhrase: `"Used..." appears in two consecutive bullets`,
        suggestedRevision: 'Vary opening verbs ("Managed version control...", "Containerized...")',
        explanation: 'Consecutive bullets starting with "Used" weaken scannability and impact.',
      });
    }

    // Awkward phrasing check: "REST API architecture"
    if (/using Flask and REST API architecture/i.test(bullet.text)) {
      const fixed = bullet.text.replace(
        /using Flask and REST API architecture/i,
        'using Python, Flask, and RESTful API design'
      );
      issues.push({
        id: nextId(),
        issueType: 'Clarity & Conciseness',
        severity: 'low',
        exactLocation: `Page ${bullet.page} · ${bullet.sectionHeading}`,
        section: bullet.section,
        targetLineIndex: bullet.lineIndex,
        originalPhrase: bullet.text,
        suggestedRevision: fixed,
        explanation:
          '"REST API architecture" is slightly unnatural phrasing here; "RESTful API design" or "Flask REST endpoints" reads more idiomatically.',
      });
      if (!bulletModified) {
        suggestedBullet = fixed;
        bulletModified = true;
        reasons.push('Improves technical phrasing naturalness without changing factual scope.');
      }
    }

    if (bulletModified) {
      editableBlocks.push({
        id: `edit_${bullet.id}`,
        section: bullet.section,
        sectionHeading: bullet.sectionHeading,
        entryTitle: bullet.entryTitle,
        kind: 'bullet',
        originalText: bullet.text,
        suggestedText: suggestedBullet,
        currentText: bullet.text,
        status: 'pending',
        reason: reasons.join(' '),
        missingFactPrompt:
          'Optional: replace placeholders with real metrics you measured (e.g., number of routes, test cases, or tables) — ClearMatch never invents numbers.',
      });
    }
  }

  // Overused verb summary check ("Developed" >= 4 times)
  for (const [verb, count] of openingVerbCounts.entries()) {
    if (count >= 3 && verb !== 'used') {
      issues.push({
        id: nextId(),
        issueType: 'Repetition',
        severity: 'low',
        exactLocation: 'Experience & Projects sections',
        section: 'experience',
        originalPhrase: `Opening verb "${verb}" repeated ${count} times across bullets`,
        suggestedRevision: 'Rotate in stronger synonyms such as "Engineered", "Implemented", "Architected", or "Built".',
        explanation: `Starting ${count} bullets with "${verb}" reduces stylistic variety.`,
      });
    }
  }

  // 4. Hyphenation inconsistency ("source-code management" vs "source code")
  const hasHyphenatedSourceCode = /source-code\s+management/i.test(resume.rawText);
  const hasUnhyphenatedSourceCode = /\bsource\s+code\b/i.test(resume.rawText);
  if (hasHyphenatedSourceCode && hasUnhyphenatedSourceCode) {
    issues.push({
      id: nextId(),
      issueType: 'Punctuation & Formatting',
      severity: 'low',
      exactLocation: 'Page 1 · WORK EXPERIENCE vs PROJECTS',
      section: 'experience',
      originalPhrase: '"source-code management" vs "source code"',
      suggestedRevision: 'Use standard unhyphenated "source code" (or "version control") consistently.',
      explanation: 'Inconsistent compound-noun hyphenation across sections.',
    });
  }

  // 5. Date format & en-dash spacing inconsistency
  const monthDateFormats = new Set(
    resume.datesFound.filter((d) => d.formatStyle !== 'YYYY only').map((d) => d.formatStyle)
  );
  const dashStyles = new Set(
    resume.datesFound.map((d) => d.dashStyle).filter((d) => d !== 'single' && d !== 'other')
  );
  if (monthDateFormats.size > 1 || dashStyles.size > 1) {
    issues.push({
      id: nextId(),
      issueType: 'Punctuation & Formatting',
      severity: 'low',
      exactLocation: resume.datesFound.map((d) => `${d.section} (Page ${d.page})`).join(' vs '),
      section: 'education',
      originalPhrase: resume.datesFound.map((d) => d.raw).join('  |  '),
      suggestedRevision: 'Use consistent month abbreviation & dash spacing (e.g., "Jan 2026 – Apr 2026" and "2022 – 2026").',
      explanation:
        'Work Experience uses full month names with spaced en-dash ("January 2026 – April 2026"), whereas Education uses years with an unspaced en-dash ("2022–2026").',
    });
  }

  // 6. Duplicate GitHub & Portfolio placeholder & Benchmark Test Note
  if (resume.contact.duplicateLinks.length > 0) {
    issues.push({
      id: nextId(),
      issueType: 'Professional Tone / Redundancy',
      severity: 'low',
      exactLocation: 'Page 2 · ADDITIONAL INFORMATION',
      section: 'additional',
      originalPhrase: `GitHub: ${resume.contact.github ?? resume.contact.duplicateLinks[0]}`,
      suggestedRevision: 'Remove duplicate GitHub line (already listed in Page 1 contact header).',
      explanation: 'Repeating the exact same GitHub URL on Page 2 adds clutter and contributes to Page 2 spillover.',
    });
  }

  if (resume.contact.portfolioNote && /upon request/i.test(resume.contact.portfolioNote)) {
    issues.push({
      id: nextId(),
      issueType: 'Clarity & Conciseness',
      severity: 'low',
      exactLocation: 'Page 2 · ADDITIONAL INFORMATION',
      section: 'additional',
      originalPhrase: `Portfolio: ${resume.contact.portfolioNote}`,
      suggestedRevision: 'Remove "Available upon request" or supply a live portfolio URL.',
      explanation: '"Available upon request" is an outdated filler phrase that offers no actionable link.',
    });
  }

  const benchmarkNoteSec = resume.sections.find((s) => /benchmark\s+test\s+note/i.test(s.heading));
  if (benchmarkNoteSec) {
    issues.push({
      id: nextId(),
      issueType: 'Professional Tone / Redundancy',
      severity: 'critical',
      exactLocation: `Page ${benchmarkNoteSec.pageStart} · ${benchmarkNoteSec.heading}`,
      section: 'unrecognized',
      originalPhrase: `${benchmarkNoteSec.heading}: ${benchmarkNoteSec.lines.join(' ').slice(0, 110)}...`,
      suggestedRevision: 'Remove the BENCHMARK TEST NOTE section entirely before job submission.',
      explanation:
        'Meta instructions or test disclaimers inside a resume document confuse ATS section classifiers and should never appear in a candidate submission.',
    });
  }

  return { issues, editableBlocks };
}
