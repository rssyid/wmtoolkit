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
    assert.equal(resolvePageTitle("/"), "WM Toolkit - Dasbor");
    assert.equal(resolvePageTitle("/dashboard"), "WM Toolkit - Dasbor");
    assert.equal(resolvePageTitle("/login"), "WM Toolkit - Masuk");
    assert.equal(resolvePageTitle("/notifications"), "WM Toolkit - Notifikasi dan EWS");
    assert.equal(resolvePageTitle("/reports"), "WM Toolkit - Laporan portofolio");
    assert.equal(resolvePageTitle("/reports/"), "WM Toolkit - Laporan portofolio");
    assert.equal(resolvePageTitle("/workspace"), "WM Toolkit - Portofolio proyek");
    assert.equal(resolvePageTitle("/workspace/new"), "WM Toolkit - Buat proyek baru");
    assert.equal(resolvePageTitle("/guide"), "WM Toolkit - Panduan PIC");
    assert.equal(resolvePageTitle("/settings"), "WM Toolkit - Pengaturan");
  });

  it("menangani rute Master data dan sub-rutenya", () => {
    assert.equal(resolvePageTitle("/master-data"), "WM Toolkit - Master data");
    assert.equal(
      resolvePageTitle("/master-data/locations"),
      "WM Toolkit - Organisasi dan kebun"
    );
    assert.equal(
      resolvePageTitle("/master-data/materials"),
      "WM Toolkit - Katalog material"
    );
    assert.equal(
      resolvePageTitle("/master-data/users"),
      "WM Toolkit - Pengguna dan peran"
    );
    assert.equal(
      resolvePageTitle("/master-data/approval-matrix"),
      "WM Toolkit - Matriks persetujuan"
    );
    assert.equal(
      resolvePageTitle("/master-data/unknown"),
      "WM Toolkit - Master data"
    );
  });

  it("menangani detail proyek dan sub-halaman proyek dengan atau tanpa match proyek", () => {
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
      "WM Toolkit - Pengadaan barang dan jasa (PRJ-2026-001)"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-1/execution", sampleProjects),
      "WM Toolkit - Pelaksanaan dan Kurva-S (PRJ-2026-001)"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-unknown", sampleProjects),
      "WM Toolkit - Detail proyek"
    );
    assert.equal(
      resolvePageTitle("/workspace/prj-unknown/afce", sampleProjects),
      "WM Toolkit - Otorisasi AFCE"
    );
  });

  it("memberikan fallback aman untuk rute tidak dikenal", () => {
    assert.equal(resolvePageLabel("/tidak-ada"), "Halaman tidak ditemukan");
    assert.equal(
      resolvePageTitle("/tidak-ada"),
      "WM Toolkit - Halaman tidak ditemukan"
    );
  });
});
