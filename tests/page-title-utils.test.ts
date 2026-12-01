import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolvePageLabel,
  resolvePageTitle,
} from "@/lib/page-title-utils";

describe("page-title-utils", () => {
  const sampleProjects = [
    { id: "prj-1", code: "PRJ-2026-001" },
    { id: "prj-2", code: "PRJ-2026-002" },
  ];

  it("menghasilkan judul baku WM Toolkit - [Page] untuk rute utama", () => {
    assert.equal(resolvePageTitle("/"), "WM Toolkit - Dashboard");
    assert.equal(resolvePageTitle("/dashboard"), "WM Toolkit - Dashboard");
    assert.equal(resolvePageTitle("/login"), "WM Toolkit - Login");
    assert.equal(resolvePageTitle("/notifications"), "WM Toolkit - Notifikasi & EWS");
    assert.equal(resolvePageTitle("/reports"), "WM Toolkit - Laporan Portofolio");
    assert.equal(resolvePageTitle("/reports/"), "WM Toolkit - Laporan Portofolio");
    assert.equal(resolvePageTitle("/workspace"), "WM Toolkit - Portofolio Proyek");
    assert.equal(resolvePageTitle("/workspace/new"), "WM Toolkit - Buat Proyek Baru");
    assert.equal(resolvePageTitle("/guide"), "WM Toolkit - Panduan PIC");
    assert.equal(resolvePageTitle("/settings"), "WM Toolkit - Pengaturan");
  });

  it("menangani rute Master Data dan sub-rutenya", () => {
    assert.equal(resolvePageTitle("/master-data"), "WM Toolkit - Master Data");
    assert.equal(
      resolvePageTitle("/master-data/locations"),
      "WM Toolkit - Organisasi & Kebun"
    );
    assert.equal(
      resolvePageTitle("/master-data/materials"),
      "WM Toolkit - Katalog Material"
    );
    assert.equal(
      resolvePageTitle("/master-data/approval-matrix"),
      "WM Toolkit - Matriks Approval"
    );
    assert.equal(
      resolvePageTitle("/master-data/unknown"),
      "WM Toolkit - Master Data"
    );
  });

  it("menangani detail proyek dan sub-halaman proyek dengan/tanpa match proyek", () => {
    assert.equal(
      resolvePageTitle("/workspace/prj-1", sampleProjects),
      "WM Toolkit - PRJ-2026-001"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-1/afce", sampleProjects),
      "WM Toolkit - Otorisasi AFCE (PRJ-2026-001)"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-1/procurement", sampleProjects),
      "WM Toolkit - Pengadaan Barang & Jasa (PRJ-2026-001)"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-unknown", sampleProjects),
      "WM Toolkit - Detail Proyek"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-unknown/afce", sampleProjects),
      "WM Toolkit - Otorisasi AFCE"
    );
  });

  it("memberikan fallback aman untuk rute tidak dikenal", () => {
    assert.equal(resolvePageLabel("/tidak-ada"), "Halaman Tidak Ditemukan");
    assert.equal(
      resolvePageTitle("/tidak-ada"),
      "WM Toolkit - Halaman Tidak Ditemukan"
    );
  });
});
