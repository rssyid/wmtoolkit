/**
 * Menghasilkan nomor dokumen berikutnya yang aman dari tabrakan urutan
 * dengan mengambil angka trailing maksimum dari seluruh nomor eksisting + 1.
 */
export function generateNextDocNumber(
  prefix: string,
  existingNumbers: Array<string | null | undefined>,
  padLength = 4,
  year: number = new Date().getFullYear()
): string {
  const fullPrefix = `${prefix}-${year}-`;
  let maxSeq = 0;

  for (const raw of existingNumbers) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed.toUpperCase().startsWith(fullPrefix.toUpperCase())) continue;
    const suffix = trimmed.slice(fullPrefix.length);
    const match = suffix.match(/^(\d+)/);
    if (match?.[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  const nextSeq = Math.max(1, maxSeq + 1);
  return `${fullPrefix}${String(nextSeq).padStart(padLength, "0")}`;
}
