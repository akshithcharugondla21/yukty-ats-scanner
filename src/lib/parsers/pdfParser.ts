import type { LayoutMetrics, ParsedLine, ParsedResume } from '@/lib/types';
import { buildParsedResume } from '@/lib/parsers/structureAnalyzer';

interface TextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  fontFamily: string;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function parsePdfBuffer(
  buffer: Uint8Array,
  fileName: string
): Promise<ParsedResume> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    useSystemFonts: false,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pageTexts: string[] = [];
  const allLines: ParsedLine[] = [];
  const hyperlinks: string[] = [];

  let firstPageWidthPt = 612;
  let firstPageHeightPt = 792;
  let minLeftPt = Infinity;
  let minRightGapPt = Infinity;
  let minTopGapPt = Infinity;
  let minBottomPt = Infinity;

  const bodyFontSizes: number[] = [];
  const headingFontSizes = new Set<number>();
  const fontFamilies = new Set<string>();
  const lineGapsPt: number[] = [];
  const pageFillNotes: string[] = [];
  const longBullets: { section: string; page: number; wordCount: number; preview: string }[] = [];
  let imageOperatorCount = 0;
  let sideBySideLineCount = 0;
  let totalLineCount = 0;
  let headerFooterContactDetected = false;

  for (let p = 1; p <= pageCount; p++) {
    const page = await pdfDoc.getPage(p);
    const viewport = page.getViewport({ scale: 1.0 });
    if (p === 1) {
      firstPageWidthPt = viewport.width;
      firstPageHeightPt = viewport.height;
    }

    // Hyperlinks from annotations
    try {
      const annotations = await page.getAnnotations();
      for (const ann of annotations as Array<{ subtype?: string; url?: string; unsafeUrl?: string }>) {
        if (ann.subtype === 'Link' && (ann.url || ann.unsafeUrl)) {
          hyperlinks.push(ann.url ?? ann.unsafeUrl ?? '');
        }
      }
    } catch {
      // ignore missing annotation stream
    }

    // Image / vector graphic detection via operator list
    try {
      const opList = await page.getOperatorList();
      const ops = pdfjs.OPS;
      for (const fn of opList.fnArray) {
        if (
          fn === ops.paintImageXObject ||
          fn === ops.paintInlineImageXObject ||
          fn === ops.paintImageMaskXObject
        ) {
          imageOperatorCount++;
        }
      }
    } catch {
      // ignore operator inspection error
    }

    const textContent = await page.getTextContent();
    const styles = (textContent.styles ?? {}) as Record<string, { fontFamily?: string }>;
    const runs: TextRun[] = [];

    for (const rawItem of textContent.items) {
      const item = rawItem as {
        str?: string;
        transform?: number[];
        width?: number;
        height?: number;
        fontName?: string;
      };
      if (!item.str || !item.str.trim() || !item.transform) continue;
      const x = item.transform[4];
      const y = item.transform[5];
      const fontHeight = Math.hypot(item.transform[0], item.transform[1]) || item.height || 10;
      const width = item.width ?? item.str.length * fontHeight * 0.5;
      const fontName = item.fontName ?? '';
      const fontFamily = styles[fontName]?.fontFamily || fontName || 'Unknown';

      runs.push({ str: item.str, x, y, width, height: fontHeight, fontName, fontFamily });

      minLeftPt = Math.min(minLeftPt, x);
      minRightGapPt = Math.min(minRightGapPt, Math.max(0, viewport.width - (x + width)));
      minTopGapPt = Math.min(minTopGapPt, Math.max(0, viewport.height - (y + fontHeight)));
      minBottomPt = Math.min(minBottomPt, y);
      if (fontFamily) fontFamilies.add(fontFamily);
    }

    // Cluster runs into visual lines by Y within 3pt tolerance
    runs.sort((a, b) => b.y - a.y || a.x - b.x);
    const lineClusters: { y: number; runs: TextRun[] }[] = [];
    for (const run of runs) {
      const existing = lineClusters.find((c) => Math.abs(c.y - run.y) <= 3.2);
      if (existing) {
        existing.runs.push(run);
      } else {
        lineClusters.push({ y: run.y, runs: [run] });
      }
    }

    const pageLinesText: string[] = [];
    let prevY: number | null = null;
    let minPageY = Infinity;
    let maxPageY = -Infinity;

    for (const cluster of lineClusters) {
      cluster.runs.sort((a, b) => a.x - b.x);
      totalLineCount++;

      // Check for wide interior horizontal gap (possible multi-column layout)
      let hasWideGap = false;
      for (let i = 1; i < cluster.runs.length; i++) {
        const prev = cluster.runs[i - 1];
        const curr = cluster.runs[i];
        const gap = curr.x - (prev.x + prev.width);
        if (gap > 56 && !cluster.runs.map((r) => r.str).join(' ').includes('|')) {
          hasWideGap = true;
        }
      }
      if (hasWideGap) sideBySideLineCount++;

      // Join runs cleanly
      let joined = '';
      for (let i = 0; i < cluster.runs.length; i++) {
        const curr = cluster.runs[i];
        if (i === 0) {
          joined = curr.str;
        } else {
          const prev = cluster.runs[i - 1];
          const gap = curr.x - (prev.x + prev.width);
          joined += gap > 2.0 ? ` ${curr.str}` : curr.str;
        }
      }
      joined = joined.replace(/\s+/g, ' ').trim();
      if (!joined) continue;

      const dominantSize = round2(
        median(cluster.runs.map((r) => r.height)) ?? cluster.runs[0].height
      );
      const isUpperHeading = /^[A-Z][A-Z0-9 &/\-]{3,45}$/.test(joined) && !joined.includes('@');
      if (isUpperHeading || dominantSize >= 12.5) {
        headingFontSizes.add(dominantSize);
      } else {
        bodyFontSizes.push(dominantSize);
      }

      const gapBefore = prevY !== null ? round2(prevY - cluster.y) : undefined;
      if (gapBefore !== undefined && gapBefore > 0 && gapBefore < dominantSize * 2.5) {
        lineGapsPt.push(gapBefore);
      }
      prevY = cluster.y;
      minPageY = Math.min(minPageY, cluster.y);
      maxPageY = Math.max(maxPageY, cluster.y);

      if ((cluster.y > viewport.height - 28 || cluster.y < 24) && /@|linkedin|github|\+?\d{5}/i.test(joined)) {
        headerFooterContactDetected = true;
      }

      const bulletMatch = joined.match(/^[•●◦▪▫\-*]\s+(.*)$/);
      if (bulletMatch) {
        const wc = bulletMatch[1].trim().split(/\s+/).length;
        if (wc > 32) {
          longBullets.push({
            section: 'Body',
            page: p,
            wordCount: wc,
            preview: bulletMatch[1].slice(0, 90) + '...',
          });
        }
      }

      pageLinesText.push(joined);
      allLines.push({
        index: allLines.length,
        page: p,
        text: joined,
        x: round2(cluster.runs[0].x),
        y: round2(cluster.y),
        fontSizePt: dominantSize,
        fontName: cluster.runs[0].fontFamily,
        lineGapBeforePt: gapBefore,
      });
    }

    pageTexts.push(pageLinesText.join('\n'));

    // Measure vertical fill of page
    if (lineClusters.length > 0 && maxPageY >= minPageY) {
      const usableHeight = Math.max(1, viewport.height - 108); // assuming ~0.75 in top/bottom
      const usedSpan = Math.min(usableHeight, maxPageY - minPageY + 14);
      const fillPct = Math.round((usedSpan / usableHeight) * 100);
      if (p > 1 && fillPct < 35) {
        pageFillNotes.push(
          `Page ${p} is sparse (~${fillPct}% vertical content coverage, ${lineClusters.length} lines), leaving roughly ${100 - fillPct}% blank trailing space.`
        );
      } else {
        pageFillNotes.push(`Page ${p}: ~${fillPct}% vertical content coverage (${lineClusters.length} lines).`);
      }
    } else {
      pageFillNotes.push(`Page ${p}: 0 extractable text lines.`);
    }
  }

  const totalNonWsChars = pageTexts.join('').replace(/\s+/g, '').length;
  const isScannedOrImageOnly = totalNonWsChars < 80 && (imageOperatorCount > 0 || pageCount >= 1);

  const hasMeasuredMargins =
    Number.isFinite(minLeftPt) &&
    Number.isFinite(minRightGapPt) &&
    Number.isFinite(minTopGapPt) &&
    Number.isFinite(minBottomPt);

  const bodyPt = median(bodyFontSizes);
  const medianLineGap = median(lineGapsPt);
  const lineRatio = bodyPt && medianLineGap ? round2(medianLineGap / bodyPt) : null;

  const widthIn = round2(firstPageWidthPt / 72);
  const heightIn = round2(firstPageHeightPt / 72);
  const pageSizeLabel =
    Math.abs(widthIn - 8.5) < 0.15 && Math.abs(heightIn - 11) < 0.15
      ? 'US Letter (8.5 × 11 in)'
      : Math.abs(widthIn - 8.27) < 0.2 && Math.abs(heightIn - 11.69) < 0.2
      ? 'A4 (8.27 × 11.69 in)'
      : `${widthIn} × ${heightIn} in`;

  const hasColumns = sideBySideLineCount >= 4 && sideBySideLineCount / Math.max(1, totalLineCount) > 0.12;

  const layoutMetrics: LayoutMetrics = {
    pageCount: {
      measurable: true,
      value: pageCount,
      displayValue: `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`,
      source: 'PDF document catalog',
    },
    pageDimensions: {
      measurable: true,
      value: {
        widthPt: round2(firstPageWidthPt),
        heightPt: round2(firstPageHeightPt),
        widthIn,
        heightIn,
        label: pageSizeLabel,
      },
      displayValue: `${pageSizeLabel} (${round2(firstPageWidthPt)} × ${round2(firstPageHeightPt)} pt)`,
      source: 'PDF MediaBox/CropBox',
    },
    margins: hasMeasuredMargins
      ? {
          measurable: true,
          value: {
            topIn: round2(minTopGapPt / 72),
            rightIn: round2(minRightGapPt / 72),
            bottomIn: round2(minBottomPt / 72),
            leftIn: round2(minLeftPt / 72),
          },
          displayValue: `Top ${round2(minTopGapPt / 72)} in · Right ${round2(minRightGapPt / 72)} in · Bottom ${round2(minBottomPt / 72)} in · Left ${round2(minLeftPt / 72)} in`,
          source: 'Bounding box of PDF text runs',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file (no text runs found)',
          source: 'PDF parser',
        },
    bodyFontSizePt: bodyPt
      ? {
          measurable: true,
          value: round2(bodyPt),
          displayValue: `${round2(bodyPt)} pt`,
          source: 'PDF text transform matrix',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'PDF parser',
        },
    headingFontSizesPt:
      headingFontSizes.size > 0
        ? {
            measurable: true,
            value: Array.from(headingFontSizes).sort((a, b) => b - a),
            displayValue: Array.from(headingFontSizes)
              .sort((a, b) => b - a)
              .map((s) => `${s} pt`)
              .join(', '),
            source: 'PDF text transform matrix',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'PDF parser',
          },
    fontFamilies:
      fontFamilies.size > 0
        ? {
            measurable: true,
            value: Array.from(fontFamilies),
            displayValue: Array.from(fontFamilies).join(', '),
            source: 'PDF font dictionary',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'PDF parser',
          },
    lineSpacingRatio: lineRatio
      ? {
          measurable: true,
          value: lineRatio,
          displayValue: `${lineRatio}× (${round2(medianLineGap!)} pt baseline step / ${round2(bodyPt!)} pt text)`,
          source: 'Baseline Y deltas across body lines',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'PDF parser',
        },
    paragraphGapConsistency:
      lineGapsPt.length > 2
        ? {
            measurable: true,
            value: 'Measured via baseline gaps',
            displayValue: `Baseline deltas range ${round2(Math.min(...lineGapsPt))}–${round2(Math.max(...lineGapsPt))} pt`,
            source: 'PDF baseline Y spacing',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'PDF parser',
          },
    indentationAndBullets: {
      measurable: allLines.some((l) => l.x !== undefined),
      value: allLines.some((l) => l.x !== undefined) ? 'Measured from X offsets' : null,
      displayValue: allLines.some((l) => l.x !== undefined)
        ? 'Bullet X-offsets extracted from PDF coordinates'
        : 'not measurable from this file',
      source: 'PDF text X coordinates',
    },
    dateAlignment: {
      measurable: true,
      value: 'Inline / left-flow',
      displayValue: 'Extracted in visual reading order',
      source: 'PDF line clustering',
    },
    orphanHeadings: [],
    awkwardPageBreaks: pageFillNotes.filter((n) => /sparse/i.test(n)),
    pageFillNotes,
    longBullets,
    denseBlocks: [],
    hasColumnsOrSidebars: hasColumns,
    hasTables: false,
    hasTextBoxes: false,
    hasFloatingObjects: false,
    hasImagesOrIcons: imageOperatorCount > 0,
    hasHeaderFooterContact: headerFooterContactDetected,
    hasLowContrastOrColorReliance: false,
    hasPdfTextLayer: !isScannedOrImageOnly && totalNonWsChars > 0,
    logicalReadingOrder: !hasColumns && !isScannedOrImageOnly,
  };

  return buildParsedResume({
    fileName,
    fileType: 'pdf',
    fileSizeBytes: buffer.byteLength,
    pageTexts,
    lines: allLines,
    hyperlinks,
    isScannedOrImageOnly,
    ocrUsed: false,
    layoutMetrics,
  });
}
