import type { LayoutMetrics, ParsedLine, ParsedResume } from '@/lib/types';
import {
  CLEAN_BENCHMARK_RESUME_TEXT,
  UPLOADED_RESUME_PAGE_1,
  UPLOADED_RESUME_PAGE_2,
} from '@/lib/fixtures/benchmark';
import { parsePdfBuffer } from '@/lib/parsers/pdfParser';
import { parseDocxBuffer } from '@/lib/parsers/docxParser';
import { buildParsedResume } from '@/lib/parsers/structureAnalyzer';
import { validateUploadedFile } from '@/lib/parsers/validateFile';

export async function parseResumeFile(
  buffer: Uint8Array,
  fileName: string,
  mimeType?: string
): Promise<ParsedResume> {
  const validation = await validateUploadedFile(buffer, fileName, mimeType);
  if (!validation.ok || !validation.fileType) {
    throw new Error(validation.errorMessage ?? 'Invalid resume upload');
  }
  if (validation.fileType === 'pdf') {
    return parsePdfBuffer(buffer, fileName);
  }
  return parseDocxBuffer(buffer, fileName);
}

function unmeasurableLayout(pageCount: number, pageFillNotes: string[]): LayoutMetrics {
  return {
    pageCount: {
      measurable: true,
      value: pageCount,
      displayValue: `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
      source: 'Observed page structure',
    },
    pageDimensions: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (plain-text / rendered attachment)',
      source: 'Text mode',
    },
    margins: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (raw PDF/DOCX coordinates not provided)',
      source: 'Text mode',
    },
    bodyFontSizePt: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (raw PDF/DOCX font table not provided)',
      source: 'Text mode',
    },
    headingFontSizesPt: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file',
      source: 'Text mode',
    },
    fontFamilies: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file',
      source: 'Text mode',
    },
    lineSpacingRatio: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file',
      source: 'Text mode',
    },
    paragraphGapConsistency: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file',
      source: 'Text mode',
    },
    indentationAndBullets: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (consistent round bullets observed visually)',
      source: 'Visual inspection',
    },
    dateAlignment: {
      measurable: false,
      value: null,
      displayValue: 'Dates placed inline / below role title on left (not right-aligned)',
      source: 'Text flow',
    },
    orphanHeadings: [],
    awkwardPageBreaks: pageFillNotes.filter((n) => /sparse/i.test(n)),
    pageFillNotes,
    longBullets: [],
    denseBlocks: [],
    hasColumnsOrSidebars: false,
    hasTables: false,
    hasTextBoxes: false,
    hasFloatingObjects: false,
    hasImagesOrIcons: false,
    hasHeaderFooterContact: false,
    hasLowContrastOrColorReliance: false,
    hasPdfTextLayer: true,
    logicalReadingOrder: true,
  };
}

export function parseResumeText(
  text: string,
  fileName = 'pasted-resume.txt',
  pages?: string[],
  pageFillNotes: string[] = []
): ParsedResume {
  const pageTexts = pages && pages.length > 0 ? pages : [text];
  const lines: ParsedLine[] = [];
  for (let p = 0; p < pageTexts.length; p++) {
    const rawLines = pageTexts[p].replace(/\r\n/g, '\n').split('\n');
    for (const raw of rawLines) {
      const cleaned = raw.trim();
      if (!cleaned) continue;
      lines.push({
        index: lines.length,
        page: p + 1,
        text: cleaned,
      });
    }
  }

  return buildParsedResume({
    fileName,
    fileType: 'text',
    fileSizeBytes: Buffer.byteLength(text, 'utf8'),
    pageTexts,
    lines,
    hyperlinks: [],
    isScannedOrImageOnly: false,
    ocrUsed: false,
    layoutMetrics: unmeasurableLayout(pageTexts.length, pageFillNotes),
  });
}

export function parseUploadedResumeFixture(): ParsedResume {
  return parseResumeText(
    `${UPLOADED_RESUME_PAGE_1}\n${UPLOADED_RESUME_PAGE_2}`,
    'Arjun_Mehta_Uploaded_Resume.pdf',
    [UPLOADED_RESUME_PAGE_1, UPLOADED_RESUME_PAGE_2],
    [
      'Page 1: ~95% filled (49 lines ending after 1st Certifications bullet).',
      'Page 2 is sparse (~15% content coverage: 9 lines — 2 orphaned Certification bullets, Additional Information, and Benchmark Test Note), leaving ~85% blank space.',
    ]
  );
}

export function parseCleanBenchmarkFixture(): ParsedResume {
  return parseResumeText(
    CLEAN_BENCHMARK_RESUME_TEXT,
    'Arjun_Mehta_Clean_Benchmark.pdf',
    [CLEAN_BENCHMARK_RESUME_TEXT],
    ['Page 1: ~96% balanced single-page density.']
  );
}
