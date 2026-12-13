"use client";

import React, { useMemo } from "react";
import { Tags } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { buildClassificationUsageCounts } from "@/lib/master-data-utils";

export default function MasterDataProjectCategoriesPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    projectCategories,
    refreshMasterDataSlice,
    addMasterDataProjectCategory,
    updateMasterDataProjectCategory,
    deleteMasterDataProjectCategory,
  } = useMasterDataState();
  const { projects, refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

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
      onRetry={() => void handleRetryLoad()}
      onAdd={addMasterDataProjectCategory}
      onUpdate={updateMasterDataProjectCategory}
      onDelete={deleteMasterDataProjectCategory}
    />
  );
}
