"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Globe2,
  Grid,
  MapPin,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MasterDataPageHeader } from "@/components/master-data/master-data-page-header";
import { LocationsEstatesTab } from "@/components/master-data/locations-estates-tab";
import { LocationsCompaniesTab } from "@/components/master-data/locations-companies-tab";
import { LocationsRegionsTab } from "@/components/master-data/locations-regions-tab";
import { LocationsBlocksTab } from "@/components/master-data/locations-blocks-tab";
import { useUserUiState } from "@/context/domains/user-ui-context";
import { useMasterDataState } from "@/context/domains/master-data-context";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { buildLocationUsageCounts } from "@/lib/master-data-utils";

type LocationTabKey = "estates" | "companies" | "regions" | "blocks";

const VALID_TABS: LocationTabKey[] = [
  "estates",
  "companies",
  "regions",
  "blocks",
];

function resolveLocationTab(param: string | null): LocationTabKey {
  if (param && VALID_TABS.includes(param as LocationTabKey)) {
    return param as LocationTabKey;
  }
  return "estates";
}

function MasterDataLocationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLoading, loadError, tableDensity, canManageSystem } = useUserUiState();
  const {
    regions,
    companies,
    locations,
    blocks,
    refreshMasterDataSlice,
    addMasterDataRegion,
    updateMasterDataRegion,
    deleteMasterDataRegion,
    addMasterDataCompany,
    updateMasterDataCompany,
    deleteMasterDataCompany,
    addMasterDataLocation,
    updateMasterDataLocation,
    deleteMasterDataLocation,
    addMasterDataBlock,
    updateMasterDataBlock,
    deleteMasterDataBlock,
  } = useMasterDataState();
  const { projects, refreshProjectsSlice } = useProjectsWorkflowState();

  const handleRetryLoad = async () => {
    await Promise.all([
      refreshMasterDataSlice({ broadcast: false }),
      refreshProjectsSlice({ broadcast: false }),
    ]);
  };

  const rawTab = searchParams?.get("tab") ?? null;
  const [activeTab, setActiveTab] = useState<LocationTabKey>(() =>
    resolveLocationTab(rawTab)
  );
  const [blockInitialEstateFilter, setBlockInitialEstateFilter] = useState<
    string | undefined
  >(undefined);

  const [addTriggers, setAddTriggers] = useState<Record<LocationTabKey, number>>({
    estates: 0,
    companies: 0,
    regions: 0,
    blocks: 0,
  });

  useEffect(() => {
    const resolved = resolveLocationTab(rawTab);
    setActiveTab(resolved);
  }, [rawTab]);

  const handleTabChange = (nextVal: string) => {
    const nextTab = resolveLocationTab(nextVal);
    setActiveTab(nextTab);
    router.replace(`/master-data/locations?tab=${nextTab}`, { scroll: false });
  };

  const handleInspectEstateBlocks = (estateId: string) => {
    setBlockInitialEstateFilter(estateId);
    handleTabChange("blocks");
  };

  const triggerActiveAdd = () => {
    setAddTriggers((prev) => ({
      ...prev,
      [activeTab]: prev[activeTab] + 1,
    }));
  };

  const usageCounts = useMemo(
    () => buildLocationUsageCounts(projects, blocks),
    [projects, blocks]
  );

  const summaryStats = useMemo(() => {
    const activeEstates = locations.filter((l) => l.status === "Active");
    const totalHa = activeEstates.reduce(
      (sum, loc) => sum + (Number(loc.hectares) || 0),
      0
    );
    const activeCompanies = companies.filter((c) => c.status === "Active").length;
    const activeRegions = regions.filter((r) => r.status === "Active").length;
    const activeBlocks = blocks.filter((b) => b.status === "Active").length;

    return {
      totalHa,
      activeEstatesCount: activeEstates.length,
      activeCompanies,
      activeRegions,
      activeBlocks,
    };
  }, [locations, companies, regions, blocks]);

  const addButtonLabelByTab: Record<LocationTabKey, string> = {
    estates: "Tambah kebun baru",
    companies: "Tambah perusahaan baru",
    regions: "Tambah wilayah baru",
    blocks: "Tambah blok kebun",
  };

  return (
    <div className="space-y-5">
      <MasterDataPageHeader
        title="Struktur organisasi dan lokasi kebun"
        description="Hierarki wilayah, perusahaan (PT), kebun, dan blok HGU dengan dukungan perusahaan multiwilayah."
        icon={MapPin}
        backLabel="Kembali ke hub master data"
        canManageSystem={canManageSystem}
        actions={
          canManageSystem ? (
            <Button
              type="button"
              size="sm"
              onClick={triggerActiveAdd}
              className="min-h-[44px] sm:min-h-0 sm:h-8 gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{addButtonLabelByTab[activeTab]}</span>
            </Button>
          ) : undefined
        }
        summaryItems={[
          {
            label: "Kebun aktif",
            value: `${summaryStats.activeEstatesCount}/${locations.length}`,
            tone: summaryStats.activeEstatesCount > 0 ? "success" : "warning",
            hint: "Unit kebun operasional",
          },
          {
            label: "Total luas kebun aktif",
            value: `${summaryStats.totalHa.toLocaleString("id-ID")} Ha`,
            hint: "Akumulasi areal terdaftar",
          },
          {
            label: "Perusahaan dan wilayah",
            value: `${summaryStats.activeCompanies} PT / ${summaryStats.activeRegions} wilayah`,
            hint: `${companies.length} PT, ${regions.length} wilayah total`,
          },
          {
            label: "Blok HGU aktif",
            value: `${summaryStats.activeBlocks}/${blocks.length}`,
            hint: "Petak tanam unit kebun",
          },
        ]}
      />

      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full space-y-4">
        <div className="border-b border-line-subtle bg-surface rounded-t-lg px-2">
          <TabsList
            variant="view-switcher"
            className="h-11 w-full justify-start overflow-x-auto"
          >
            <TabsTrigger value="estates" className="min-h-[44px] sm:min-h-0 gap-1.5 text-xs">
              <MapPin className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Kebun</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {locations.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="companies" className="min-h-[44px] sm:min-h-0 gap-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Perusahaan (PT)</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {companies.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="regions" className="min-h-[44px] sm:min-h-0 gap-1.5 text-xs">
              <Globe2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Wilayah</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {regions.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="blocks" className="min-h-[44px] sm:min-h-0 gap-1.5 text-xs">
              <Grid className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Blok kebun</span>
              <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] bg-sidebar border border-line text-ink-secondary font-mono tabular-nums">
                {blocks.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="estates" className="mt-0">
          <LocationsEstatesTab
            locations={locations}
            companies={companies}
            regions={regions}
            usageCounts={usageCounts}
            isLoading={isLoading}
            loadError={loadError}
            tableDensity={tableDensity}
            canManageSystem={canManageSystem}
            onRetry={() => void handleRetryLoad()}
            onAdd={addMasterDataLocation}
            onUpdate={updateMasterDataLocation}
            onDelete={deleteMasterDataLocation}
            onInspectEstateBlocks={handleInspectEstateBlocks}
            externalAddTrigger={addTriggers.estates}
          />
        </TabsContent>

        <TabsContent value="companies" className="mt-0">
          <LocationsCompaniesTab
            companies={companies}
            locations={locations}
            regions={regions}
            usageCounts={usageCounts}
            isLoading={isLoading}
            loadError={loadError}
            tableDensity={tableDensity}
            canManageSystem={canManageSystem}
            onRetry={() => void handleRetryLoad()}
            onAdd={addMasterDataCompany}
            onUpdate={updateMasterDataCompany}
            onDelete={deleteMasterDataCompany}
            externalAddTrigger={addTriggers.companies}
          />
        </TabsContent>

        <TabsContent value="regions" className="mt-0">
          <LocationsRegionsTab
            regions={regions}
            locations={locations}
            companies={companies}
            usageCounts={usageCounts}
            isLoading={isLoading}
            loadError={loadError}
            tableDensity={tableDensity}
            canManageSystem={canManageSystem}
            onRetry={() => void handleRetryLoad()}
            onAdd={addMasterDataRegion}
            onUpdate={updateMasterDataRegion}
            onDelete={deleteMasterDataRegion}
            externalAddTrigger={addTriggers.regions}
          />
        </TabsContent>

        <TabsContent value="blocks" className="mt-0">
          <LocationsBlocksTab
            blocks={blocks}
            locations={locations}
            usageCounts={usageCounts}
            initialEstateFilter={blockInitialEstateFilter}
            isLoading={isLoading}
            loadError={loadError}
            tableDensity={tableDensity}
            canManageSystem={canManageSystem}
            onRetry={() => void handleRetryLoad()}
            onAdd={addMasterDataBlock}
            onUpdate={updateMasterDataBlock}
            onDelete={deleteMasterDataBlock}
            externalAddTrigger={addTriggers.blocks}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function MasterDataLocationsPage() {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label="Memuat data hierarki lokasi kebun"
          className="space-y-4"
        >
          <span className="sr-only">Memuat data hierarki lokasi kebun...</span>
          <div className="h-8 w-72 rounded bg-surface-active animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 rounded-lg border border-line bg-surface animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-lg border border-line bg-surface animate-pulse" />
        </div>
      }
    >
      <MasterDataLocationsContent />
    </Suspense>
  );
}
