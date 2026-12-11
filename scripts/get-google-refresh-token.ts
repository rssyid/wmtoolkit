import "dotenv/config";
import { google } from "googleapis";
import * as http from "http";
import * as url from "url";

/**
 * Script pembantu untuk mendapatkan GOOGLE_REFRESH_TOKEN untuk akun personal (@gmail.com)
 * Jalankan: pnpm exec tsx scripts/get-google-refresh-token.ts [CLIENT_ID] [CLIENT_SECRET]
 */
async function main() {
  const clientId = (process.argv[2] || process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.argv[3] || process.env.GOOGLE_CLIENT_SECRET || "").trim();

  if (!clientId || !clientSecret) {
    console.log("=================================================================");
    console.log("Cara Penggunaan Generator OAuth 2.0 Refresh Token (Akun Personal)");
    console.log("=================================================================");
    console.log("1. Buat OAuth 2.0 Client ID bertipe 'Web application' di Google Cloud Console:");
    console.log("   - Authorized redirect URIs: http://localhost:3099/oauth2callback");
    console.log("2. Pastikan OAuth Consent Screen sudah diubah ke 'In production' (Publish App)");
    console.log("   agar refresh token tidak kedaluwarsa otomatis setelah 7 hari.");
    console.log("3. Jalankan perintah:");
    console.log("   pnpm exec tsx scripts/get-google-refresh-token.ts <CLIENT_ID> <CLIENT_SECRET>");
    console.log("   (atau isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di .env lalu jalankan tanpa argumen)");
    console.log("=================================================================\n");
    return;
  }

  if (clientId === clientSecret || clientSecret.includes(".apps.googleusercontent.com")) {
    console.error("[WARN] PERINGATAN: Client Secret yang dimasukkan sama dengan Client ID!");
    console.error("Parameter 1: Client ID (berakhiran .apps.googleusercontent.com)");
    console.error("Parameter 2: Client Secret (biasanya berawalan GOCSPX-...)");
    console.error("\nSilakan salin Client Secret dari Google Cloud Console dan coba kembali.\n");
    return;
  }

  const redirectUri = "http://localhost:3099/oauth2callback";
  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: ["https://www.googleapis.com/auth/drive"],
  });

  console.log("[INFO] Pastikan status OAuth consent screen di Google Cloud Console adalah 'In production' (Publish App)");
  console.log("       agar refresh token tidak hangus setelah 7 hari.\n");
  console.log("Buka URL berikut di browser Anda untuk memberikan izin akses Google Drive:\n");
  console.log(authUrl + "\n");
  console.log("Menunggu otorisasi di browser (localhost:3099)...");

  const server = http.createServer(async (req, res) => {
    try {
      if (!req.url || req.url === "/favicon.ico") {
        res.writeHead(404);
        res.end();
        return;
      }

      if (req.url.startsWith("/oauth2callback")) {
        const queryParams = new url.URL(req.url, "http://localhost:3099").searchParams;
        const code = queryParams.get("code");
        const error = queryParams.get("error");

        if (error) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(`<h1>Otorisasi Ditolak</h1><p>Pesan error: ${error}</p>`);
          console.error("[FAIL] Otorisasi ditolak oleh pengguna atau Google:", error);
          server.close();
          process.exit(1);
          return;
        }

        if (code) {
          try {
            const { tokens } = await oauth2Client.getToken(code);

            if (!tokens.refresh_token) {
              res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
              res.end(
                "<h1>Refresh Token Tidak Dikembalikan</h1><p>Cabut izin aplikasi di https://myaccount.google.com/permissions lalu ulangi skrip.</p>"
              );
              console.error("[FAIL] Google tidak mengembalikan refresh_token baru.");
              console.error(
                "[INFO] Cabut akses aplikasi WM-Toolkit di https://myaccount.google.com/permissions lalu jalankan ulang skrip ini."
              );
              server.close();
              process.exit(1);
              return;
            }

            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end("<h1>Otorisasi Berhasil!</h1><p>Anda dapat menutup tab ini dan kembali ke terminal Anda.</p>");

            console.log("\n========================================================");
            console.log("[PASS] BERHASIL MENDAPATKAN REFRESH TOKEN!");
            console.log("========================================================");
            console.log(`GOOGLE_CLIENT_ID="${clientId}"`);
            console.log(`GOOGLE_CLIENT_SECRET="${clientSecret}"`);
            console.log(`GOOGLE_REFRESH_TOKEN="${tokens.refresh_token}"`);
            console.log("========================================================");
            console.log("Salin ketiga baris di atas ke file .env lokal dan Vercel Environment Variables!\n");

            server.close();
            process.exit(0);
          } catch (tokenErr: unknown) {
            const tokenMsg = tokenErr instanceof Error ? tokenErr.message : String(tokenErr);
            res.writeHead(500, { "Content-Type": "text/html; charset=utf-8" });
            res.end(`<h1>Gagal Mendapatkan Token</h1><p>${tokenMsg}</p>`);
            console.error("[FAIL] Gagal menukar kode otorisasi:", tokenMsg);
            console.error("[INFO] Pastikan Client Secret yang Anda masukkan benar!");
            server.close();
            process.exit(1);
          }
        }
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("Internal error: " + errMsg);
      }
      console.error("Error processing callback:", err);
    }
  });

  server.listen(3099);
}

main();
