import "dotenv/config";
import { db } from "../src/server/db";
import { deleteAllTransactionTablesTx } from "../src/server/admin-maintenance";
import { cleanupAllStorageObjectsTx } from "../src/server/document-attachments";

async function clearDemoTransactions() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_DEMO_RESET !== "true"
  ) {
    console.error(
      "[BLOCKED] Pembersihan data transaksi demo dinonaktifkan di lingkungan produksi demi menjaga data operasional. Setel ALLOW_PROD_DEMO_RESET=true hanya jika izin sementara memang diperlukan."
    );
    process.exitCode = 1;
    return;
  }

  console.log("[CLEAN] Memulai pembersihan data transaksi demo dari PostgreSQL (audit_logs tetap terjaga)...\n");

  try {
    const storageCleanup = await db.$transaction(async (tx) => {
      const cleanup = await cleanupAllStorageObjectsTx(tx);
      await deleteAllTransactionTablesTx(tx);
      return cleanup;
    });

    if (storageCleanup.fileIds.length > 0) {
      const physicalResult = await storageCleanup.deletePhysicalFiles();
      console.log(
        `- Terhapus objek penyimpanan fisik: ${physicalResult.deletedCount}/${storageCleanup.fileIds.length}`
      );
    }

    // Verifikasi Master Data dan Audit Log tetap aman
    const [
      userCount,
      regionCount,
      companyCount,
      locationCount,
      blockCount,
      matCount,
      supCount,
      ruleCount,
      auditLogCount,
    ] = await Promise.all([
      db.user.count(),
      db.region.count(),
      db.company.count(),
      db.estateLocation.count(),
      db.estateBlock.count(),
      db.materialCatalogItem.count(),
      db.supplier.count(),
      db.approvalMatrixRule.count(),
      db.auditLog.count(),
    ]);

    console.log("[OK] MASTER DATA & AUDIT LOG TETAP UTUH:");
    console.log(`   - Akun Pengguna Aktif: ${userCount}`);
    console.log(`   - Wilayah (Regions): ${regionCount}`);
    console.log(`   - Perusahaan (PT): ${companyCount}`);
    console.log(`   - Unit Kebun (Locations): ${locationCount}`);
    console.log(`   - Blok Sawit: ${blockCount}`);
    console.log(`   - Katalog Material SAP: ${matCount}`);
    console.log(`   - Supplier Rekanan: ${supCount}`);
    console.log(`   - Aturan Matriks Approval: ${ruleCount}`);
    console.log(`   - Catatan Audit Log: ${auditLogCount}`);

    console.log("\n[DONE] Data transaksi demo bersih. Master Data dan Audit Log tetap utuh.");
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Gagal membersihkan data transaksi demo:", message);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}

void clearDemoTransactions();
