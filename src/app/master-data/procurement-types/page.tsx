"use client";

import React, { useMemo } from "react";
import { FolderGit2 } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import {
  buildClassificationUsageCounts,
  normalizeLookupKey,
} from "@/lib/master-data-utils";

export default function MasterDataProcurementTypesPage() {
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    procurementTypes,
    refreshMasterDataSlice,
    addMasterDataProcurementType,
    updateMasterDataProcurementType,
    deleteMasterDataProcurementType,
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
      title="Master data tipe pengadaan"
      description="Metode pengadaan standar: tender lelang, Swakelola divisi teknik kebun, dan pembelian langsung."
      icon={FolderGit2}
      entitySingular="metode pengadaan"
      entityPlural="metode pengadaan"
      codeLabel="Kode metode"
      nameLabel="Nama metode pengadaan"
      descLabel="Penjelasan alur SOP"
      codePlaceholder="Contoh: PROC-DIRECT"
      namePlaceholder="Contoh: Swakelola Mandiri Divisi Teknik"
      descPlaceholder="Contoh: Proses pengadaan langsung untuk pekerjaan darurat di kebun"
      defaultCodePrefix="PROC"
      addButtonLabel="Tambah metode pengadaan"
      drawerCreateDesc="Atur kode, nama, dan alur SOP metode pengadaan barang dan jasa."
      drawerEditDesc="Perbarui kode, nama, atau penjelasan alur SOP metode pengadaan."
      items={procurementTypes || []}
      usageByKey={usage.byProcurementTypeName}
      getUsageKey={(item) => normalizeLookupKey(item.name)}
      isLoading={isLoading}
      loadError={loadError}
      tableDensity={tableDensity}
      canManageSystem={canManageSystem}
      onRetry={() => void handleRetryLoad()}
      onAdd={addMasterDataProcurementType}
      onUpdate={updateMasterDataProcurementType}
      onDelete={deleteMasterDataProcurementType}
    />
  );
}
