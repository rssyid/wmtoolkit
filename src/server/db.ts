import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function resolvePoolMax(): number {
  const raw = process.env.PG_POOL_MAX;
  if (raw) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
      return parsed;
    }
  }
  return process.env.NODE_ENV === "production" ? 5 : 10;
}

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Variabel lingkungan DATABASE_URL belum dikonfigurasi.");
  }

  // Handle sslmode & channel_binding compatibility with pg Pool
  const pool = new Pool({
    connectionString,
    max: resolvePoolMax(),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  });

  // Mencegah uncaught exception saat koneksi idle diputus oleh serverless Neon
  pool.on("error", (err) => {
    console.warn("Peringatan koneksi idle PostgreSQL Pool:", err.message);
  });

  const adapter = new PrismaPg(pool, {
    onPoolError: (err) => {
      console.warn("Peringatan PrismaPg adapter pool:", err.message);
    },
  });
  return new PrismaClient({ adapter });
}

export const db = globalForPrisma.prisma ?? createPrismaClient();

// Selalu cache instance prisma pada globalThis agar digunakan kembali pada warm container serverless
globalForPrisma.prisma = db;
