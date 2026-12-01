import "dotenv/config";
import { db } from "../src/server/db";
import { seedDemoProjectsWithClient } from "../src/server/demo-projects-seed";

async function main() {
  console.log("[SEED DEMO] Memulai pengisian 8 proyek demo lengkap WM-Toolkit...\n");

  const summary = await seedDemoProjectsWithClient(db);
  const seededProjects = await db.project.findMany({
    orderBy: { projectCode: "asc" },
    select: {
      projectCode: true,
      name: true,
      status: true,
      progressPercent: true,
      ewsStatus: true,
      scheduleVarianceDays: true,
    },
  });

  console.log("Daftar Proyek Demo Tersimpan:");
  for (const p of seededProjects) {
    console.log(
      `- ${p.projectCode} | ${p.status.padEnd(11)} | ${String(p.progressPercent).padStart(3)}% | EWS: ${p.ewsStatus.padEnd(8)} | Var: +${p.scheduleVarianceDays} hr | ${p.name}`
    );
  }

  console.log("\nRingkasan Entitas:");
  console.log(`- Proyek: ${summary.projects}`);
  console.log(`- Item WBS: ${summary.workItems}`);
  console.log(`- Item BOQ: ${summary.boqItems}`);
  console.log(`- Revisi Jadwal: ${summary.revisions}`);
  console.log(`- Dokumen AFCE: ${summary.afces}`);
  console.log(`- PR / Eval Vendor / PO / GR / BAST: ${summary.prs} / ${summary.vendorEvaluations} / ${summary.pos} / ${summary.grs} / ${summary.goodsHandovers}`);
  console.log(`- USPK / Eval Teknis / SPK / PHO-FHO: ${summary.uspks} / ${summary.technicalEvaluations} / ${summary.spks} / ${summary.serviceHandovers}`);
  console.log(`- Log Progres: ${summary.progressLogs}`);
  console.log(`- Komentar Diskusi: ${summary.comments}`);
  console.log(`- Notifikasi: ${summary.notifications}`);
  console.log("\n[DONE] Seed 8 proyek demo selesai.");
}

main()
  .then(async () => {
    await db.$disconnect();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("[ERROR] Gagal menjalankan seed proyek demo:", error);
    await db.$disconnect();
    process.exit(1);
  });
