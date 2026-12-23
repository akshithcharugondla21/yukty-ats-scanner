import { NextRequest, NextResponse } from 'next/server';
import { deletePrivateScan, getPrivateScan } from '@/lib/storage/scanStore';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const report = getPrivateScan(id);
  if (!report) {
    return NextResponse.json({ error: 'Scan record not found or expired.' }, { status: 404 });
  }
  return NextResponse.json({ report });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = deletePrivateScan(id);
  if (!removed) {
    return NextResponse.json({ error: 'Scan record not found.' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}
