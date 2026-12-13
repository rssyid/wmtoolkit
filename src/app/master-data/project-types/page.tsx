"use client";

import React, { useMemo } from "react";
import { Layers } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  buildClassificationUsageCounts,
  normalizeLookupKey,
} from "@/lib/master-data-utils";

export default function MasterDataProjectTypesPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    projectTypes,
    refreshMasterDataSlice,
    addMasterDataProjectType,
    updateMasterDataProjectType,
    deleteMasterDataProjectType,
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
      title="Master data tipe proyek"
      description="Klasifikasi lingkup pekerjaan fisik kebun, pengadaan material, dan paket terpadu."
      icon={Layers}
      entitySingular="tipe proyek"
      entityPlural="tipe proyek"
      codeLabel="Kode tipe"
      nameLabel="Nama tipe proyek"
      descLabel="Ruang lingkup dan deskripsi"
      codePlaceholder="Contoh: PT-CIVIL"
      namePlaceholder="Contoh: Pekerjaan Sipil Jalan dan Jembatan"
      descPlaceholder="Contoh: Pekerjaan konstruksi fisik infrastruktur kebun dan belanja modal"
      defaultCodePrefix="PT"
      addButtonLabel="Tambah tipe proyek"
      drawerCreateDesc="Tambahkan tipe proyek untuk menyeragamkan alur AFCE dan pengadaan."
      drawerEditDesc="Perbarui kode, nama, atau ruang lingkup tipe proyek."
      items={projectTypes || []}
      usageByKey={usage.byProjectTypeName}
      getUsageKey={(item) => normalizeLookupKey(item.name)}
      isLoading={isLoading}
      loadError={loadError}
      tableDensity={tableDensity}
      canManageSystem={canManageSystem}
      onRetry={() => void handleRetryLoad()}
      onAdd={addMasterDataProjectType}
      onUpdate={updateMasterDataProjectType}
      onDelete={deleteMasterDataProjectType}
    />
  );
}
