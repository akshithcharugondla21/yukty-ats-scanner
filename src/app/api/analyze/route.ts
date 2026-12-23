import { NextRequest, NextResponse } from 'next/server';
import { BENCHMARK_JD_TEXT } from '@/lib/fixtures/benchmark';
import { parseJobDescription } from '@/lib/jd/parser';
import {
  parseCleanBenchmarkFixture,
  parseResumeFile,
  parseResumeText,
  parseUploadedResumeFixture,
} from '@/lib/parsers/resumeParser';
import { validateUploadedFile } from '@/lib/parsers/validateFile';
import { evaluateResumeWithRubricV1 } from '@/lib/scoring/rubricV1';
import { savePrivateScan } from '@/lib/storage/scanStore';
import type { JdRequirement, ParsedJobDescription } from '@/lib/types';

export const runtime = 'nodejs';

function applyCustomRequirements(
  jd: ParsedJobDescription | null,
  customJson: string | null
): ParsedJobDescription | null {
  if (!jd) return null;
  if (!customJson) return jd;
  try {
    const parsed = JSON.parse(customJson) as JdRequirement[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { ...jd, requirements: parsed };
    }
  } catch {
    // ignore malformed custom requirement override
  }
  return jd;
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') ?? '';

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      const fixture = form.get('fixture');
      const jdTextRaw = form.get('jdText');
      const resumeTextRaw = form.get('resumeText');
      const customReqsRaw = form.get('customRequirements');

      const jdText = typeof jdTextRaw === 'string' ? jdTextRaw : '';
      let parsedJd = jdText.trim() ? parseJobDescription(jdText) : null;
      parsedJd = applyCustomRequirements(
        parsedJd,
        typeof customReqsRaw === 'string' ? customReqsRaw : null
      );

      let parsedResume;
      if (file instanceof File && file.size > 0) {
        const buffer = new Uint8Array(await file.arrayBuffer());
        const validation = await validateUploadedFile(buffer, file.name, file.type);
        if (!validation.ok) {
          return NextResponse.json(
            { error: validation.errorMessage, errorCode: validation.errorCode },
            { status: 400 }
          );
        }
        parsedResume = await parseResumeFile(buffer, file.name, file.type);
      } else if (fixture === 'uploaded') {
        parsedResume = parseUploadedResumeFixture();
        if (!jdTextRaw) parsedJd = parseJobDescription(BENCHMARK_JD_TEXT);
      } else if (fixture === 'benchmark') {
        parsedResume = parseCleanBenchmarkFixture();
        if (!jdTextRaw) parsedJd = parseJobDescription(BENCHMARK_JD_TEXT);
      } else if (typeof resumeTextRaw === 'string' && resumeTextRaw.trim()) {
        parsedResume = parseResumeText(resumeTextRaw, 'edited-resume.txt');
      } else {
        return NextResponse.json(
          { error: 'Please upload a PDF/DOCX resume or choose a demo fixture.' },
          { status: 400 }
        );
      }

      const report = evaluateResumeWithRubricV1(parsedResume, parsedJd);
      const saved = savePrivateScan(report);
      return NextResponse.json({ report: { ...report, id: saved.id }, expiresAtIso: saved.expiresAtIso });
    }

    const body = (await req.json()) as {
      fixture?: 'uploaded' | 'benchmark';
      resumeText?: string;
      fileName?: string;
      jdText?: string;
      customRequirements?: JdRequirement[];
    };

    let parsedJd =
      typeof body.jdText === 'string' && body.jdText.trim()
        ? parseJobDescription(body.jdText)
        : null;
    if (parsedJd && Array.isArray(body.customRequirements) && body.customRequirements.length > 0) {
      parsedJd = { ...parsedJd, requirements: body.customRequirements };
    }

    let parsedResume;
    if (body.fixture === 'uploaded') {
      parsedResume = parseUploadedResumeFixture();
      if (body.jdText === undefined) parsedJd = parseJobDescription(BENCHMARK_JD_TEXT);
    } else if (body.fixture === 'benchmark') {
      parsedResume = parseCleanBenchmarkFixture();
      if (body.jdText === undefined) parsedJd = parseJobDescription(BENCHMARK_JD_TEXT);
    } else if (typeof body.resumeText === 'string' && body.resumeText.trim()) {
      parsedResume = parseResumeText(body.resumeText, body.fileName || 'resume-draft.txt');
    } else {
      return NextResponse.json(
        { error: 'No resume content or file provided.' },
        { status: 400 }
      );
    }

    const report = evaluateResumeWithRubricV1(parsedResume, parsedJd);
    const saved = savePrivateScan(report);
    return NextResponse.json({ report: { ...report, id: saved.id }, expiresAtIso: saved.expiresAtIso });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to process resume.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
