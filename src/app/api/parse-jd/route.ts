import { NextRequest, NextResponse } from 'next/server';
import { parseJobDescription } from '@/lib/jd/parser';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { jdText?: string };
    const jdText = typeof body.jdText === 'string' ? body.jdText : '';
    if (!jdText.trim()) {
      return NextResponse.json({ parsedJobDescription: null });
    }
    if (jdText.length > 50_000) {
      return NextResponse.json(
        { error: 'Job description exceeds 50,000 characters.' },
        { status: 400 }
      );
    }
    const parsedJobDescription = parseJobDescription(jdText);
    return NextResponse.json({ parsedJobDescription });
  } catch {
    return NextResponse.json(
      { error: 'Failed to parse job description.' },
      { status: 400 }
    );
  }
}
