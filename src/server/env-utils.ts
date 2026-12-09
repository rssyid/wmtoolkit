/**
 * Menormalkan variabel lingkungan teks dari tanda kutip atau spasi berlebih.
 */
export function cleanEnvValue(value?: string | null): string | undefined {
  if (!value) return undefined;
  let cleaned = value.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || undefined;
}

/**
 * Memeriksa apakah kredensial Google Drive (OAuth2 atau Service Account) tersedia di env
 * tanpa mengimpor modul berat `googleapis`.
 */
export function isGoogleDriveEnvConfigured(): boolean {
  const hasOAuth = Boolean(
    cleanEnvValue(process.env.GOOGLE_CLIENT_ID) &&
      cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET) &&
      cleanEnvValue(process.env.GOOGLE_REFRESH_TOKEN)
  );
  if (hasOAuth) return true;

  const serviceAccountEmail = cleanEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL);
  const privateKey = cleanEnvValue(process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY);
  return Boolean(serviceAccountEmail && privateKey);
}
