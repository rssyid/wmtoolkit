import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import "dotenv/config";
import { syncStandardMasterData } from "../src/server/admin-maintenance";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

/**
 * Seeding Master Data untuk Produksi:
 * Menginisialisasi pondasi operasional standar (Wilayah, PT, Kebun, Blok, Material, Rekanan,
 * Akun Pengguna default, Matriks Approval, Kategori/Tipe, dan Pengaturan Notifikasi).
 * TIDAK menginjeksi proyek demo percontohan, sehingga aplikasi siap dipakai bersih (0 proyek).
 */
export async function seedDatabase() {
  console.log("[SEED] Mulai sinkronisasi Master Data & Akun Default (Clean Production Mode)...");
  await syncStandardMasterData(prisma);
  console.log("Seeding Master Data selesai 100%! Sistem siap digunakan untuk produksi (0 demo projects).");
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].replace(/\\/g, "/").endsWith("prisma/seed.ts") ||
    process.argv[1].replace(/\\/g, "/").endsWith("seed.ts"));

if (isDirectExecution) {
  seedDatabase()
    .catch((e) => {
      console.error("Error saat seeding:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
      await pool.end();
    });
}
