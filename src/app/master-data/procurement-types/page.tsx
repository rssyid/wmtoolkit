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
      title="Master Data Tipe Pengadaan"
      description="Metode pengadaan standar: Tender Lelang, Swakelola Divisi Teknik Kebun, dan Pembelian Langsung."
      icon={FolderGit2}
      entitySingular="Metode Pengadaan"
      entityPlural="Metode Pengadaan"
      codeLabel="Kode Metode"
      nameLabel="Nama Metode Pengadaan"
      descLabel="Penjelasan Alur SOP"
      codePlaceholder="Contoh: PROC-DIRECT"
      namePlaceholder="Contoh: Swakelola Mandiri Divisi Teknik"
      descPlaceholder="Deskripsikan proses tender lelang, evaluasi, atau pembelian langsung..."
      defaultCodePrefix="PROC"
      addButtonLabel="Tambah Metode Pengadaan"
      drawerCreateDesc="Konfigurasi metode pengadaan barang dan jasa teknik kebun."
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
