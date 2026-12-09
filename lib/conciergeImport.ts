import { normalizeConciergePhone } from "./concierge";
export type ConciergeImportRow = { guestName: string; phone: string; maxGuest: number };
export function prepareConciergeImport(rows: Record<string, unknown>[], existing: { phone: string | null }[]) {
  const valid: ConciergeImportRow[] = [], issues: string[] = [];
  if (rows.length > 500) throw new Error("Maksimal 500 baris per file.");
  const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
  const seen = new Set(existing.map(g => normalizeConciergePhone(g.phone)).filter(Boolean));
  for (const [i, row] of rows.entries()) {
    const cells = Object.fromEntries(Object.entries(row).map(([k, v]) => [key(k), String(v ?? "").trim()]));
    const guestName = cells.namatamu || cells.nama || cells.guestname || "";
    const rawPhone = cells.nomorwhatsapp || cells.nomorwa || cells.nomorhp || cells.phone || "";
    const phone = normalizeConciergePhone(rawPhone);
    const count = cells.jumlahtamu || cells.maksimalkehadiran || cells.makshadir || cells.maxguest || "";
    const maxGuest = Number(count);
    if (!guestName || guestName.length > 160 || !phone || !Number.isInteger(maxGuest) || maxGuest < 1 || maxGuest > 10) {
      issues.push(`Baris ${i + 2}: isi nama, nomor HP valid, dan kapasitas 1–10.`); continue;
    }
    if (seen.has(phone)) { issues.push(`Baris ${i + 2}: nomor sudah ada atau duplikat.`); continue; }
    seen.add(phone); valid.push({ guestName, phone, maxGuest });
  }
  return { rows: valid, issues };
}
