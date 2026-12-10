# Panduan Pengaturan Penyimpanan Berkas Cloudflare R2 (WM-Toolkit)

Dokumen ini memandu pengaturan **Cloudflare R2** sebagai penyimpanan berkas proyek WM-Toolkit (dokumen BAST, PR/PO/SPK, bukti AFCE SAP, foto progres lapangan, gambar DED/DWG).

---

## 1. Keunggulan Cloudflare R2 untuk WM-Toolkit

1. **Gratis hingga 10 GB/bulan & Bebas Biaya Egress:** Kuota gratis 10 GB penyimpanan standar dan 1 juta operasi tulis per bulan, tanpa biaya bandwidth unduhan.
2. **Bebas Batas 4,5 MB Vercel (Mendukung hingga 15 MB):** Berkas diunggah langsung dari browser ke R2 menggunakan **Presigned PUT URL** (berdurasi 5 menit), sehingga tidak terpotong batas payload 4,5 MB pada Vercel Serverless Functions.
3. **Bucket Tetap Private & Aman:** Akses publik R2 tidak perlu dibuka. Seluruh pratinjau (`/api/files/[fileId]/preview`) dan unduhan (`/api/files/[fileId]/download`) memeriksa login NextAuth serta kepemilikan PT/proyek pengguna (`authorizeStorageFileAccess`).
4. **Pengiriman Efisien & Hemat Bandwidth:** Unduhan objek R2 mengembalikan **HTTP `307` redirect ke Presigned GET URL berdurasi 60 detik** langsung ke R2, sementara endpoint pratinjau mendukung **`ETag` + `304 Not Modified`** (`Cache-Control: private, max-age=300, must-revalidate`) dan metrik `Server-Timing`.
5. **Proteksi Rate Limit & Validasi Ketat:** Permintaan presigned upload dibatasi maksimal **30 unggahan per 5 menit per pengguna**, disertai validasi tipe MIME kanonik, ekstensi (`pdf`, `png`, `jpg`, `jpeg`, `webp`, `doc`, `docx`, `xls`, `xlsx`, `csv`, `txt`, `dwg`), dan pengecekan magic bytes pada unggahan server.
6. **Tanpa Token Kedaluwarsa:** Tidak memerlukan OAuth Consent Screen atau pembaruan token tiap 7 hari.

---

## 2. Langkah Pengaturan di Cloudflare Dashboard

### Langkah 1: Buat Bucket R2
1. Login ke **[Cloudflare Dashboard](https://dash.cloudflare.com/)**.
2. Di bilah samping kiri, pilih **R2 Object Storage** (aktifkan layanan R2 bila baru pertama kali).
3. Klik **Create bucket**.
4. Masukkan nama bucket, misalnya: `wm-toolkit-files`.
5. Pada pilihan lokasi (*Location*), pilih **Automatic** (atau **Asia-Pacific (APAC)** agar dekat dengan pengguna Indonesia/Singapura).
6. Klik **Create bucket**.
7. Biarkan akses publik (**Public Development URL / Custom Domain**) dalam keadaan **nonaktif (Private)**.

### Langkah 2: Catat Account ID & Buat R2 API Token
1. Pada halaman utama **R2 Object Storage**, salin **Account ID** Anda (terlihat di panel kanan *Account Details*, panjang 32 karakter heksadesimal) untuk variabel `R2_ACCOUNT_ID`.
2. Klik **Manage R2 API Tokens** > **Create API token**.
3. Isi konfigurasi token:
   - **Token name:** `wm-toolkit-r2-upload`
   - **Permissions:** pilih **Object Read & Write**
   - **Specify bucket(s):** pilih **Apply to specific buckets only** > centang `wm-toolkit-files`
   - **TTL:** pilih **Forever** (atau sesuai kebijakan keamanan internal)
4. Klik **Create API Token**.
5. Salin nilai berikut sebelum menutup halaman:
   - **Access Key ID** -> isi ke `R2_ACCESS_KEY_ID`
   - **Secret Access Key** -> isi ke `R2_SECRET_ACCESS_KEY`

### Langkah 3: Konfigurasi CORS Policy (Wajib untuk Upload Langsung hingga 15 MB)
Agar browser dapat mengunggah berkas langsung ke Cloudflare R2 lewat Presigned URL dari `localhost` maupun domain Vercel Anda:

1. Buka bucket `wm-toolkit-files` di Cloudflare Dashboard.
2. Masuk ke tab **Settings** > cari bagian **CORS Policy** > klik **Add CORS policy** (atau **Edit**).
3. Tempel konfigurasi JSON berikut (sesuaikan domain produksi Vercel Anda):
```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://*.vercel.app"
    ],
    "AllowedMethods": [
      "PUT",
      "GET",
      "HEAD"
    ],
    "AllowedHeaders": [
      "Content-Type"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```
*(Jika menggunakan domain khusus selain `*.vercel.app`, tambahkan URL lengkapnya ke `AllowedOrigins`, misal `"https://pm.perusahaan.co.id"`).*
4. Klik **Save**.

---

## 3. Konfigurasi Environment Variables

### A. Pada `.env` Lokal
Tambahkan 4 variabel berikut ke file `.env` proyek:
```env
R2_ACCOUNT_ID="32_karakter_account_id_cloudflare_anda"
R2_ACCESS_KEY_ID="access_key_id_r2_anda"
R2_SECRET_ACCESS_KEY="secret_access_key_r2_anda"
R2_BUCKET_NAME="wm-toolkit-files"
```

### B. Pada Vercel Dashboard (Produksi & Preview)
1. Buka proyek di **[Vercel Dashboard](https://vercel.com)** > **Settings** > **Environment Variables**.
2. Tambahkan keempat variabel (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`) untuk **Production** dan **Preview**.
3. Klik **Save**, lalu lakukan **Redeploy** agar deployment terbaru memuat variabel R2.

*(Catatan: Saat variabel R2 terisi, WM-Toolkit otomatis memprioritaskan Cloudflare R2 untuk unggah berkas baru, sementara tautan Google Drive yang sudah ada di database tetap dapat dibuka normal.)*

---

## 4. Uji Koneksi & Upload End-to-End

Jalankan perintah berikut di terminal lokal setelah mengisi `.env`:

```bash
pnpm exec tsx scripts/test-r2-storage.ts
```

Skrip akan menguji:
1. Ketersediaan 4 variabel lingkungan R2
2. Akses bucket (`HeadBucket`)
3. Pembuatan Presigned PUT URL & unggah berkas uji
4. Unduh kembali untuk verifikasi isi & hapus berkas uji otomatis.

---

## 5. Troubleshooting Umum

| Gejala / Galat | Penyebab Utama | Langkah Penyelesaian |
| --- | --- | --- |
| `NoSuchBucket` | Nama `R2_BUCKET_NAME` tidak cocok dengan bucket di Cloudflare | Pastikan ejaan `R2_BUCKET_NAME` sama persis dengan nama bucket R2 |
| `AccessDenied` / `InvalidAccessKeyId` | Token salah atau izin tidak mencakup *Object Read & Write* | Periksa `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, dan buat ulang token dengan izin **Object Read & Write** |
| Unggah berkas > 4 MB gagal dengan galat CORS | CORS Policy bucket R2 belum menyertakan origin `localhost:3000` atau domain Vercel | Tempel JSON CORS Policy pada Langkah 3 di atas ke **Bucket Settings > CORS Policy** |
| Berkas lama Google Drive tidak terbuka | Tautan Drive lama tetap memanggil Google Drive API | Pastikan tombol **Tautkan Google Drive** memakai tautan `https://drive.google.com/...` yang valid |
