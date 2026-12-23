import { NextRequest, NextResponse } from 'next/server';
import {
  buildEditedResumeLines,
  generateAtsDocx,
  generateAtsPdf,
  generateMarkdownReport,
  type ExportOptions,
} from '@/lib/export/exporters';
import type { AtsAuditReport, EditableBlock, ParsedResume } from '@/lib/types';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      format: 'pdf' | 'docx' | 'markdown';
      parsedResume?: ParsedResume;
      editableBlocks?: EditableBlock[];
      report?: AtsAuditReport;
      exportOptions?: ExportOptions;
    };

    if (body.format === 'markdown') {
      if (!body.report) {
        return NextResponse.json({ error: 'Audit report missing for Markdown export.' }, { status: 400 });
      }
      const md = generateMarkdownReport(body.report);
      return new NextResponse(md, {
        status: 200,
        headers: {
          'Content-Type': 'text/markdown; charset=utf-8',
          'Content-Disposition': `attachment; filename="clearmatch-ats-report.md"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (!body.parsedResume) {
      return NextResponse.json({ error: 'Parsed resume data missing for export.' }, { status: 400 });
    }

    const lines = buildEditedResumeLines(
      body.parsedResume,
      body.editableBlocks ?? [],
      body.exportOptions
    );

    const safeBaseName =
      (body.parsedResume.contact.name || 'resume')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || 'resume';

    if (body.format === 'pdf') {
      const pdfBytes = await generateAtsPdf(lines);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${safeBaseName}_clearmatch_ats.pdf"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    if (body.format === 'docx') {
      const docxBuffer = await generateAtsDocx(lines);
      return new NextResponse(new Uint8Array(docxBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'Content-Disposition': `attachment; filename="${safeBaseName}_clearmatch_ats.docx"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json({ error: 'Unsupported export format.' }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Export failed.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
