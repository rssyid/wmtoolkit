import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildPrimaryAfceByProject,
  selectPrimaryAfce,
  selectPrimaryAfceForProject,
  type AfceSelectable,
} from "@/lib/afce-selection";

interface SampleAfce extends AfceSelectable {
  id: string;
  projectId: string;
}

describe("afce-selection", () => {
  it("memprioritaskan AFCE pengganti aktif di atas AFCE lama yang Rejected", () => {
    const list: SampleAfce[] = [
      {
        id: "afce-old-rejected",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-001",
        status: "Rejected",
        createdAt: "2026-01-10T08:00:00.000Z",
        deletedAt: null,
      },
      {
        id: "afce-new-draft",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-002",
        status: "Draft",
        createdAt: "2026-01-20T08:00:00.000Z",
        deletedAt: null,
      },
    ];

    assert.equal(selectPrimaryAfce(list)?.id, "afce-new-draft");
  });

  it("mendukung enum DB REJECTED dan tidak tertutup meski nomor AFCE lama lebih besar", () => {
    const list: SampleAfce[] = [
      {
        id: "afce-old-rejected-db",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-999",
        status: "REJECTED",
        createdAt: "2026-01-01T08:00:00.000Z",
        deletedAt: null,
      },
      {
        id: "afce-replacement-pending",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-001",
        status: "PENDING_APPROVAL",
        createdAt: "2026-01-15T08:00:00.000Z",
        deletedAt: null,
      },
    ];

    assert.equal(selectPrimaryAfce(list)?.id, "afce-replacement-pending");
  });

  it("memilih AFCE aktif terbaru berdasarkan createdAt lalu afceNumber", () => {
    const byCreatedAt: SampleAfce[] = [
      {
        id: "a1",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-010",
        status: "Pending Approval",
        createdAt: "2026-02-01T00:00:00.000Z",
      },
      {
        id: "a2",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-002",
        status: "Approved",
        createdAt: "2026-03-01T00:00:00.000Z",
      },
    ];
    assert.equal(selectPrimaryAfce(byCreatedAt)?.id, "a2");

    const byNumberOnly: SampleAfce[] = [
      { id: "n1", projectId: "prj-1", afceNumber: "AFCE-2026-002", status: "Draft" },
      { id: "n2", projectId: "prj-1", afceNumber: "AFCE-2026-010", status: "Approved" },
      { id: "n3", projectId: "prj-1", afceNumber: "AFCE-2026-005", status: "Pending Approval" },
    ];
    assert.equal(selectPrimaryAfce(byNumberOnly)?.id, "n2");
  });

  it("melakukan fallback ke AFCE Rejected terbaru bila tidak ada AFCE aktif lain", () => {
    const onlyRejected: SampleAfce[] = [
      {
        id: "rej-1",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-001",
        status: "Rejected",
        createdAt: "2026-01-05T00:00:00.000Z",
      },
      {
        id: "rej-2",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-002",
        status: "Rejected",
        createdAt: "2026-01-12T00:00:00.000Z",
      },
    ];

    assert.equal(selectPrimaryAfce(onlyRejected)?.id, "rej-2");
  });

  it("mengabaikan AFCE arsip (deletedAt) kecuali allowArchivedFallback aktif", () => {
    const archivedOnly: SampleAfce[] = [
      {
        id: "arch-1",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-001",
        status: "Approved",
        deletedAt: "2026-02-01T00:00:00.000Z",
      },
      {
        id: "arch-2",
        projectId: "prj-1",
        afceNumber: "AFCE-2026-002",
        status: "Draft",
        deletedAt: "2026-02-10T00:00:00.000Z",
      },
    ];

    assert.equal(selectPrimaryAfce(archivedOnly), undefined);
    assert.equal(
      selectPrimaryAfce(archivedOnly, { allowArchivedFallback: true })?.id,
      "arch-2"
    );
  });

  it("mengelompokkan dan memilih AFCE utama lintas proyek dengan benar", () => {
    const mixed: SampleAfce[] = [
      { id: "p1-rej", projectId: "p1", afceNumber: "AFCE-001", status: "Rejected" },
      { id: "p1-new", projectId: "p1", afceNumber: "AFCE-002", status: "Approved" },
      { id: "p2-rej", projectId: "p2", afceNumber: "AFCE-003", status: "Rejected" },
      { id: "p3-del", projectId: "p3", afceNumber: "AFCE-004", status: "Approved", deletedAt: "2026-01-01" },
    ];

    assert.equal(selectPrimaryAfceForProject(mixed, "p1")?.id, "p1-new");
    assert.equal(selectPrimaryAfceForProject(mixed, "p2")?.id, "p2-rej");
    assert.equal(selectPrimaryAfceForProject(mixed, "p3"), undefined);

    const byProject = buildPrimaryAfceByProject(mixed);
    assert.equal(byProject.get("p1")?.id, "p1-new");
    assert.equal(byProject.get("p2")?.id, "p2-rej");
    assert.equal(byProject.has("p3"), false);
  });
});
