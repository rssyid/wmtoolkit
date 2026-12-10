"use client";

import React, { useMemo } from "react";
import { FolderGit2 } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useAppState } from "@/context/app-state-context";
import {
  buildClassificationUsageCounts,
  normalizeLookupKey,
} from "@/lib/master-data-utils";

export default function MasterDataProcurementTypesPage() {
  const {
    procurementTypes,
    projects,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataProcurementType,
    updateMasterDataProcurementType,
    deleteMasterDataProcurementType,
  } = useAppState();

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
      onRetry={() => void refreshFromDatabase()}
      onAdd={addMasterDataProcurementType}
      onUpdate={updateMasterDataProcurementType}
      onDelete={deleteMasterDataProcurementType}
    />
  );
}
