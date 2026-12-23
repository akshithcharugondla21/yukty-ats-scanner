import { BENCHMARK_JD_TEXT } from '@/lib/fixtures/benchmark';
import { parseJobDescription } from '@/lib/jd/parser';
import { parseUploadedResumeFixture } from '@/lib/parsers/resumeParser';
import { evaluateResumeWithRubricV1 } from '@/lib/scoring/rubricV1';
import { ClearMatchWorkspace } from '@/components/ClearMatchWorkspace';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const parsedResume = parseUploadedResumeFixture();
  const parsedJd = parseJobDescription(BENCHMARK_JD_TEXT);
  const initialReport = evaluateResumeWithRubricV1(
    parsedResume,
    parsedJd,
    '2026-12-22T07:43:12.000Z'
  );

  return <ClearMatchWorkspace initialReport={initialReport} />;
}
