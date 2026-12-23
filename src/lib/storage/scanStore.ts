import type { AtsAuditReport } from '@/lib/types';

interface StoredScan {
  id: string;
  createdAtMs: number;
  expiresAtMs: number;
  report: AtsAuditReport;
}

const retentionHours = Number(process.env.SCAN_RETENTION_HOURS) || 24;
const TTL_MS = retentionHours * 60 * 60 * 1000;

const globalForStore = globalThis as unknown as {
  __clearmatchStore?: Map<string, StoredScan>;
};

const scanMap: Map<string, StoredScan> =
  globalForStore.__clearmatchStore ?? new Map<string, StoredScan>();
globalForStore.__clearmatchStore = scanMap;

function pruneExpired(): void {
  const now = Date.now();
  for (const [id, entry] of scanMap.entries()) {
    if (entry.expiresAtMs <= now) {
      scanMap.delete(id);
    }
  }
}

export function savePrivateScan(report: AtsAuditReport): { id: string; expiresAtIso: string } {
  pruneExpired();
  const id = `scan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const expiresAtMs = now + TTL_MS;
  const storedReport: AtsAuditReport = { ...report, id };
  scanMap.set(id, { id, createdAtMs: now, expiresAtMs, report: storedReport });
  return { id, expiresAtIso: new Date(expiresAtMs).toISOString() };
}

export function getPrivateScan(id: string): AtsAuditReport | null {
  pruneExpired();
  return scanMap.get(id)?.report ?? null;
}

export function listPrivateScans(): { id: string; fileName: string; targetRole: string; overallScore: number; scanDateIso: string }[] {
  pruneExpired();
  return Array.from(scanMap.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .map((s) => ({
      id: s.id,
      fileName: s.report.fileName,
      targetRole: s.report.targetRole,
      overallScore: s.report.overallScore,
      scanDateIso: s.report.scanDateIso,
    }));
}

export function deletePrivateScan(id: string): boolean {
  return scanMap.delete(id);
}

export function clearAllPrivateScans(): number {
  const count = scanMap.size;
  scanMap.clear();
  return count;
}
