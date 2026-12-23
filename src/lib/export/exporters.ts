import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { AtsAuditReport, EditableBlock, ParsedResume } from '@/lib/types';

export interface ExportOptions {
  removeSuspiciousMetaSections?: boolean;
  removeDuplicateLinks?: boolean;
  removePortfolioPlaceholder?: boolean;
}

export function buildEditedResumeLines(
  parsedResume: ParsedResume,
  editableBlocks: EditableBlock[],
  options: ExportOptions = {
    removeSuspiciousMetaSections: true,
    removeDuplicateLinks: true,
    removePortfolioPlaceholder: true,
  }
): string[] {
  const acceptedByOriginal = new Map<string, string>();
  for (const block of editableBlocks) {
    if (block.status === 'accepted' || block.status === 'custom') {
      acceptedByOriginal.set(block.originalText.trim(), block.currentText.trim());
    }
  }

  const outputLines: string[] = [];
  let skipSection = false;
  let summaryInjected = false;

  const summarySec = parsedResume.sections.find((s) => s.type === 'summary');
  const originalSummaryJoined = summarySec?.lines.join(' ').trim() ?? '';
  const summaryEdit = acceptedByOriginal.get(originalSummaryJoined);

  for (let i = 0; i < parsedResume.lines.length; i++) {
    const line = parsedResume.lines[i];
    const trimmed = line.text.trim();

    if (line.isHeading && i > 0) {
      if (options.removeSuspiciousMetaSections && /benchmark\s+test\s+note/i.test(trimmed)) {
        skipSection = true;
        continue;
      }
      skipSection = false;
    }

    if (skipSection) continue;

    // Handle summary block replacement if accepted
    if (summarySec && summaryEdit && summarySec.lines.includes(trimmed)) {
      if (!summaryInjected) {
        outputLines.push(summaryEdit);
        summaryInjected = true;
      }
      continue;
    }

    // Handle duplicate GitHub or portfolio placeholder in Additional Information
    if (
      options.removeDuplicateLinks &&
      parsedResume.contact.duplicateLinks.length > 0 &&
      /^GitHub\s*:/i.test(trimmed)
    ) {
      continue;
    }
    if (options.removePortfolioPlaceholder && /^Portfolio\s*:\s*Available upon request/i.test(trimmed)) {
      continue;
    }

    // Handle bullet replacement if accepted
    const bulletMatch = trimmed.match(/^([•●◦▪▫\-*])\s+(.*)$/);
    if (bulletMatch) {
      const replacement = acceptedByOriginal.get(bulletMatch[2].trim());
      if (replacement) {
        outputLines.push(`• ${replacement}`);
        continue;
      }
    }

    outputLines.push(trimmed);
  }

  return outputLines;
}

function sanitizeForWinAnsi(text: string): string {
  return text
    .replace(/[●◦▪▫‣⁃]/g, '•')
    .replace(/[→⇒]/g, '->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^\x20-\x7E\xA0-\xFF•–—‘’“”™€]/g, ' ');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = sanitizeForWinAnsi(text).split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateAtsPdf(lines: string[]): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612; // 8.5 in
  const pageHeight = 792; // 11 in
  const marginX = 46; // ~0.64 in
  const marginTop = 44;
  const marginBottom = 42;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isName = i === 0;
    const isHeading =
      i > 0 && /^[A-Z][A-Z0-9 &/\-]{3,45}$/.test(line) && !line.includes('@');
    const isBullet = line.startsWith('• ');

    if (isName) {
      ensureSpace(24);
      page.drawText(sanitizeForWinAnsi(line), {
        x: marginX,
        y,
        size: 16,
        font: fontBold,
        color: rgb(0.08, 0.14, 0.25),
      });
      y -= 18;
      continue;
    }

    if (isHeading) {
      y -= 6;
      ensureSpace(18);
      page.drawText(sanitizeForWinAnsi(line), {
        x: marginX,
        y,
        size: 10.5,
        font: fontBold,
        color: rgb(0.09, 0.22, 0.42),
      });
      y -= 4;
      page.drawLine({
        start: { x: marginX, y },
        end: { x: pageWidth - marginX, y },
        thickness: 0.6,
        color: rgb(0.8, 0.85, 0.91),
      });
      y -= 11;
      continue;
    }

    const bodySize = 9.5;
    const lineHeight = 12.2;
    const maxChars = isBullet ? 94 : 98;
    const wrapped = wrapText(isBullet ? line.slice(2) : line, maxChars);

    for (let w = 0; w < wrapped.length; w++) {
      ensureSpace(lineHeight);
      const xOffset = isBullet ? marginX + 12 : marginX;
      if (isBullet && w === 0) {
        page.drawText('•', {
          x: marginX + 2,
          y,
          size: bodySize,
          font: fontRegular,
          color: rgb(0.15, 0.2, 0.28),
        });
      }
      page.drawText(wrapped[w], {
        x: xOffset,
        y,
        size: bodySize,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.22),
      });
      y -= lineHeight;
    }
  }

  return pdfDoc.save();
}

export async function generateAtsDocx(lines: string[]): Promise<Buffer> {
  const children: Paragraph[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isName = i === 0;
    const isHeading =
      i > 0 && /^[A-Z][A-Z0-9 &/\-]{3,45}$/.test(line) && !line.includes('@');
    const isBullet = line.startsWith('• ');

    if (isName) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: line,
              bold: true,
              size: 32,
              font: 'Calibri',
              color: '13294B',
            }),
          ],
        })
      );
      continue;
    }

    if (isHeading) {
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 60 },
          children: [
            new TextRun({
              text: line,
              bold: true,
              size: 22,
              font: 'Calibri',
              color: '1E3A8A',
            }),
          ],
        })
      );
      continue;
    }

    if (isBullet) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 40, line: 276 },
          children: [
            new TextRun({
              text: line.slice(2),
              size: 21,
              font: 'Calibri',
              color: '1E293B',
            }),
          ],
        })
      );
      continue;
    }

    children.push(
      new Paragraph({
        spacing: { after: 50, line: 276 },
        children: [
          new TextRun({
            text: line,
            size: 21,
            font: 'Calibri',
            color: '1E293B',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 936, // 0.65 in
              right: 936,
              bottom: 936,
              left: 936,
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

export function generateMarkdownReport(report: AtsAuditReport): string {
  const lines: string[] = [
    `# ClearMatch ATS Audit Report`,
    ``,
    `- **File:** ${report.fileName}`,
    `- **Target Role:** ${report.targetRole}`,
    `- **Scan Date:** ${report.scanDateIso}`,
    `- **Rubric Version:** ${report.rubricVersion}`,
    `- **Overall Score:** ${report.overallScore} / 100 (${report.rawScoreExact.toFixed(2)} exact) — **${report.scoreLabel}**`,
    `- **Parsing Confidence:** ${report.parsingConfidence}%`,
    `- **Disclaimer:** ${report.disclaimer}`,
    ``,
    `## Score Breakdown`,
    `| Category | Earned | Possible | Deduction | Calculation |`,
    `| --- | ---: | ---: | ---: | --- |`,
  ];

  for (const cat of report.categories) {
    lines.push(
      `| ${cat.name} | ${cat.evaluated ? cat.earnedPoints.toFixed(2) : 'N/A'} | ${
        cat.evaluated ? cat.possiblePoints : 'Not evaluated'
      } | ${cat.evaluated ? `-${cat.deductionPoints.toFixed(2)}` : '—'} | ${cat.calculationFormula} |`
    );
  }

  lines.push(``, `## Category Deductions & Evidence`);
  for (const cat of report.categories) {
    if (!cat.evaluated || cat.deductions.length === 0) continue;
    lines.push(`### ${cat.name} (-${cat.deductionPoints.toFixed(2)} pts)`);
    for (const d of cat.deductions) {
      lines.push(`- **[-${d.amount.toFixed(2)}]** (${d.location}) ${d.reason} — *Evidence:* ${d.evidence}`);
    }
  }

  if (report.keywordMatches.length > 0) {
    lines.push(``, `## Job Description Keyword Coverage`);
    for (const k of report.keywordMatches) {
      lines.push(
        `- **${k.term}** (${k.category}, weight ${k.weight}) → **${k.status}** (${k.earnedWeight}/${k.weight}): ${k.explanation}`
      );
    }
  }

  if (report.grammarIssues.length > 0) {
    lines.push(``, `## Grammar, Style & Clarity Issues`);
    for (const g of report.grammarIssues) {
      lines.push(
        `- **[${g.severity.toUpperCase()}] ${g.issueType}** @ ${g.exactLocation}: "${g.originalPhrase}" → *Suggested:* "${g.suggestedRevision}" (${g.explanation})`
      );
    }
  }

  return lines.join('\n');
}
