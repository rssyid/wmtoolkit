"use client";

import React, { useMemo } from "react";
import { Layers } from "lucide-react";
import { ClassificationMasterView } from "@/components/master-data";
import { useAppState } from "@/context/app-state-context";
import {
  buildClassificationUsageCounts,
  normalizeLookupKey,
} from "@/lib/master-data-utils";

export default function MasterDataProjectTypesPage() {
  const {
    projectTypes,
    projects,
    isLoading,
    loadError,
    refreshFromDatabase,
    tableDensity,
    canManageSystem,
    addMasterDataProjectType,
    updateMasterDataProjectType,
    deleteMasterDataProjectType,
  } = useAppState();

  const usage = useMemo(() => buildClassificationUsageCounts(projects), [projects]);

  return (
    <ClassificationMasterView
      title="Master Data Tipe Proyek"
      description="Klasifikasi lingkup pekerjaan fisik infrastruktur kebun, pengadaan material, dan paket terpadu."
      icon={Layers}
      entitySingular="Tipe Proyek"
      entityPlural="Tipe Proyek"
      codeLabel="Kode Tipe"
      nameLabel="Nama Tipe Proyek"
      descLabel="Ruang Lingkup & Deskripsi"
      codePlaceholder="Contoh: PT-CIVIL"
      namePlaceholder="Contoh: Pekerjaan Sipil Jalan & Jembatan"
      descPlaceholder="Jelaskan jenis pekerjaan fisik atau belanja modal yang termasuk..."
      defaultCodePrefix="PT"
      addButtonLabel="Tambah Tipe Proyek"
      drawerCreateDesc="Tambahkan klasifikasi tipe proyek untuk standarisasi alur AFCE dan pengadaan."
      drawerEditDesc="Perbarui kode, nama, atau ruang lingkup tipe proyek."
      items={projectTypes || []}
      usageByKey={usage.byProjectTypeName}
      getUsageKey={(item) => normalizeLookupKey(item.name)}
      isLoading={isLoading}
      loadError={loadError}
      tableDensity={tableDensity}
      canManageSystem={canManageSystem}
      onRetry={() => void refreshFromDatabase()}
      onAdd={addMasterDataProjectType}
      onUpdate={updateMasterDataProjectType}
      onDelete={deleteMasterDataProjectType}
    />
  );
}
