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
      title="Master data kategori proyek"
      description="Kelompok pekerjaan teknik perkebunan, seperti bangunan air, tanggul, desilting, jembatan, dan jalan."
      icon={Tags}
      entitySingular="kategori proyek"
      entityPlural="kategori proyek"
      codeLabel="Kode kategori"
      nameLabel="Nama kategori"
      descLabel="Deskripsi dan ruang lingkup"
      codePlaceholder="Contoh: CAT-BA"
      namePlaceholder="Contoh: Bangunan Air"
      descPlaceholder="Contoh: Infrastruktur pintu air, klep otomatis, saluran, dan water intake"
      defaultCodePrefix="CAT"
      addButtonLabel="Tambah kategori proyek"
      drawerCreateDesc="Tentukan kode dan nama kategori pekerjaan untuk mengelompokkan proyek kebun."
      drawerEditDesc="Perbarui kode, nama, atau ruang lingkup kategori pekerjaan teknik."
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
