# Panduan deployment WM-Toolkit ke Vercel

Dokumen ini memandu tim menyiapkan, men-deploy, dan memverifikasi aplikasi WM-Toolkit di Vercel dari repositori GitHub `https://github.com/rssyid/wmtoolkit`.

---

## 1. Prasyarat

1. Kode terbaru sudah berada pada branch `main` di repositori GitHub `rssyid/wmtoolkit`.
2. Akun Vercel sudah terhubung dengan akun GitHub `rssyid`.
3. Database PostgreSQL sudah aktif (disarankan Neon Serverless PostgreSQL di region Asia Tenggara atau Singapura agar dekat dengan region fungsi `sin1` di `vercel.json`).
4. Bucket Cloudflare R2 sudah siap untuk mendukung unggah berkas hingga 15 MB (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)), atau kredensial Google Drive API tersedia sebagai jalur alternatif (lihat [docs/GOOGLE-DRIVE-SETUP.md](GOOGLE-DRIVE-SETUP.md)).

---

## 2. Import proyek di Vercel Dashboard

1. Buka [Vercel Dashboard](https://vercel.com/new), lalu pilih `Add New... > Project`.
2. Pilih repositori `rssyid/wmtoolkit`, lalu klik `Import`.
3. Pastikan pengaturan build pada bagian `Build and Deployment` sesuai nilai berikut:
   - Framework Preset: `Next.js` (Next.js `15.5.29`)
   - Root Directory: `./`
   - Install Command: `pnpm install` (terdeteksi otomatis dari `pnpm-lock.yaml`; script `postinstall` menjalankan `prisma generate` satu kali)
   - Build Command: `pnpm run build` (menjalankan `prisma generate && next build`)
   - Node.js Version: `24.x` (sesuai `engines.node: "24.x"` di `package.json`)
   - Function Region: `sin1` (Singapura, sudah diatur pada `vercel.json`)
4. Jangan klik `Deploy` sebelum mengisi seluruh Environment Variables pada langkah berikutnya.

---

## 3. Matriks Environment Variables Vercel

Tambahkan variabel berikut di `Project Settings > Environment Variables` untuk lingkungan Production dan Preview.

### A. Variabel wajib

| Nama variabel | Keterangan | Contoh atau catatan |
|---|---|---|
| `DATABASE_URL` | Connection string PostgreSQL pooled (`-pooler`) untuk runtime serverless dan `prisma7.config.ts` | `postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require` |
| `AUTH_SECRET` | Kunci rahasia NextAuth v5 minimal 32 karakter acak | Buat dengan `openssl rand -base64 32` |
| `NEXTAUTH_SECRET` | Samakan nilainya dengan `AUTH_SECRET` | Buat dengan `openssl rand -base64 32` |
| `CRON_SECRET` | Token rahasia pelindung endpoint cron `/api/cron/check-deadlines` | String acak minimal 32 karakter; dikirim Vercel Cron sebagai `Bearer <CRON_SECRET>` |

> Catatan `DATABASE_URL` dan Prisma `7.10.1`: berkas `prisma7.config.ts` membaca `DATABASE_URL` secara langsung dan tidak memakai variabel `DIRECT_URL`. Jika Anda menjalankan perubahan skema berat dari komputer lokal, pasang sementara connection string non-pooler Neon pada variabel `DATABASE_URL` saat mengeksekusi perintah Prisma CLI.

### B. Variabel operasional dan pengaman produksi

| Nama variabel | Keterangan | Contoh atau catatan |
|---|---|---|
| `NEXTAUTH_URL` | URL domain produksi aplikasi (pasang di environment Production saja) | `https://wmtoolkit.vercel.app` (URL Preview `*.vercel.app` didukung otomatis oleh `trustHost: true` di `src/auth.config.ts`) |
| `DEFAULT_USER_PASSWORD` | Kata sandi awal saat Admin membuat akun baru atau mereset kata sandi | Isi kata sandi kuat khusus produksi; jika kosong, sistem membuat kata sandi acak |
| `PG_POOL_MAX` | Batas koneksi maksimal PostgreSQL Pool per instance (`1` sampai `20`) | Default `5` di produksi dan `10` di lokal |
| `PERF_WARN_THRESHOLD_MS` | Ambang batas log peringatan `[PERF-SLOW]` dalam milidetik | Default `500` ms pada `src/server/perf-logger.ts` |
| `ALLOW_PROD_DEMO_RESET` | Pengaman aksi hapus data demo, muat data demo, dan reset transaksi produksi | Biarkan kosong atau `"false"` di produksi; ubah ke `"true"` hanya sementara jika Admin infrastruktur memang mengizinkan tindakan tersebut |

### C. Penyimpanan berkas cloud (Cloudflare R2 - pilihan utama)

Pasang variabel berikut untuk mengaktifkan unggah berkas hingga 15 MB langsung ke bucket Cloudflare R2 (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)):

- `STORAGE_PROVIDER` (opsional: `"r2"` atau `"google_drive"`; jika kosong, sistem otomatis memilih R2 lalu Google Drive)
- `R2_ACCOUNT_ID`
- `R2_ENDPOINT` (opsional: URL endpoint kustom S3/R2; default otomatis `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`)
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`

### D. Integrasi Google Drive API (opsional - jalur alternatif)

- `GOOGLE_DRIVE_AUTH_MODE` (opsional: `"oauth2"` atau `"service_account"`; default otomatis memprioritaskan `oauth2`)
- Pilihan A (OAuth 2.0 User Delegation untuk akun pribadi atau Workspace):
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_REFRESH_TOKEN`
  - `GOOGLE_DRIVE_FOLDER_ID`
- Pilihan B (Service Account untuk Google Workspace organisasi):
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
  - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (tempel utuh termasuk `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n`)
  - `GOOGLE_DRIVE_FOLDER_ID`

> Catatan `pnpm` dan Corepack: `pnpm-lock.yaml` memakai `lockfileVersion: 9.0` yang kompatibel dengan Corepack dan `pnpm` 12 di Vercel. Anda hanya perlu menambahkan `ENABLE_EXPERIMENTAL_COREPACK=1` apabila menambahkan field `"packageManager"` pada `package.json`.

---

## 4. Sinkronisasi database produksi (sebelum akses pertama)

Terapkan skema Prisma `7.10.1` (`39` model termasuk `WorkItemWeeklyEntry`, `ReportingCalendarSetting`, `ReportingWeekDefinition`, `StorageObject`, dan `RateLimitBucket`, serta `11` enum) ke PostgreSQL produksi sebelum pengguna login pertama kali:

```powershell
# Gunakan connection string database produksi pada shell atau .env sementara
pnpm run db:push
```

Jika database produksi masih kosong dan belum memiliki akun Administrator serta data induk awal, jalankan seed satu kali (`prisma7.config.ts` otomatis menunjuk ke `prisma/seed.ts`):

```powershell
pnpm run db:seed
```

Khusus lingkungan staging atau preview demonstrasi, Anda dapat mengisi 8 proyek contoh dengan `pnpm run db:seed:demo`. Jangan jalankan skrip data demo pada database produksi aktif.

---

## 5. Pengaturan Vercel Cron dan batasan operasional

1. Vercel Cron Job (`/api/cron/check-deadlines`):
   - Berkas `vercel.json` menjadwalkan pemeriksaan proyek terlambat, pengingat tenggat H-3 serta H-1, dan pembersihan berkas `StorageObject` R2 berstatus `PENDING` lebih tua dari 24 jam setiap hari pukul `01.00 UTC` (`08.00 WIB`) dengan ekspresi `0 1 * * *`.
   - Vercel otomatis mengirim header `Authorization: Bearer <CRON_SECRET>` setelah variabel `CRON_SECRET` terpasang.
2. Batas ukuran unggah serverless (`4,5 MB`) terhadap Cloudflare R2 presigned upload (`15 MB`):
   - Dengan Cloudflare R2 dan kebijakan CORS aktif (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)), browser mengunggah berkas langsung lewat `/api/upload/presign` hingga `15 MB` tanpa terkena batas payload Vercel, disertai validasi magic bytes objek R2 dan registri `StorageObject`.
   - Pada jalur server proxy `/api/upload` (Google Drive atau fallback R2), Vercel Serverless Functions membatasi payload body sebesar `4,5 MB` (berkas lebih besar ditolak dengan kode `413 FUNCTION_PAYLOAD_TOO_LARGE`).

---

## 6. Daftar periksa smoke test pasca-deploy

Setelah deployment Vercel berstatus `Ready`, lakukan pemeriksaan berikut secara berurutan:

1. Cek koneksi database: buka `https://<domain-anda>.vercel.app/api/health` dan pastikan respons berstatus `200 OK` dengan JSON `{"status":"sehat"}` serta header `Server-Timing`.
2. Cek autentikasi dan tema: buka `https://<domain-anda>.vercel.app/login`, masuk memakai akun terdaftar, pastikan halaman mengarah ke `/dashboard`, lalu uji perpindahan Light Mode dan Dark Mode.
3. Cek endpoint cron: uji pemanggilan manual dengan PowerShell menggunakan `CRON_SECRET`:
   ```powershell
   Invoke-RestMethod -Uri "https://<domain-anda>.vercel.app/api/cron/check-deadlines" -Headers @{ Authorization = "Bearer <CRON_SECRET>" }
   ```
   Pastikan respons mengembalikan status `200 OK`.
4. Cek unggah lampiran: unggah berkas uji dari panel berkas proyek (`<= 15 MB` di Cloudflare R2 presigned URL atau `< 4,5 MB` di fallback Google Drive), lalu pastikan pratinjau (`/api/files/[fileId]/preview`) dan unduhan (`/api/files/[fileId]/download`) berjalan normal.
5. Verifikasi CI GitHub Actions: pastikan workflow `.github/workflows/ci.yml` di branch `main` (Node `24.x`, `pnpm` 12) lulus seluruh tahap `pnpm install` (1 kali `prisma generate`), `typecheck`, `typecheck:scripts`, `lint` (ESLint CLI), `test`, dan `pnpm exec next build`.
