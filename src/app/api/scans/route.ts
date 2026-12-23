import { NextResponse } from 'next/server';
import { clearAllPrivateScans, listPrivateScans } from '@/lib/storage/scanStore';

export async function GET() {
  return NextResponse.json({ scans: listPrivateScans() });
}

export async function DELETE() {
  const deleted = clearAllPrivateScans();
  return NextResponse.json({ deleted, message: 'All stored scan records deleted from private memory.' });
}
