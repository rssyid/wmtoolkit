/**
 * Mengamankan nilai sel CSV dari serangan CSV Formula Injection dan melakukan
 * pengutipan standar RFC 4180 bila diperlukan.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "");
  const isPureNumber = typeof value === "number" && Number.isFinite(value);
  const needsFormulaGuard =
    !isPureNumber && (/^[\s]*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw));
  const neutralized = needsFormulaGuard ? `'${raw}` : raw;
  if (
    needsFormulaGuard ||
    neutralized.includes(",") ||
    neutralized.includes('"') ||
    neutralized.includes("\n") ||
    neutralized.includes("\r")
  ) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
