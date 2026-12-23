import { describe, expect, it } from 'vitest';
import { BENCHMARK_JD_TEXT } from '@/lib/fixtures/benchmark';
import {
  buildEditedResumeLines,
  generateAtsDocx,
  generateAtsPdf,
  generateMarkdownReport,
} from '@/lib/export/exporters';
import { parseJobDescription } from '@/lib/jd/parser';
import { parseResumeFile, parseUploadedResumeFixture } from '@/lib/parsers/resumeParser';
import { evaluateResumeWithRubricV1 } from '@/lib/scoring/rubricV1';

describe('End-to-End Pipeline: Parse -> JD -> Score -> Accept Edits -> Re-Score -> Export PDF & DOCX', () => {
  it('completes full upload-to-export roundtrip and measures real PDF & DOCX layout metrics', async () => {
    // 1. Start from the uploaded 2-page Arjun Mehta resume and benchmark JD
    const initialParsed = parseUploadedResumeFixture();
    const jd = parseJobDescription(BENCHMARK_JD_TEXT);
    const initialReport = evaluateResumeWithRubricV1(
      initialParsed,
      jd,
      '2026-12-22T00:00:00.000Z'
    );

    expect(initialReport.overallScore).toBeLessThan(100);
    expect(initialReport.editableBlocks.length).toBeGreaterThan(0);

    // 2. Accept all suggested edits & cleanups (preserving truthful history)
    const acceptedBlocks = initialReport.editableBlocks.map((b) => ({
      ...b,
      status: 'accepted' as const,
      currentText: b.suggestedText,
    }));
    const editedLines = buildEditedResumeLines(initialParsed, acceptedBlocks, {
      removeSuspiciousMetaSections: true,
      removeDuplicateLinks: true,
      removePortfolioPlaceholder: true,
    });

    expect(editedLines.some((l) => /BENCHMARK TEST NOTE/i.test(l))).toBe(false);
    expect(editedLines.some((l) => /Available upon request/i.test(l))).toBe(false);

    // 3. Export clean ATS-friendly PDF & DOCX
    const pdfBytes = await generateAtsPdf(editedLines);
    const docxBuffer = await generateAtsDocx(editedLines);
    const mdReport = generateMarkdownReport(initialReport);

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    expect(docxBuffer.byteLength).toBeGreaterThan(2000);
    expect(mdReport).toContain('ClearMatch ATS Audit Report');

    // 4. Re-upload the exported PDF & DOCX back through our real file parsers and verify measurable geometry!
    const reparsedPdf = await parseResumeFile(
      new Uint8Array(pdfBytes),
      'arjun_clean.pdf',
      'application/pdf'
    );
    expect(reparsedPdf.isScannedOrImageOnly).toBe(false);
    expect(reparsedPdf.layoutMetrics.pageCount.measurable).toBe(true);
    expect(reparsedPdf.layoutMetrics.margins.measurable).toBe(true);
    expect(reparsedPdf.layoutMetrics.bodyFontSizePt.measurable).toBe(true);
    expect(reparsedPdf.contact.email).toBe('arjun.mehta@example.com');

    const reparsedDocx = await parseResumeFile(
      new Uint8Array(docxBuffer),
      'arjun_clean.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    expect(reparsedDocx.layoutMetrics.margins.measurable).toBe(true);
    expect(reparsedDocx.layoutMetrics.bodyFontSizePt.measurable).toBe(true);
    expect(reparsedDocx.contact.email).toBe('arjun.mehta@example.com');

    // 5. Re-score exported PDF and verify score improves after accepting cleanups
    const rescored = evaluateResumeWithRubricV1(reparsedPdf, jd, '2026-12-22T00:00:00.000Z');
    expect(rescored.rawScoreExact).toBeGreaterThan(initialReport.rawScoreExact);
  });
});
