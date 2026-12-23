import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import type { LayoutMetrics, ParsedLine, ParsedResume } from '@/lib/types';
import { buildParsedResume } from '@/lib/parsers/structureAnalyzer';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function collectTextFromNode(node: unknown): string {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectTextFromNode).join('');
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    let out = '';
    for (const [key, value] of Object.entries(obj)) {
      if (key.startsWith('@_')) continue;
      if (key === 'w:t' || key === 't') {
        out += typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : collectTextFromNode(value);
      } else if (key === 'w:tab') {
        out += ' ';
      } else if (key === 'w:br') {
        out += '\n';
      } else {
        out += collectTextFromNode(value);
      }
    }
    return out;
  }
  return '';
}

export async function parseDocxBuffer(
  buffer: Uint8Array,
  fileName: string
): Promise<ParsedResume> {
  const zip = await JSZip.loadAsync(buffer);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    throw new Error('Corrupt DOCX: missing word/document.xml');
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    preserveOrder: false,
    textNodeName: '#text',
  });

  const parsedDoc = parser.parse(docXml) as Record<string, unknown>;
  const body = ((parsedDoc['w:document'] as Record<string, unknown>)?.['w:body'] ?? {}) as Record<string, unknown>;

  // Extract relationships for hyperlinks
  const hyperlinks: string[] = [];
  const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  if (relsXml) {
    const relsParsed = parser.parse(relsXml) as Record<string, unknown>;
    const rels = asArray(
      ((relsParsed.Relationships as Record<string, unknown>)?.Relationship as unknown[]) ?? []
    );
    for (const r of rels) {
      const rel = r as Record<string, string>;
      if (rel['@_Target'] && /https?:\/\/|mailto:/i.test(rel['@_Target'])) {
        hyperlinks.push(rel['@_Target']);
      }
    }
  }

  // Check headers/footers for contact details
  let hasHeaderFooterContact = false;
  for (const fname of Object.keys(zip.files)) {
    if (/^word\/(header|footer)\d*\.xml$/i.test(fname)) {
      const hfXml = await zip.file(fname)?.async('string');
      if (hfXml && /@|linkedin|github|\+?\d{5}/i.test(hfXml)) {
        hasHeaderFooterContact = true;
      }
    }
  }

  // Inspect styles.xml for default font size / family
  const stylesXml = await zip.file('word/styles.xml')?.async('string');
  const fontSizesPt: number[] = [];
  const fontFamilies = new Set<string>();
  const lineSpacingRatios: number[] = [];
  const afterGapsPt: number[] = [];

  if (stylesXml) {
    const szMatches = stylesXml.matchAll(/w:sz\s+w:val="(\d+)"/g);
    for (const m of szMatches) {
      const pt = Number(m[1]) / 2;
      if (pt >= 6 && pt <= 40) fontSizesPt.push(pt);
    }
    const fontMatches = stylesXml.matchAll(/w:ascii="([^"]+)"/g);
    for (const m of fontMatches) {
      fontFamilies.add(m[1]);
    }
  }

  // Inspect document.xml tags for layout features
  const hasTables = /<w:tbl[\s>]/i.test(docXml);
  const hasTextBoxes = /<w:txbxContent|<wps:txbx|<v:textbox/i.test(docXml);
  const hasFloatingObjects = /<wp:anchor|<v:shape/i.test(docXml);
  const hasImagesOrIcons = /<w:drawing|<w:pict|<a:blip/i.test(docXml);
  const hasColumns = /<w:cols[^>]*w:num="([2-9]|\d{2,})"/i.test(docXml);

  // Page size & margins from w:sectPr
  const sectPr = (body['w:sectPr'] as Record<string, unknown>) ?? {};
  const pgSz = (sectPr['w:pgSz'] as Record<string, string>) ?? {};
  const pgMar = (sectPr['w:pgMar'] as Record<string, string>) ?? {};

  const widthTwips = Number(pgSz['@_w:w']);
  const heightTwips = Number(pgSz['@_w:h']);
  const topTwips = Number(pgMar['@_w:top']);
  const rightTwips = Number(pgMar['@_w:right']);
  const bottomTwips = Number(pgMar['@_w:bottom']);
  const leftTwips = Number(pgMar['@_w:left']);

  // Extract paragraphs (and table paragraphs if any)
  const rawParagraphs = asArray(body['w:p']);
  const lines: ParsedLine[] = [];
  let pageNumber = 1;
  const pageTexts: string[] = [''];

  for (const p of rawParagraphs) {
    const pObj = p as Record<string, unknown>;
    const pPr = (pObj['w:pPr'] as Record<string, unknown>) ?? {};
    const numPr = pPr['w:numPr'];
    const spacing = (pPr['w:spacing'] as Record<string, string>) ?? {};
    if (spacing['@_w:line'] && spacing['@_w:lineRule'] !== 'exact') {
      const ratio = Number(spacing['@_w:line']) / 240;
      if (ratio >= 0.8 && ratio <= 3.0) lineSpacingRatios.push(round2(ratio));
    }
    if (spacing['@_w:after']) {
      afterGapsPt.push(round2(Number(spacing['@_w:after']) / 20));
    }

    // Collect run font sizes
    for (const r of asArray(pObj['w:r'])) {
      const rPr = ((r as Record<string, unknown>)['w:rPr'] as Record<string, unknown>) ?? {};
      const sz = (rPr['w:sz'] as Record<string, string>)?.['@_w:val'];
      if (sz) {
        const pt = Number(sz) / 2;
        if (pt >= 6 && pt <= 40) fontSizesPt.push(pt);
      }
      const rFonts = (rPr['w:rFonts'] as Record<string, string>)?.['@_w:ascii'];
      if (rFonts) fontFamilies.add(rFonts);
    }

    const rawText = collectTextFromNode(pObj);
    const splitByManualBreak = rawText.split('\n');
    for (const part of splitByManualBreak) {
      const cleaned = part.replace(/\s+/g, ' ').trim();
      if (!cleaned) continue;
      const prefixed = numPr && !/^[•\-*]/.test(cleaned) ? `• ${cleaned}` : cleaned;
      lines.push({
        index: lines.length,
        page: pageNumber,
        text: prefixed,
        isBullet: Boolean(numPr) || /^[•\-*]/.test(prefixed),
        bulletGlyph: numPr ? '•' : undefined,
      });
      pageTexts[pageNumber - 1] = pageTexts[pageNumber - 1]
        ? `${pageTexts[pageNumber - 1]}\n${prefixed}`
        : prefixed;
    }

    // Explicit page break detection
    const xmlStr = JSON.stringify(pObj);
    if (xmlStr.includes('"@_w:type":"page"') || xmlStr.includes('w:lastRenderedPageBreak')) {
      pageNumber++;
      pageTexts.push('');
    }
  }

  // Also extract text from tables so ATS content inside tables isn't silently dropped
  for (const tbl of asArray(body['w:tbl'])) {
    const tblText = collectTextFromNode(tbl);
    for (const rowLine of tblText.split('\n')) {
      const cleaned = rowLine.replace(/\s+/g, ' ').trim();
      if (!cleaned) continue;
      lines.push({
        index: lines.length,
        page: pageNumber,
        text: cleaned,
      });
      pageTexts[pageNumber - 1] = pageTexts[pageNumber - 1]
        ? `${pageTexts[pageNumber - 1]}\n${cleaned}`
        : cleaned;
    }
  }

  const hasDims = Number.isFinite(widthTwips) && Number.isFinite(heightTwips) && widthTwips > 0;
  const hasMargins =
    Number.isFinite(topTwips) &&
    Number.isFinite(rightTwips) &&
    Number.isFinite(bottomTwips) &&
    Number.isFinite(leftTwips);

  const sortedSizes = [...fontSizesPt].sort((a, b) => a - b);
  const bodyPt = sortedSizes.length > 0 ? sortedSizes[Math.floor(sortedSizes.length * 0.35)] : null;
  const avgLineRatio =
    lineSpacingRatios.length > 0
      ? round2(lineSpacingRatios.reduce((a, b) => a + b, 0) / lineSpacingRatios.length)
      : null;

  const layoutMetrics: LayoutMetrics = {
    pageCount:
      pageNumber > 1
        ? {
            measurable: true,
            value: pageNumber,
            displayValue: `${pageNumber} pages (from explicit/rendered page breaks in DOCX)`,
            source: 'DOCX page break tags',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file (unrendered DOCX XML)',
            source: 'DOCX XML',
          },
    pageDimensions: hasDims
      ? {
          measurable: true,
          value: {
            widthPt: round2(widthTwips / 20),
            heightPt: round2(heightTwips / 20),
            widthIn: round2(widthTwips / 1440),
            heightIn: round2(heightTwips / 1440),
            label: `${round2(widthTwips / 1440)} × ${round2(heightTwips / 1440)} in`,
          },
          displayValue: `${round2(widthTwips / 1440)} × ${round2(heightTwips / 1440)} in (${round2(widthTwips / 20)} × ${round2(heightTwips / 20)} pt)`,
          source: 'DOCX w:pgSz',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'DOCX XML',
        },
    margins: hasMargins
      ? {
          measurable: true,
          value: {
            topIn: round2(topTwips / 1440),
            rightIn: round2(rightTwips / 1440),
            bottomIn: round2(bottomTwips / 1440),
            leftIn: round2(leftTwips / 1440),
          },
          displayValue: `Top ${round2(topTwips / 1440)} in · Right ${round2(rightTwips / 1440)} in · Bottom ${round2(bottomTwips / 1440)} in · Left ${round2(leftTwips / 1440)} in`,
          source: 'DOCX w:pgMar',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'DOCX XML',
        },
    bodyFontSizePt: bodyPt
      ? {
          measurable: true,
          value: round2(bodyPt),
          displayValue: `${round2(bodyPt)} pt`,
          source: 'DOCX w:sz',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'DOCX XML',
        },
    headingFontSizesPt:
      sortedSizes.length > 0
        ? {
            measurable: true,
            value: Array.from(new Set(sortedSizes.filter((s) => s > (bodyPt ?? 11)))),
            displayValue:
              sortedSizes.filter((s) => s > (bodyPt ?? 11)).length > 0
                ? Array.from(new Set(sortedSizes.filter((s) => s > (bodyPt ?? 11))))
                    .map((s) => `${s} pt`)
                    .join(', ')
                : `${bodyPt} pt (uniform)`,
            source: 'DOCX w:sz',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'DOCX XML',
          },
    fontFamilies:
      fontFamilies.size > 0
        ? {
            measurable: true,
            value: Array.from(fontFamilies),
            displayValue: Array.from(fontFamilies).join(', '),
            source: 'DOCX w:rFonts',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'DOCX XML',
          },
    lineSpacingRatio: avgLineRatio
      ? {
          measurable: true,
          value: avgLineRatio,
          displayValue: `${avgLineRatio}×`,
          source: 'DOCX w:spacing/@w:line',
        }
      : {
          measurable: false,
          value: null,
          displayValue: 'not measurable from this file',
          source: 'DOCX XML',
        },
    paragraphGapConsistency:
      afterGapsPt.length > 0
        ? {
            measurable: true,
            value: 'Measured via w:spacing/@w:after',
            displayValue: `After-paragraph gaps: ${Math.min(...afterGapsPt)}–${Math.max(...afterGapsPt)} pt`,
            source: 'DOCX w:spacing',
          }
        : {
            measurable: false,
            value: null,
            displayValue: 'not measurable from this file',
            source: 'DOCX XML',
          },
    indentationAndBullets: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (unrendered DOCX)',
      source: 'DOCX XML',
    },
    dateAlignment: {
      measurable: false,
      value: null,
      displayValue: 'not measurable from this file (unrendered DOCX)',
      source: 'DOCX XML',
    },
    orphanHeadings: [],
    awkwardPageBreaks: [],
    pageFillNotes: [],
    longBullets: [],
    denseBlocks: [],
    hasColumnsOrSidebars: hasColumns,
    hasTables,
    hasTextBoxes,
    hasFloatingObjects,
    hasImagesOrIcons,
    hasHeaderFooterContact,
    hasLowContrastOrColorReliance: false,
    hasPdfTextLayer: true,
    logicalReadingOrder: !hasColumns && !hasTextBoxes,
  };

  return buildParsedResume({
    fileName,
    fileType: 'docx',
    fileSizeBytes: buffer.byteLength,
    pageTexts: pageTexts.filter(Boolean),
    lines,
    hyperlinks,
    isScannedOrImageOnly: false,
    ocrUsed: false,
    layoutMetrics,
  });
}
