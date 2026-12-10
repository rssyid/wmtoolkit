import { ZodError } from "zod";

/** Galat validasi bisnis yang pesannya aman ditampilkan langsung ke pengguna. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

/** Mengubah galat apa pun menjadi pesan Bahasa Indonesia yang aman ditampilkan ke pengguna. */
export function formatActionError(
  err: unknown,
  fallback = "Terjadi gangguan pada server. Coba beberapa saat lagi atau hubungi Admin."
): string {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    if (!first) return "Data yang dikirim tidak valid. Periksa kembali isian Anda lalu coba lagi.";
    const field = first.path.length > 0 ? `${first.path.join(".")}: ` : "";
    return `${field}${first.message}`;
  }
  if (err instanceof UserFacingError) {
    return err.message || fallback;
  }
  if (err instanceof Error) {
    if (err.message.startsWith("UNAUTHORIZED") || err.message.startsWith("FORBIDDEN")) {
      return err.message.replace(/^(UNAUTHORIZED|FORBIDDEN):\s*/, "");
    }
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      return "Data dengan kode atau nilai yang sama sudah ada. Gunakan nilai lain lalu coba lagi.";
    }
    if (code === "P2003") {
      const isDeleteOp =
        err.message.includes(".delete(") ||
        err.message.includes(".deleteMany(") ||
        /menghapus|mengarsipkan/i.test(fallback);
      return isDeleteOp
        ? "Data masih dipakai oleh data lain sehingga belum bisa diubah atau dihapus. Lepas atau arsipkan data yang terhubung terlebih dahulu."
        : "Data rujukan tidak ditemukan atau tidak valid. Periksa pilihan data Anda lalu coba lagi.";
    }
    if (code === "P2025") return "Data tidak ditemukan. Muat ulang halaman lalu coba lagi.";
    return fallback;
  }
  return fallback;
}
