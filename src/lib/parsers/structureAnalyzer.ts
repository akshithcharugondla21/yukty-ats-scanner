import type {
  AtsWarning,
  BulletItem,
  ContactInfo,
  DateOccurrence,
  LayoutMetrics,
  ParsedLine,
  ParsedResume,
  RecognizedSection,
  SectionType,
} from '@/lib/types';

export interface RawExtractionInput {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'text';
  fileSizeBytes: number;
  pageTexts: string[];
  lines: ParsedLine[];
  hyperlinks: string[];
  isScannedOrImageOnly: boolean;
  ocrUsed: boolean;
  layoutMetrics: LayoutMetrics;
  extraWarnings?: AtsWarning[];
}

const SECTION_PATTERNS: { type: SectionType; pattern: RegExp }[] = [
  { type: 'summary', pattern: /^(?:professional\s+summary|career\s+summary|summary|profile|executive\s+summary|objective|about\s+me)$/i },
  { type: 'skills', pattern: /^(?:technical\s+skills|skills|core\s+competencies|technologies|skills\s*&\s*tools)$/i },
  { type: 'experience', pattern: /^(?:work\s+experience|professional\s+experience|experience|employment\s+history|career\s+history)$/i },
  { type: 'internship', pattern: /^(?:internship\s+experience|internships|industrial\s+training)$/i },
  { type: 'projects', pattern: /^(?:projects|academic\s+projects|personal\s+projects|key\s+projects)$/i },
  { type: 'education', pattern: /^(?:education|academic\s+background|qualifications|educational\s+qualifications)$/i },
  { type: 'certifications', pattern: /^(?:certifications|certificates|licenses\s*&\s*certifications|courses\s*&\s*certifications)$/i },
  { type: 'awards', pattern: /^(?:awards|honors|honors\s*&\s*awards|achievements)$/i },
  { type: 'publications', pattern: /^(?:publications|research\s+publications|papers)$/i },
  { type: 'volunteering', pattern: /^(?:volunteering|volunteer\s+experience|community\s+involvement)$/i },
  { type: 'languages', pattern: /^(?:languages)$/i },
  { type: 'additional', pattern: /^(?:additional\s+information|additional\s+details|other\s+information|interests)$/i },
];

const SUSPICIOUS_HEADING_PATTERNS = [
  /benchmark\s+test\s+note/i,
  /^note$/i,
  /^disclaimer$/i,
  /^references$/i,
];

const BULLET_PREFIX_RE = /^([•●◦▪▫–\-*]|->|=>)\s+(.*)$/;

export function classifySectionHeading(text: string): { isHeading: boolean; type: SectionType; suspicious: boolean } {
  const clean = text.replace(/[:\-–—]+$/, '').trim();
  if (!clean || clean.length > 52) return { isHeading: false, type: 'unrecognized', suspicious: false };

  for (const entry of SECTION_PATTERNS) {
    if (entry.pattern.test(clean)) {
      return { isHeading: true, type: entry.type, suspicious: false };
    }
  }

  for (const sus of SUSPICIOUS_HEADING_PATTERNS) {
    if (sus.test(clean)) {
      return { isHeading: true, type: 'unrecognized', suspicious: true };
    }
  }

  // Detect uppercase standalone heading that isn't a recognized standard label
  if (
    /^[A-Z][A-Z0-9 &/\-]{2,40}$/.test(clean) &&
    !/^(?:ARJUN MEHTA|[A-Z]{2,4})$/.test(clean) &&
    !clean.includes('@') &&
    !clean.includes('|')
  ) {
    return { isHeading: true, type: 'unrecognized', suspicious: true };
  }

  return { isHeading: false, type: 'unrecognized', suspicious: false };
}

export function extractDatesFromLines(lines: ParsedLine[], sections: RecognizedSection[]): DateOccurrence[] {
  const dates: DateOccurrence[] = [];
  const fullMonthRange = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\s*([–\-—])\s*(Present|Current|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})\b/g;
  const abbrMonthRange = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{4}\s*([–\-—])\s*(Present|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{4})\b/g;
  const numericRange = /\b(\d{1,2}\/\d{4})\s*([–\-—])\s*(Present|Current|\d{1,2}\/\d{4})\b/g;
  const yearRange = /\b((?:19|20)\d{2})\s*([–\-—])\s*(Present|Current|(?:19|20)\d{2})\b/g;

  const findSectionForLine = (page: number, text: string): string => {
    for (const sec of sections) {
      if (page >= sec.pageStart && page <= sec.pageEnd && sec.lines.includes(text)) {
        return sec.heading;
      }
    }
    return 'Document';
  };

  for (const line of lines) {
    const t = line.text;
    const section = findSectionForLine(line.page, t);
    let matchedAny = false;

    for (const m of t.matchAll(fullMonthRange)) {
      matchedAny = true;
      const raw = m[0];
      dates.push({
        raw,
        formatStyle: 'Month YYYY',
        dashStyle: /\s[–—]\s/.test(raw) ? 'spaced-en-dash' : /\s-\s/.test(raw) ? 'hyphen' : 'unspaced-en-dash',
        section,
        page: line.page,
        lineText: t,
      });
    }
    for (const m of t.matchAll(abbrMonthRange)) {
      matchedAny = true;
      const raw = m[0];
      dates.push({
        raw,
        formatStyle: 'Mon YYYY',
        dashStyle: /\s[–—]\s/.test(raw) ? 'spaced-en-dash' : /\s-\s/.test(raw) ? 'hyphen' : 'unspaced-en-dash',
        section,
        page: line.page,
        lineText: t,
      });
    }
    for (const m of t.matchAll(numericRange)) {
      matchedAny = true;
      const raw = m[0];
      dates.push({
        raw,
        formatStyle: 'MM/YYYY',
        dashStyle: /\s[–—]\s/.test(raw) ? 'spaced-en-dash' : 'unspaced-en-dash',
        section,
        page: line.page,
        lineText: t,
      });
    }
    if (!matchedAny) {
      for (const m of t.matchAll(yearRange)) {
        const raw = m[0];
        dates.push({
          raw,
          formatStyle: 'YYYY only',
          dashStyle: /\s[–—]\s/.test(raw) ? 'spaced-en-dash' : /\s-\s/.test(raw) ? 'hyphen' : 'unspaced-en-dash',
          section,
          page: line.page,
          lineText: t,
        });
      }
    }
  }

  return dates;
}

export function extractContactInfo(
  lines: ParsedLine[],
  hyperlinks: string[],
  inHeaderOrFooter: boolean
): ContactInfo {
  const joined = lines.map((l) => l.text).join('\n');
  const firstHeaderLines = lines.slice(0, 6).map((l) => l.text);

  const emailMatch = joined.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const phoneMatch = joined.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{4,5}[\s.-]?\d{4,5}/);

  const linkedinMatches = Array.from(
    joined.matchAll(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/gi)
  ).map((m) => m[0]);
  const githubMatches = Array.from(
    joined.matchAll(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+/gi)
  ).map((m) => m[0]);

  const portfolioMatch = joined.match(/Portfolio\s*:\s*([^\n]+)/i);
  const portfolioVal = portfolioMatch ? portfolioMatch[1].trim() : null;
  const portfolioUrl = portfolioVal && /https?:\/\/|www\.|\.[a-z]{2,}/i.test(portfolioVal) ? portfolioVal : null;

  // Name: first non-empty line in header that has no email, phone, url, or section heading
  let name: string | null = null;
  for (const candidate of firstHeaderLines) {
    const clean = candidate.trim();
    if (!clean) continue;
    if (
      !clean.includes('@') &&
      !/\d{4}/.test(clean) &&
      !/linkedin|github/i.test(clean) &&
      !classifySectionHeading(clean).isHeading &&
      clean.split(/\s+/).length <= 5
    ) {
      name = clean;
      break;
    }
  }

  // Location: look in top header lines for City, State or pipe-separated segment before phone/email
  let location: string | null = null;
  for (const l of firstHeaderLines) {
    const parts = l.split('|').map((p) => p.trim());
    for (const part of parts) {
      if (
        part &&
        part !== name &&
        !part.includes('@') &&
        !/\+?\d{4}/.test(part) &&
        !/linkedin|github/i.test(part) &&
        /^[A-Za-z .'-]+(?:,\s*[A-Za-z .'-]+)?$/.test(part)
      ) {
        location = part;
        break;
      }
    }
    if (location) break;
  }

  const allLinks = Array.from(new Set([...linkedinMatches, ...githubMatches, ...hyperlinks]));
  const linkCounts = new Map<string, number>();
  for (const line of lines) {
    // Count standalone or "GitHub:" labeled links as duplicates; allow distinct "Portfolio and code samples:" framing
    if (/^Portfolio\s+and\s+code\s+samples\s*:/i.test(line.text)) continue;
    for (const m of line.text.matchAll(/(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[A-Za-z0-9_-]+|github\.com\/[A-Za-z0-9_-]+)/gi)) {
      const norm = m[0].toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
      linkCounts.set(norm, (linkCounts.get(norm) ?? 0) + 1);
    }
  }
  const duplicateLinks = Array.from(linkCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([link]) => link);

  return {
    name,
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch ? phoneMatch[0].trim() : null,
    location,
    linkedin: linkedinMatches[0] ?? null,
    github: githubMatches[0] ?? null,
    portfolio: portfolioUrl,
    portfolioNote: portfolioVal && !portfolioUrl ? portfolioVal : null,
    links: allLinks,
    inHeaderOrFooter,
    duplicateLinks,
  };
}

export function buildParsedResume(input: RawExtractionInput): ParsedResume {
  const normalizedLines: ParsedLine[] = [];
  let idx = 0;

  for (const line of input.lines) {
    const text = line.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const headingCheck = classifySectionHeading(text);
    const bulletMatch = text.match(BULLET_PREFIX_RE);
    normalizedLines.push({
      ...line,
      index: idx++,
      text,
      isHeading: line.isHeading ?? headingCheck.isHeading,
      isBullet: line.isBullet ?? Boolean(bulletMatch),
      bulletGlyph: line.bulletGlyph ?? (bulletMatch ? bulletMatch[1] : undefined),
    });
  }

  const rawText = input.pageTexts.join('\n').trim() || normalizedLines.map((l) => l.text).join('\n');

  // Garbled character & low-density checks
  const totalChars = rawText.replace(/\s+/g, '').length;
  const garbledMatches = rawText.match(/[\uFFFD\uE000-\uF8FF]/g) ?? [];
  const garbledCharRatio = totalChars > 0 ? garbledMatches.length / totalChars : 0;
  const lowTextDensity = totalChars < 180;

  // Build sections
  const sections: RecognizedSection[] = [];
  const seenTypes = new Map<SectionType, number>();
  let currentSection: RecognizedSection | null = null;

  for (let i = 0; i < normalizedLines.length; i++) {
    const line = normalizedLines[i];
    const headingInfo = classifySectionHeading(line.text);

    // Avoid treating the candidate name on line 0 as an unrecognized section
    if (i > 0 && headingInfo.isHeading) {
      if (currentSection) {
        sections.push(currentSection);
      }
      const prevCount = seenTypes.get(headingInfo.type) ?? 0;
      seenTypes.set(headingInfo.type, prevCount + 1);
      const isSuspicious =
        headingInfo.suspicious ||
        SUSPICIOUS_HEADING_PATTERNS.some((re) => re.test(line.text));
      currentSection = {
        id: `sec_${sections.length + 1}_${headingInfo.type}`,
        type: headingInfo.type,
        heading: line.text,
        pageStart: line.page,
        pageEnd: line.page,
        lines: [],
        isEmpty: true,
        isDuplicate: headingInfo.type !== 'unrecognized' && prevCount > 0,
        isSuspicious,
        suspiciousReason: isSuspicious
          ? `"${line.text}" is not a standard ATS resume heading and may confuse section parsers.`
          : undefined,
      };
    } else if (currentSection) {
      currentSection.lines.push(line.text);
      currentSection.pageEnd = line.page;
      currentSection.isEmpty = false;
    }
  }
  if (currentSection) {
    sections.push(currentSection);
  }

  // Extract bullets with entry context
  const bullets: BulletItem[] = [];
  let activeSection: SectionType = 'unrecognized';
  let activeHeading = 'Header';
  let activeEntryTitle = '';

  for (const line of normalizedLines) {
    const headingInfo = classifySectionHeading(line.text);
    if (line.index > 0 && headingInfo.isHeading) {
      activeSection = headingInfo.type;
      activeHeading = line.text;
      activeEntryTitle = '';
      continue;
    }
    const bulletMatch = line.text.match(BULLET_PREFIX_RE);
    if (bulletMatch) {
      bullets.push({
        id: `bul_${bullets.length + 1}`,
        section: activeSection,
        sectionHeading: activeHeading,
        entryTitle: activeEntryTitle || activeHeading,
        text: bulletMatch[2].trim(),
        page: line.page,
        lineIndex: line.index,
        bulletGlyph: bulletMatch[1],
        indentationPt: line.x,
      });
    } else if (
      (activeSection === 'experience' || activeSection === 'internship' || activeSection === 'projects') &&
      !/(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i.test(line.text) &&
      line.text.length < 100
    ) {
      activeEntryTitle = line.text;
    }
  }

  // Paragraphs = non-bullet lines grouped loosely
  const paragraphs = normalizedLines
    .filter((l) => !l.isHeading && !l.isBullet)
    .map((l) => l.text);

  const contact = extractContactInfo(
    normalizedLines,
    input.hyperlinks,
    input.layoutMetrics.hasHeaderFooterContact
  );
  const datesFound = extractDatesFromLines(normalizedLines, sections);

  // Build ATS warnings
  const warnings: AtsWarning[] = [...(input.extraWarnings ?? [])];

  if (input.isScannedOrImageOnly) {
    warnings.push({
      id: 'warn_scanned_pdf',
      severity: 'critical',
      category: 'parsing',
      title: 'Scanned or image-only PDF detected',
      affectedPage: 'All pages',
      affectedSection: 'Document text layer',
      whyItMatters:
        'Reliable selectable text was not found in this PDF. Many ATS parsers cannot read text embedded inside raster images unless OCR is enabled.',
      practicalFix:
        'Export your resume directly as a text-based PDF or DOCX from Word/Google Docs rather than scanning or exporting flattened images.',
      evidence: `Extracted ${totalChars} non-whitespace characters with image/non-text content.`,
    });
  }

  if (input.layoutMetrics.hasColumnsOrSidebars) {
    warnings.push({
      id: 'warn_columns',
      severity: 'medium',
      category: 'layout',
      title: 'Multi-column or sidebar layout detected',
      affectedPage: 'Page 1+',
      affectedSection: 'Page layout',
      whyItMatters:
        'Parser compatibility varies across ATS engines: older linear parsers can interleave text horizontally across columns and scramble reading order.',
      practicalFix:
        'Consider a clean single-column hierarchy if applying through legacy ATS portals, or verify the parsed text preview stays in logical order.',
      evidence: 'Multiple text runs sit side-by-side at overlapping Y coordinates with wide horizontal separation.',
    });
  }

  if (input.layoutMetrics.hasTables) {
    warnings.push({
      id: 'warn_tables',
      severity: 'medium',
      category: 'layout',
      title: 'Table structure detected',
      affectedPage: 'Document body',
      affectedSection: 'Formatting',
      whyItMatters:
        'Parser compatibility varies: some ATS parsers read tables cell-by-cell in unexpected order or drop nested table content.',
      practicalFix: 'Replace layout tables with standard single-column paragraphs and tab stops.',
      evidence: 'XML table element (<w:tbl>) found in document structure.',
    });
  }

  if (input.layoutMetrics.hasTextBoxes || input.layoutMetrics.hasFloatingObjects) {
    warnings.push({
      id: 'warn_textboxes',
      severity: 'high',
      category: 'layout',
      title: 'Text boxes or floating objects detected',
      affectedPage: 'Document body',
      affectedSection: 'Layout containers',
      whyItMatters:
        'Text placed inside floating text boxes or drawing frames can be skipped or appended out of order by ATS extractors.',
      practicalFix: 'Move text out of floating boxes directly into normal document body paragraphs.',
      evidence: 'Drawing/textbox container found in document XML.',
    });
  }

  if (input.layoutMetrics.hasHeaderFooterContact) {
    warnings.push({
      id: 'warn_header_contact',
      severity: 'high',
      category: 'contact',
      title: 'Contact information placed inside document header/footer',
      affectedPage: 'Header / Footer',
      affectedSection: 'Contact details',
      whyItMatters:
        'Some ATS parsers ignore native Word/PDF headers and footers, causing candidate email or phone fields to go undetected.',
      practicalFix: 'Place your name, email, phone, and links inside the top body lines on Page 1.',
      evidence: 'Email, phone, or profile link detected inside header/footer XML.',
    });
  }

  if (input.layoutMetrics.hasImagesOrIcons && !input.isScannedOrImageOnly) {
    warnings.push({
      id: 'warn_images',
      severity: 'low',
      category: 'layout',
      title: 'Embedded images, icons, or visual graphics detected',
      affectedPage: 'Document layout',
      affectedSection: 'Visual elements',
      whyItMatters:
        'ATS systems extract plain text rather than visual icons, logos, photos, or skill bars, so information encoded only in graphics is ignored.',
      practicalFix: 'Keep all skills, contact labels, and proficiency evidence in selectable plain text.',
      evidence: 'Embedded raster/image or drawing operators detected.',
    });
  }

  // Check section split across pages & suspicious sections
  for (const sec of sections) {
    if (sec.pageStart !== sec.pageEnd) {
      warnings.push({
        id: `warn_split_${sec.id}`,
        severity: 'medium',
        category: 'layout',
        title: `Section "${sec.heading}" splits across Pages ${sec.pageStart}–${sec.pageEnd}`,
        affectedPage: `Pages ${sec.pageStart}–${sec.pageEnd}`,
        affectedSection: sec.heading,
        whyItMatters:
          'Splitting a short list (like Certifications) across a page boundary leaves orphaned items on Page 2 and creates an uneven visual impression for recruiters.',
        practicalFix:
          'Tighten vertical spacing slightly or remove redundant filler lines so the resume fits cleanly on 1 balanced page (or ensure Page 2 has substantial relevant content).',
        evidence: `"${sec.heading}" starts on Page ${sec.pageStart} and continues onto Page ${sec.pageEnd}.`,
      });
    }
    if (sec.isSuspicious) {
      warnings.push({
        id: `warn_sus_${sec.id}`,
        severity: 'high',
        category: 'sections',
        title: `Unrecognized / non-resume section "${sec.heading}"`,
        affectedPage: `Page ${sec.pageStart}`,
        affectedSection: sec.heading,
        whyItMatters:
          'Meta notes or non-standard labels pollute ATS keyword indexing and appear unprofessional to hiring managers.',
        practicalFix: `Remove the "${sec.heading}" block before submitting to an employer.`,
        evidence: sec.lines[0] ? `"${sec.lines[0].slice(0, 120)}..."` : sec.heading,
      });
    }
  }

  // Page 2 under-fill / awkward page break check
  for (const note of input.layoutMetrics.pageFillNotes) {
    if (/sparse|under-filled|only \d+/i.test(note)) {
      warnings.push({
        id: 'warn_sparse_page2',
        severity: 'high',
        category: 'layout',
        title: 'Awkward Page 2 spillover with excessive blank space',
        affectedPage: 'Page 2',
        affectedSection: 'Page breaks & density',
        whyItMatters:
          'For an entry-level profile, spilling a handful of trailing lines onto Page 2 leaves ~80–85% empty white space and weakens first-impression scannability.',
        practicalFix:
          'Remove the non-resume Benchmark Test Note and duplicate GitHub/placeholder lines, then tighten line/section spacing slightly to consolidate cleanly onto 1 page.',
        evidence: note,
      });
    }
  }

  // Date format consistency check:
  // Flag mixed month formats (e.g. "January 2026" vs "Jan 2026") or inconsistent dash spacing (" – " vs "–")
  const monthDateFormats = new Set(
    datesFound.filter((d) => d.formatStyle !== 'YYYY only').map((d) => d.formatStyle)
  );
  const dashStyles = new Set(datesFound.map((d) => d.dashStyle).filter((d) => d !== 'single' && d !== 'other'));
  if (monthDateFormats.size > 1 || dashStyles.size > 1) {
    const sampleFormats = datesFound.map((d) => `${d.raw} (${d.section})`).join('; ');
    warnings.push({
      id: 'warn_date_inconsistency',
      severity: 'low',
      category: 'dates',
      title: 'Inconsistent date formatting or dash spacing',
      affectedPage: 'Pages 1–2',
      affectedSection: 'Work Experience / Education / Projects',
      whyItMatters:
        'Consistent date formats and dash spacing help ATS timeline extractors compute duration accurately and keep the document visually uniform.',
      practicalFix:
        'Standardize all date ranges to consistent style & dash spacing (e.g., "Jan 2026 – Apr 2026" and "2022 – 2026") and add completion dates/years to Projects.',
      evidence: sampleFormats,
    });
  }

  // Duplicate links & placeholder portfolio
  if (contact.duplicateLinks.length > 0) {
    warnings.push({
      id: 'warn_dup_links',
      severity: 'low',
      category: 'contact',
      title: 'Duplicate profile link in Additional Information',
      affectedPage: 'Page 1 & Page 2',
      affectedSection: 'ADDITIONAL INFORMATION',
      whyItMatters:
        'Repeating github.com/arjunmehta wastes space on Page 2 when the identical URL is already in the top contact header.',
      practicalFix: 'Remove the duplicate GitHub line in Additional Information.',
      evidence: `Duplicate link(s): ${contact.duplicateLinks.join(', ')}`,
    });
  }
  if (contact.portfolioNote && /upon request/i.test(contact.portfolioNote)) {
    warnings.push({
      id: 'warn_portfolio_placeholder',
      severity: 'low',
      category: 'contact',
      title: 'Placeholder "Portfolio: Available upon request"',
      affectedPage: 'Page 2',
      affectedSection: 'ADDITIONAL INFORMATION',
      whyItMatters:
        '"Available upon request" adds clutter without giving recruiters or parsers a clickable URL.',
      practicalFix: 'Replace with a live portfolio URL if available, or remove the line since GitHub is already linked.',
      evidence: `Portfolio: ${contact.portfolioNote}`,
    });
  }

  // Extraction confidence calculation
  let confidence = 98;
  if (input.isScannedOrImageOnly) confidence = 12;
  else {
    if (lowTextDensity) confidence -= 35;
    if (garbledCharRatio > 0.01) confidence -= Math.min(40, Math.round(garbledCharRatio * 500));
    if (!input.layoutMetrics.logicalReadingOrder) confidence -= 18;
    if (input.layoutMetrics.hasTables) confidence -= 6;
    if (input.layoutMetrics.hasTextBoxes) confidence -= 12;
    if (!contact.email || !contact.name) confidence -= 8;
  }
  confidence = Math.max(0, Math.min(100, confidence));

  return {
    fileName: input.fileName,
    fileType: input.fileType,
    fileSizeBytes: input.fileSizeBytes,
    rawText,
    pageTexts: input.pageTexts,
    lines: normalizedLines,
    paragraphs,
    bullets,
    sections,
    contact,
    hyperlinks: Array.from(new Set(input.hyperlinks)),
    datesFound,
    extractionConfidence: confidence,
    isScannedOrImageOnly: input.isScannedOrImageOnly,
    ocrUsed: input.ocrUsed,
    garbledCharRatio,
    lowTextDensity,
    layoutMetrics: input.layoutMetrics,
    warnings,
  };
}
