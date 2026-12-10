# Panduan Deployment WM-Toolkit ke Vercel

Dokumen ini berisi panduan dan daftar periksa (*checklist*) untuk men-deploy aplikasi **WM-Toolkit** ke **Vercel** langsung dari repositori GitHub `https://github.com/rssyid/wmtoolkit`.

---

## 1. Prasyarat

1. Kode terbaru sudah berada di branch `main` repositori GitHub `rssyid/wmtoolkit`.
2. Akun **Vercel** yang terhubung ke akun GitHub `rssyid`.
3. Instance database **PostgreSQL** (disarankan **Neon Serverless PostgreSQL** di region Asia Tenggara / Singapura agar dekat dengan region `sin1` di `vercel.json`).
4. (Disarankan untuk fitur unggah berkas hingga 15 MB) Akun dan bucket **Cloudflare R2** (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)), atau secara opsional kredensial **Google Drive API** sebagai alternatif/tautan (lihat [docs/GOOGLE-DRIVE-SETUP.md](GOOGLE-DRIVE-SETUP.md)).

---

## 2. Import Proyek di Vercel Dashboard

1. Masuk ke [Vercel Dashboard](https://vercel.com/new) dan pilih **Add New... > Project**.
2. Pilih repositori GitHub **`rssyid/wmtoolkit`**, lalu klik **Import**.
3. Pastikan konfigurasi build berikut terdeteksi atau disetel secara manual pada bagian **Build and Deployment**:
   - **Framework Preset:** `Next.js`
   - **Root Directory:** `./`
   - **Install Command:** `pnpm install` (otomatis terdeteksi dari `pnpm-lock.yaml`; script `postinstall` akan menjalankan `prisma generate`)
   - **Build Command:** `pnpm run build` (otomatis menjalankan `prisma generate && next build`)
   - **Node.js Version:** `24.x` (sesuai `engines.node: "24.x"` di `package.json`)
   - **Function Region:** `sin1` (Singapura, sudah dideklarasikan di `vercel.json`)
4. **Jangan langsung klik Deploy** sebelum mengisi seluruh **Environment Variables** pada langkah berikutnya.

---

## 3. Matriks Environment Variables Vercel

Tambahkan variabel berikut pada **Project Settings > Environment Variables** untuk environment **Production** dan **Preview**:

### A. Variabel Wajib

| Nama Variabel | Keterangan | Contoh / Catatan |
| --- | --- | --- |
| `DATABASE_URL` | Connection string PostgreSQL pooled (`-pooler`) untuk serverless | `postgresql://user:pass@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require` |
| `AUTH_SECRET` | Secret key NextAuth v5 (minimal 32 karakter acak) | Buat dengan `openssl rand -base64 32` |
| `NEXTAUTH_SECRET` | Samakan nilainya dengan `AUTH_SECRET` | Buat dengan `openssl rand -base64 32` |
| `CRON_SECRET` | Token rahasia pelindung endpoint cron `/api/cron/check-deadlines` | String acak minimal 32 karakter; dikirim otomatis oleh Vercel Cron sebagai `Bearer <CRON_SECRET>` |

### B. Variabel Disarankan

| Nama Variabel | Keterangan | Contoh / Catatan |
| --- | --- | --- |
| `DIRECT_URL` | Connection string langsung (non-pooler) untuk `prisma db push` atau migrasi | `postgresql://user:pass@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require` |
| `NEXTAUTH_URL` | URL domain produksi aplikasi (Set pada environment **Production** saja) | `https://wmtoolkit.vercel.app` (URL Preview `*.vercel.app` didukung otomatis oleh `trustHost: true` di `src/auth.config.ts`) |
| `DEFAULT_USER_PASSWORD` | Password awal saat Admin membuat pengguna baru atau reset password | Ganti dengan kata sandi kuat khusus produksi |
| `PERF_WARN_THRESHOLD_MS` | (Opsional) Ambang batas log peringatan `[PERF-SLOW]` dalam milidetik | Default `500` ms pada `src/server/perf-logger.ts` |

### C. Penyimpanan Berkas Cloud (Cloudflare R2 - Rekomendasi Utama)

Tambahkan 4 variabel berikut untuk mengaktifkan unggah berkas hingga 15 MB langsung ke bucket **Cloudflare R2** (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)):

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`

### D. Integrasi Google Drive API (Opsional - Alternatif / Tautan Lama)

- **Pilihan A (OAuth 2.0 User Delegation - Akun Pribadi/Workspace):**
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_REFRESH_TOKEN`
  - `GOOGLE_DRIVE_FOLDER_ID`
- **Pilihan B (Service Account - Google Workspace Organisasi):**
  - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
  - `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (tempel utuh termasuk `-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n`)
  - `GOOGLE_DRIVE_FOLDER_ID`

> **Catatan `pnpm` & Corepack:** `pnpm-lock.yaml` menggunakan `lockfileVersion: 9.0` yang kompatibel dengan Corepack/pnpm bawaan Vercel. Anda hanya perlu menambahkan `ENABLE_EXPERIMENTAL_COREPACK=1` jika di kemudian hari menambahkan field `"packageManager": "pnpm@12.x.x"` pada `package.json`.

---

## 4. Sinkronisasi Database Produksi (Sebelum Akses Pertama)

Pastikan skema Prisma sudah diterapkan ke database PostgreSQL produksi sebelum pengguna login pertama kali:

```powershell
# Gunakan connection string database produksi pada shell atau .env sementara
pnpm run db:push
```

Apabila database produksi masih kosong (belum memiliki akun Administrator dan data induk awal), jalankan seed satu kali:

```powershell
pnpm run db:seed
```

*(Khusus lingkungan staging/preview untuk demonstrasi, Anda dapat mengisi 8 proyek contoh secara opsional dengan `pnpm run db:seed:demo`; jangan jalankan perintah demo pada database produksi aktif.)*

---

## 5. Pengaturan Vercel Cron & Batasan Operasional

1. **Vercel Cron Job (`/api/cron/check-deadlines`):**
   - Berkas `vercel.json` menjadwalkan pemeriksaan keterlambatan proyek dan pengingat tenggat H-3/H-1 setiap hari pukul `01:00 UTC` (`08:00 WIB`) dengan ekspresi `0 1 * * *` (kompatibel paket Vercel Hobby maupun Pro).
   - Vercel otomatis menyertakan header `Authorization: Bearer <CRON_SECRET>` apabila variabel `CRON_SECRET` sudah disetel di Environment Variables.
2. **Batas Ukuran Upload Serverless (4,5 MB) vs Cloudflare R2 Presigned Upload (15 MB):**
   - Jika menggunakan **Cloudflare R2** dengan CORS Policy aktif (lihat [docs/CLOUDFLARE-R2-SETUP.md](CLOUDFLARE-R2-SETUP.md)), berkas diunggah langsung dari browser ke R2 melalui `/api/upload/presign` sehingga **mendukung hingga 15 MB** tanpa terkena batas payload Vercel.
   - Jika menggunakan jalur server proxy `/api/upload` (misal Google Drive atau fallback tanpa CORS R2), **Vercel Serverless Functions** membatasi ukuran payload HTTP request body sebesar **4,5 MB** (di atas 4,5 MB ditolak `413 FUNCTION_PAYLOAD_TOO_LARGE`).

---

## 6. Checklist Smoke Test Pasca-Deploy

Setelah klik **Deploy** di Vercel dan status deployment berubah menjadi **Ready**:

1. **Cek Koneksi Database:** Buka `https://<domain-anda>.vercel.app/api/health` dan pastikan mengembalikan HTTP `200 OK` dengan JSON `{"status":"sehat"}` beserta header `Server-Timing`.
2. **Cek Autentikasi & Tema:** Buka `https://<domain-anda>.vercel.app/login`, masuk menggunakan akun terdaftar, pastikan diarahkan ke `/dashboard`, lalu uji perpindahan **Light Mode** dan **Dark Mode**.
3. **Cek Cron Endpoint:** Uji endpoint cron secara manual menggunakan curl/PowerShell dengan `CRON_SECRET`:
   ```powershell
   Invoke-RestMethod -Uri "https://<domain-anda>.vercel.app/api/cron/check-deadlines" -Headers @{ Authorization = "Bearer <CRON_SECRET>" }
   ```
   Pastikan respons mengembalikan status `200 OK`.
4. **Cek Unggah Lampiran (Cloudflare R2 / Google Drive):** Uji unggah berkas dari panel berkas proyek (`<= 15 MB` untuk Cloudflare R2 presigned URL, atau `< 4,5 MB` bila memakai fallback proxy Google Drive) dan pastikan pratinjau (`/api/files/[fileId]/preview`) serta unduhan (`/api/files/[fileId]/download`) berfungsi normal.
5. **Verifikasi CI GitHub Actions:** Pastikan workflow `.github/workflows/ci.yml` pada branch `main` (Node `24.x` dan `pnpm` 12) lulus untuk seluruh tahap `prisma:generate`, `typecheck`, `lint`, `test`, dan `build`.
