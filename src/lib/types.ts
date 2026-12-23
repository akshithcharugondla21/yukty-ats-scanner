export const RUBRIC_VERSION = 'v1.0.0' as const;

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type SectionType =
  | 'contact'
  | 'summary'
  | 'skills'
  | 'experience'
  | 'internship'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'awards'
  | 'publications'
  | 'volunteering'
  | 'languages'
  | 'additional'
  | 'unrecognized';

export interface ParsedLine {
  index: number;
  page: number;
  text: string;
  x?: number;
  y?: number;
  width?: number;
  fontSizePt?: number;
  fontName?: string;
  isBold?: boolean;
  isHeading?: boolean;
  isBullet?: boolean;
  bulletGlyph?: string;
  lineGapBeforePt?: number;
  colorHex?: string;
}

export interface BulletItem {
  id: string;
  section: SectionType;
  sectionHeading: string;
  entryTitle: string;
  text: string;
  page: number;
  lineIndex: number;
  bulletGlyph: string;
  indentationPt?: number;
}

export interface RecognizedSection {
  id: string;
  type: SectionType;
  heading: string;
  pageStart: number;
  pageEnd: number;
  lines: string[];
  isEmpty: boolean;
  isDuplicate: boolean;
  isSuspicious: boolean;
  suspiciousReason?: string;
}

export interface ContactInfo {
  name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedin: string | null;
  github: string | null;
  portfolio: string | null;
  portfolioNote: string | null;
  links: string[];
  inHeaderOrFooter: boolean;
  duplicateLinks: string[];
}

export interface DateOccurrence {
  raw: string;
  formatStyle: 'Month YYYY' | 'Mon YYYY' | 'MM/YYYY' | 'YYYY only' | 'Unknown';
  dashStyle: 'spaced-en-dash' | 'unspaced-en-dash' | 'hyphen' | 'single' | 'other';
  section: string;
  page: number;
  lineText: string;
}

export interface MeasurableField<T> {
  measurable: boolean;
  value: T | null;
  displayValue: string;
  source: string;
}

export interface LayoutMetrics {
  pageCount: MeasurableField<number>;
  pageDimensions: MeasurableField<{ widthPt: number; heightPt: number; widthIn: number; heightIn: number; label: string }>;
  margins: MeasurableField<{ topIn: number; rightIn: number; bottomIn: number; leftIn: number }>;
  bodyFontSizePt: MeasurableField<number>;
  headingFontSizesPt: MeasurableField<number[]>;
  fontFamilies: MeasurableField<string[]>;
  lineSpacingRatio: MeasurableField<number>;
  paragraphGapConsistency: MeasurableField<string>;
  indentationAndBullets: MeasurableField<string>;
  dateAlignment: MeasurableField<string>;
  orphanHeadings: string[];
  awkwardPageBreaks: string[];
  pageFillNotes: string[];
  longBullets: { section: string; page: number; wordCount: number; preview: string }[];
  denseBlocks: string[];
  hasColumnsOrSidebars: boolean;
  hasTables: boolean;
  hasTextBoxes: boolean;
  hasFloatingObjects: boolean;
  hasImagesOrIcons: boolean;
  hasHeaderFooterContact: boolean;
  hasLowContrastOrColorReliance: boolean;
  hasPdfTextLayer: boolean;
  logicalReadingOrder: boolean;
}

export interface AtsWarning {
  id: string;
  severity: Severity;
  category: 'parsing' | 'layout' | 'sections' | 'dates' | 'contact' | 'typography';
  title: string;
  affectedPage: string;
  affectedSection: string;
  whyItMatters: string;
  practicalFix: string;
  evidence: string;
}

export interface ParsedResume {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'text';
  fileSizeBytes: number;
  rawText: string;
  pageTexts: string[];
  lines: ParsedLine[];
  paragraphs: string[];
  bullets: BulletItem[];
  sections: RecognizedSection[];
  contact: ContactInfo;
  hyperlinks: string[];
  datesFound: DateOccurrence[];
  extractionConfidence: number;
  isScannedOrImageOnly: boolean;
  ocrUsed: boolean;
  garbledCharRatio: number;
  lowTextDensity: boolean;
  layoutMetrics: LayoutMetrics;
  warnings: AtsWarning[];
}

export type RequirementCategory =
  | 'required_skill'
  | 'preferred_skill'
  | 'responsibility'
  | 'soft_skill';

export interface JdRequirement {
  id: string;
  term: string;
  category: RequirementCategory;
  weight: number;
  aliases: string[];
  excludeTerms?: string[];
  sourceText: string;
  enabled: boolean;
}

export interface ParsedJobDescription {
  rawText: string;
  jobTitle: string | null;
  seniority: 'entry-level' | 'intern' | 'mid-level' | 'senior' | 'unspecified';
  acceptsInternshipsAndProjects: boolean;
  requiredDegree: string | null;
  relevantFields: string[];
  equivalentExperienceAccepted: boolean;
  requiredCertifications: string[];
  requirements: JdRequirement[];
}

export type MatchStatus = 'Found' | 'Partial evidence' | 'Not found' | 'Ambiguous';

export interface KeywordMatchResult {
  requirementId: string;
  term: string;
  category: RequirementCategory;
  weight: number;
  status: MatchStatus;
  creditMultiplier: number;
  earnedWeight: number;
  evidenceSnippets: string[];
  matchedLocations: string[];
  jdRequirementContext: string;
  explanation: string;
}

export interface SubscoreDetail {
  label: string;
  earned: number;
  max: number;
  note: string;
  status?: 'evaluated' | 'na_redistributed' | 'not_evaluated';
}

export interface CategoryScore {
  id:
    | 'parsing'
    | 'role_alignment'
    | 'keywords'
    | 'experience'
    | 'education'
    | 'achievements'
    | 'grammar'
    | 'completeness';
  name: string;
  weight: number;
  effectiveWeight: number;
  earnedPoints: number;
  possiblePoints: number;
  deductionPoints: number;
  evaluated: boolean;
  calculationFormula: string;
  subscores: SubscoreDetail[];
  evidence: string[];
  deductions: {
    amount: number;
    reason: string;
    evidence: string;
    location: string;
  }[];
  improvementActions: string[];
}

export type ScoreLabel =
  | 'Needs major work'
  | 'Developing'
  | 'Fair match'
  | 'Strong match'
  | 'Very strong match';

export type GrammarIssueType =
  | 'Spelling'
  | 'Grammar / Fragment'
  | 'Punctuation & Formatting'
  | 'Clarity & Conciseness'
  | 'Weak Verb'
  | 'Repetition'
  | 'Tense / Consistency'
  | 'Professional Tone / Redundancy';

export interface GrammarIssue {
  id: string;
  issueType: GrammarIssueType;
  severity: Severity;
  exactLocation: string;
  section: SectionType;
  targetLineIndex?: number;
  originalPhrase: string;
  suggestedRevision: string;
  explanation: string;
  atmrCoachingQuestion?: string;
}

export interface EditableBlock {
  id: string;
  section: SectionType;
  sectionHeading: string;
  entryTitle?: string;
  kind: 'summary' | 'bullet' | 'additional' | 'heading';
  originalText: string;
  suggestedText: string;
  currentText: string;
  status: 'pending' | 'accepted' | 'rejected' | 'custom';
  reason: string;
  missingFactPrompt?: string;
}

export interface StrengthItem {
  id: string;
  title: string;
  category: string;
  evidence: string;
}

export interface ChangingPointItem {
  id: string;
  priority: 'high' | 'medium' | 'low';
  area: string;
  impactLabel: string;
  currentIssue: string;
  recommendedChange: string;
  evidence: string;
  hasEditableFix: boolean;
}

export interface AtsAuditReport {
  id: string;
  rubricVersion: typeof RUBRIC_VERSION;
  scanDateIso: string;
  fileName: string;
  targetRole: string;
  hasJobDescription: boolean;
  overallScore: number;
  rawScoreExact: number;
  scoreLabel: ScoreLabel;
  disclaimer: string;
  parsingConfidence: number;
  scoreExplanation: string;
  strongestPoints: StrengthItem[];
  changingPoints: ChangingPointItem[];
  topPriorityFixes: {
    title: string;
    impactPoints: string;
    section: string;
    action: string;
  }[];
  categories: CategoryScore[];
  keywordMatches: KeywordMatchResult[];
  missingKeywords: KeywordMatchResult[];
  partialKeywords: KeywordMatchResult[];
  grammarIssues: GrammarIssue[];
  editableBlocks: EditableBlock[];
  parsedResume: ParsedResume;
  parsedJobDescription: ParsedJobDescription | null;
}
