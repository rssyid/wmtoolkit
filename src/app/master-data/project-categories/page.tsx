"use client";

import React, { useMemo } from "react";
import { Tags } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useAppState } from "@/context/app-state-context";
import { buildClassificationUsageCounts } from "@/lib/master-data-utils";

export default function MasterDataProjectCategoriesPage() {
  const {
    projectCategories,
    projects,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataProjectCategory,
    updateMasterDataProjectCategory,
    deleteMasterDataProjectCategory,
  } = useAppState();

  const usage = useMemo(() => buildClassificationUsageCounts(projects), [projects]);

  return (
    <ClassificationMasterView
      title="Master Data Kategori Proyek"
      description="Daftar pengelompokan pekerjaan teknik perkebunan (Bangunan Air, Tanggul, Desilting, Jembatan, Jalan)."
      icon={Tags}
      entitySingular="Kategori Proyek"
      entityPlural="Kategori Proyek"
      codeLabel="Kode Kategori"
      nameLabel="Nama Kategori"
      descLabel="Deskripsi & Ruang Lingkup"
      codePlaceholder="Contoh: CAT-BA, CAT-TGL, CAT-DSL"
      namePlaceholder="Contoh: Bangunan Air"
      descPlaceholder="Contoh: Infrastruktur pintu air, klep otomatis, saluran, dan water intake..."
      defaultCodePrefix="CAT"
      addButtonLabel="Tambah Kategori Proyek"
      drawerCreateDesc="Tentukan kode dan nama kategori pekerjaan teknik untuk pengelompokan proyek kebun."
      drawerEditDesc="Perbarui kode, nama, atau deskripsi ruang lingkup kategori pekerjaan teknik."
      items={projectCategories || []}
      usageByKey={usage.byCategoryId}
      getUsageKey={(item) => item.id}
      isLoading={isLoading}
      loadError={loadError}
      tableDensity={tableDensity}
      canManageSystem={canManageSystem}
      onRetry={() => void refreshFromDatabase()}
      onAdd={addMasterDataProjectCategory}
      onUpdate={updateMasterDataProjectCategory}
      onDelete={deleteMasterDataProjectCategory}
    />
  );
}
