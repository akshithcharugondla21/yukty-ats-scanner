import type { JdRequirement, KeywordMatchResult, ParsedJobDescription, ParsedResume } from '@/lib/types';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildBoundaryRegex(term: string): RegExp {
  const escaped = escapeRegex(term.trim());
  // Handle punctuation-containing tech names (e.g., CI/CD, Next.js, C++, C#) cleanly
  return new RegExp(`(?<![a-z0-9+#.])${escaped}(?![a-z0-9+#.])`, 'i');
}

function containsTermSafely(haystack: string, candidates: string[], excludeTerms: string[] = []): boolean {
  // Strip explicit excluded terms before checking to prevent false positives
  // e.g. Java must never match JavaScript; SQL must never match NoSQL; AWS must never match Azure
  let sanitized = haystack;
  for (const ex of excludeTerms) {
    if (!ex.trim()) continue;
    const exRe = buildBoundaryRegex(ex);
    sanitized = sanitized.replace(new RegExp(exRe.source, 'gi'), ' ');
  }

  return candidates.some((cand) => {
    const c = cand.trim();
    if (!c) return false;
    return buildBoundaryRegex(c).test(sanitized);
  });
}

export function matchRequirementsToResume(
  resume: ParsedResume,
  jd: ParsedJobDescription
): KeywordMatchResult[] {
  const enabledReqs = jd.requirements.filter((r) => r.enabled);
  const results: KeywordMatchResult[] = [];

  for (const req of enabledReqs) {
    results.push(evaluateSingleRequirement(resume, req));
  }

  return results;
}

function evaluateSingleRequirement(
  resume: ParsedResume,
  req: JdRequirement
): KeywordMatchResult {
  const candidates = Array.from(new Set([req.term, ...req.aliases]));
  const excludeTerms = req.excludeTerms ?? [];

  const evidenceSnippets: string[] = [];
  const matchedLocations = new Set<string>();
  let matchedInExperienceOrProjects = false;
  let matchedInSummaryOrEducation = false;
  let matchedInSkills = false;
  let matchedInCerts = false;
  let skillsOnlyFundamentals = false;

  for (const sec of resume.sections) {
    for (const line of sec.lines) {
      if (containsTermSafely(line, candidates, excludeTerms)) {
        if (evidenceSnippets.length < 3 && !evidenceSnippets.includes(line)) {
          evidenceSnippets.push(line);
        }
        matchedLocations.add(`${sec.heading} (Page ${sec.pageStart})`);
        if (sec.type === 'experience' || sec.type === 'internship' || sec.type === 'projects') {
          matchedInExperienceOrProjects = true;
        } else if (sec.type === 'summary' || sec.type === 'education') {
          matchedInSummaryOrEducation = true;
        } else if (sec.type === 'skills') {
          matchedInSkills = true;
          if (/fundamentals|basics|exposure/i.test(line)) {
            skillsOnlyFundamentals = true;
          }
        } else if (sec.type === 'certifications') {
          matchedInCerts = true;
        }
      }
    }
  }

  // Fallback check on top-level lines outside sections (e.g. header)
  if (matchedLocations.size === 0) {
    for (const line of resume.lines) {
      if (containsTermSafely(line.text, candidates, excludeTerms)) {
        evidenceSnippets.push(line.text);
        matchedLocations.add(`Page ${line.page}`);
      }
    }
  }

  // Special semantic & strict evidence rules:
  // 1) "collaborate with a team": saying "Git and GitHub for ... collaboration" without mentioning team/developers/code reviews is only partial evidence!
  if (req.term.toLowerCase() === 'collaborate with a team') {
    const strongTeamEvidence = resume.lines.some((l) =>
      /\b(collaborat(?:ed|ing)\s+with\s+(?:developers|engineers|teammates|a\s+team|cross-functional)|code\s+reviews|team\s+members|agile\s+team|scrum\s+team|paired\s+with)\b/i.test(
        l.text
      )
    );
    const indirectCollabMention = resume.lines.find((l) =>
      /\b(collaboration|team|pull\s+requests)\b/i.test(l.text)
    );

    if (strongTeamEvidence) {
      const strongLine = resume.lines.find((l) =>
        /\b(collaborat(?:ed|ing)\s+with\s+(?:developers|engineers|teammates|a\s+team)|code\s+reviews)\b/i.test(
          l.text
        )
      );
      return {
        requirementId: req.id,
        term: req.term,
        category: req.category,
        weight: req.weight,
        status: 'Found',
        creditMultiplier: 1,
        earnedWeight: req.weight,
        evidenceSnippets: strongLine ? [strongLine.text] : evidenceSnippets,
        matchedLocations: Array.from(matchedLocations),
        jdRequirementContext: req.sourceText,
        explanation: 'Explicitly evidenced through developer collaboration / code reviews.',
      };
    }

    if (indirectCollabMention) {
      return {
        requirementId: req.id,
        term: req.term,
        category: req.category,
        weight: req.weight,
        status: 'Partial evidence',
        creditMultiplier: 0.5,
        earnedWeight: req.weight * 0.5,
        evidenceSnippets: [indirectCollabMention.text],
        matchedLocations: Array.from(matchedLocations),
        jdRequirementContext: req.sourceText,
        explanation:
          'Mentions "collaboration" only in the context of Git/GitHub tooling; no explicit evidence of team delivery, code reviews, or working with teammates (capped at 0.5× credit).',
      };
    }
  }

  // 2) Full vs Partial vs Not Found
  if (matchedLocations.size === 0) {
    return {
      requirementId: req.id,
      term: req.term,
      category: req.category,
      weight: req.weight,
      status: 'Not found',
      creditMultiplier: 0,
      earnedWeight: 0,
      evidenceSnippets: [],
      matchedLocations: [],
      jdRequirementContext: req.sourceText,
      explanation: `Not found in extracted resume text (distinguished from confirming absence of underlying knowledge).`,
    };
  }

  const hasPracticalOrMultiSectionEvidence =
    matchedInExperienceOrProjects || matchedInSummaryOrEducation || matchedInCerts;

  // If a required hard skill ONLY appears in Skills without any summary/experience/project/coursework/cert proof,
  // apply strict partial credit (0.5x if labeled fundamentals/basics, 0.75x if unsubstantiated listing).
  if (req.category === 'required_skill' && matchedInSkills && !hasPracticalOrMultiSectionEvidence) {
    const multiplier = skillsOnlyFundamentals ? 0.5 : 0.75;
    return {
      requirementId: req.id,
      term: req.term,
      category: req.category,
      weight: req.weight,
      status: 'Partial evidence',
      creditMultiplier: multiplier,
      earnedWeight: Math.round(req.weight * multiplier * 100) / 100,
      evidenceSnippets,
      matchedLocations: Array.from(matchedLocations),
      jdRequirementContext: req.sourceText,
      explanation: skillsOnlyFundamentals
        ? 'Listed only as "fundamentals" in Skills without supporting project, internship, or coursework evidence (capped at 0.5× partial credit).'
        : 'Listed only in Skills section without applied demonstration in Experience, Projects, or Coursework (capped at 0.75× credit).',
    };
  }

  const skillsOnlyNote =
    matchedInSkills && !hasPracticalOrMultiSectionEvidence
      ? 'Matched in Skills section ("fundamentals"); consider adding applied project or internship evidence.'
      : `Explicitly evidenced in ${Array.from(matchedLocations).join(', ')}.`;

  return {
    requirementId: req.id,
    term: req.term,
    category: req.category,
    weight: req.weight,
    status: 'Found',
    creditMultiplier: 1,
    earnedWeight: req.weight,
    evidenceSnippets,
    matchedLocations: Array.from(matchedLocations),
    jdRequirementContext: req.sourceText,
    explanation: skillsOnlyNote,
  };
}
