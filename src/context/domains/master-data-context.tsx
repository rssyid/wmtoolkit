"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  addMasterDataLocationAction,
  updateMasterDataLocationAction,
  deleteMasterDataLocationAction,
  addMasterDataCompanyAction,
  updateMasterDataCompanyAction,
  deleteMasterDataCompanyAction,
  addMasterDataRegionAction,
  updateMasterDataRegionAction,
  deleteMasterDataRegionAction,
  addMasterDataBlockAction,
  updateMasterDataBlockAction,
  deleteMasterDataBlockAction,
  addMasterDataMaterialAction,
  updateMasterDataMaterialAction,
  deleteMasterDataMaterialAction,
  addMasterDataSupplierAction,
  updateMasterDataSupplierAction,
  deleteMasterDataSupplierAction,
  addMasterDataUserAction,
  updateMasterDataUserAction,
  deleteMasterDataUserAction,
  updateApprovalMatrixAction,
  addApprovalMatrixRuleAction,
  updateApprovalMatrixRuleAction,
  deleteApprovalMatrixRuleAction,
  addMasterDataProjectCategoryAction,
  updateMasterDataProjectCategoryAction,
  deleteMasterDataProjectCategoryAction,
  addMasterDataProjectTypeAction,
  updateMasterDataProjectTypeAction,
  deleteMasterDataProjectTypeAction,
  addMasterDataProcurementTypeAction,
  updateMasterDataProcurementTypeAction,
  deleteMasterDataProcurementTypeAction,
} from "@/server/actions/master-data";
import {
  saveReportingCalendarSettingAction,
  saveReportingWeekDefinitionsAction,
  resetReportingWeekDefinitionsAction,
} from "@/server/actions/reporting-calendar";
import { getMasterDataSliceAction } from "@/server/actions/state-slices";
import type { MasterDataSliceData } from "@/server/initial-state";
import { DEFAULT_REPORTING_CALENDAR_SETTING } from "@/lib/reporting-week-utils";
import {
  APPROVAL_LEVEL_ORDER,
  type ApprovalLevel,
  type ApprovalMatrixRule,
  type AppUser,
  type Company,
  type EstateBlock,
  type EstateLocation,
  type MaterialCatalogItem,
  type ProcurementTypeItem,
  type ProjectCategoryItem,
  type ProjectTypeItem,
  type Region,
  type ReportingCalendarSetting,
  type ReportingWeekDefinition,
  type Supplier,
} from "@/types";
import {
  formatErrorMessage,
  getTodayDateString,
  type InitialAppStatePayload,
} from "@/context/domains/shared-helpers";
import { broadcastStateSync } from "@/context/domains/sync-channel";
import { toWibDateKey } from "@/lib/wib-date";

export type AddMasterDataUserInput = Omit<AppUser, "id" | "updatedAt"> & {
  password?: string;
};

export type UpdateMasterDataUserInput = Partial<AppUser> & {
  password?: string;
};

export interface AddMasterDataUserResult {
  success: boolean;
  generatedTemporaryPassword?: string;
  error?: string;
}

export interface MasterDataContextValue {
  regions: Region[];
  companies: Company[];
  locations: EstateLocation[];
  blocks: EstateBlock[];
  materials: MaterialCatalogItem[];
  suppliers: Supplier[];
  users: AppUser[];
  approvalMatrix: ApprovalMatrixRule[];
  projectCategories: ProjectCategoryItem[];
  projectTypes: ProjectTypeItem[];
  procurementTypes: ProcurementTypeItem[];
  reportingCalendarSetting: ReportingCalendarSetting;
  reportingWeekDefinitions: ReportingWeekDefinition[];
  applyMasterDataSlice: (data: Partial<MasterDataSliceData>) => void;
  clearMasterDataSlice: () => void;
  refreshMasterDataSlice: (options?: { broadcast?: boolean }) => Promise<void>;
  addMasterDataRegion: (reg: Omit<Region, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataRegion: (id: string, reg: Partial<Region>) => Promise<boolean>;
  deleteMasterDataRegion: (id: string) => Promise<boolean>;
  addMasterDataCompany: (cmp: Omit<Company, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataCompany: (id: string, cmp: Partial<Company>) => Promise<boolean>;
  deleteMasterDataCompany: (id: string) => Promise<boolean>;
  addMasterDataLocation: (loc: Omit<EstateLocation, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataLocation: (id: string, loc: Partial<EstateLocation>) => Promise<boolean>;
  deleteMasterDataLocation: (id: string) => Promise<boolean>;
  addMasterDataBlock: (blk: Omit<EstateBlock, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataBlock: (id: string, blk: Partial<EstateBlock>) => Promise<boolean>;
  deleteMasterDataBlock: (id: string) => Promise<boolean>;
  addMasterDataMaterial: (mat: Omit<MaterialCatalogItem, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataMaterial: (id: string, mat: Partial<MaterialCatalogItem>) => Promise<boolean>;
  deleteMasterDataMaterial: (id: string) => Promise<boolean>;
  addMasterDataSupplier: (sup: Omit<Supplier, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataSupplier: (id: string, sup: Partial<Supplier>) => Promise<boolean>;
  deleteMasterDataSupplier: (id: string) => Promise<boolean>;
  addMasterDataUser: (user: AddMasterDataUserInput) => Promise<boolean>;
  addMasterDataUserWithResult: (
    user: AddMasterDataUserInput
  ) => Promise<AddMasterDataUserResult>;
  updateMasterDataUser: (
    id: string,
    user: UpdateMasterDataUserInput
  ) => Promise<boolean>;
  deleteMasterDataUser: (id: string) => Promise<boolean>;
  addApprovalMatrixRule: (rule: Omit<ApprovalMatrixRule, "id" | "updatedAt">) => Promise<boolean>;
  updateApprovalMatrixRule: (id: string, rule: Partial<ApprovalMatrixRule>) => Promise<boolean>;
  deleteApprovalMatrixRule: (id: string) => Promise<boolean>;
  toggleApprovalLevel: (tierId: string, levelIndex: number) => Promise<boolean>;
  addMasterDataProjectCategory: (item: Omit<ProjectCategoryItem, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataProjectCategory: (id: string, item: Partial<ProjectCategoryItem>) => Promise<boolean>;
  deleteMasterDataProjectCategory: (id: string) => Promise<boolean>;
  addMasterDataProjectType: (item: Omit<ProjectTypeItem, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataProjectType: (id: string, item: Partial<ProjectTypeItem>) => Promise<boolean>;
  deleteMasterDataProjectType: (id: string) => Promise<boolean>;
  addMasterDataProcurementType: (item: Omit<ProcurementTypeItem, "id" | "updatedAt">) => Promise<boolean>;
  updateMasterDataProcurementType: (id: string, item: Partial<ProcurementTypeItem>) => Promise<boolean>;
  deleteMasterDataProcurementType: (id: string) => Promise<boolean>;
  saveReportingCalendarSetting: (payload: {
    weekStartDay: number;
    defaultWeekPrefix?: string;
  }) => Promise<boolean>;
  saveReportingWeekDefinitions: (payload: {
    year: number;
    month: number;
    weeks: Array<{
      weekOrder: number;
      weekName: string;
      startDate: string;
      endDate: string;
    }>;
  }) => Promise<boolean>;
  resetReportingWeekDefinitions: (payload: { year: number; month: number }) => Promise<boolean>;
}

const MasterDataContext = createContext<MasterDataContextValue | undefined>(undefined);

export function MasterDataProvider({
  children,
  initialState,
}: {
  children: React.ReactNode;
  initialState?: InitialAppStatePayload | null;
}) {
  const { status: sessionStatus } = useSession();
  const initialData = initialState?.success ? initialState.data : undefined;
  const refreshSeqRef = useRef(0);

  const [regions, setRegions] = useState<Region[]>(() => initialData?.regions ?? []);
  const [companies, setCompanies] = useState<Company[]>(() => initialData?.companies ?? []);
  const [locations, setLocations] = useState<EstateLocation[]>(() => initialData?.locations ?? []);
  const [blocks, setBlocks] = useState<EstateBlock[]>(() => initialData?.blocks ?? []);
  const [materials, setMaterials] = useState<MaterialCatalogItem[]>(
    () => initialData?.materials ?? []
  );
  const [suppliers, setSuppliers] = useState<Supplier[]>(() => initialData?.suppliers ?? []);
  const [users, setUsers] = useState<AppUser[]>(() => initialData?.users ?? []);
  const [approvalMatrix, setApprovalMatrix] = useState<ApprovalMatrixRule[]>(
    () => initialData?.approvalMatrix ?? []
  );
  const [projectCategories, setProjectCategories] = useState<ProjectCategoryItem[]>(
    () => initialData?.projectCategories ?? []
  );
  const [projectTypes, setProjectTypes] = useState<ProjectTypeItem[]>(
    () => initialData?.projectTypes ?? []
  );
  const [procurementTypes, setProcurementTypes] = useState<ProcurementTypeItem[]>(
    () => initialData?.procurementTypes ?? []
  );
  const [reportingCalendarSetting, setReportingCalendarSetting] =
    useState<ReportingCalendarSetting>(
      () => initialData?.reportingCalendarSetting ?? DEFAULT_REPORTING_CALENDAR_SETTING
    );
  const [reportingWeekDefinitions, setReportingWeekDefinitions] = useState<
    ReportingWeekDefinition[]
  >(() => initialData?.reportingWeekDefinitions ?? []);

  const applyMasterDataSlice = useCallback((d: Partial<MasterDataSliceData>) => {
    if (Array.isArray(d.regions)) setRegions(d.regions);
    if (Array.isArray(d.companies)) setCompanies(d.companies);
    if (Array.isArray(d.locations)) setLocations(d.locations);
    if (Array.isArray(d.blocks)) setBlocks(d.blocks);
    if (Array.isArray(d.materials)) setMaterials(d.materials);
    if (Array.isArray(d.suppliers)) setSuppliers(d.suppliers);
    if (Array.isArray(d.users)) setUsers(d.users);
    if (Array.isArray(d.approvalMatrix)) setApprovalMatrix(d.approvalMatrix);
    if (Array.isArray(d.projectCategories)) setProjectCategories(d.projectCategories);
    if (Array.isArray(d.projectTypes)) setProjectTypes(d.projectTypes);
    if (Array.isArray(d.procurementTypes)) setProcurementTypes(d.procurementTypes);
    if (d.reportingCalendarSetting) setReportingCalendarSetting(d.reportingCalendarSetting);
    if (Array.isArray(d.reportingWeekDefinitions)) {
      setReportingWeekDefinitions(d.reportingWeekDefinitions);
    }
  }, []);

  const clearMasterDataSlice = useCallback(() => {
    setRegions([]);
    setCompanies([]);
    setLocations([]);
    setBlocks([]);
    setMaterials([]);
    setSuppliers([]);
    setUsers([]);
    setApprovalMatrix([]);
    setProjectCategories([]);
    setProjectTypes([]);
    setProcurementTypes([]);
    setReportingCalendarSetting(DEFAULT_REPORTING_CALENDAR_SETTING);
    setReportingWeekDefinitions([]);
  }, []);

  const refreshMasterDataSlice = useCallback(
    async (options?: { broadcast?: boolean }) => {
      if (sessionStatus !== "authenticated") return;
      const seq = ++refreshSeqRef.current;
      try {
        const res = await getMasterDataSliceAction();
        if (seq !== refreshSeqRef.current) return;
        if (res.success && res.data) {
          applyMasterDataSlice(res.data);
          if (options?.broadcast) {
            broadcastStateSync("MASTER_DATA");
          }
        }
      } catch (err) {
        console.warn("Gagal menyegarkan data master:", err);
      }
    },
    [applyMasterDataSlice, sessionStatus]
  );

  async function runAddMasterData<
    T extends { id: string; updatedAt: string },
    R extends { success: boolean; error?: string },
  >(
    listSetter: React.Dispatch<React.SetStateAction<T[]>>,
    tempPrefix: string,
    payload: Omit<T, "id" | "updatedAt">,
    actionFn: (input: T) => Promise<R>,
    extractRecord: (res: R) => { id: string; updatedAt?: string | Date } | undefined,
    errorFallback: string
  ): Promise<boolean> {
    const tempId = `${tempPrefix}-${Date.now()}`;
    const newItem = {
      ...payload,
      id: tempId,
      updatedAt: getTodayDateString(),
    } as T;

    listSetter((prev) => [...prev, newItem]);
    try {
      const res = await actionFn(newItem);
      const saved = res.success ? extractRecord(res) : undefined;
      if (res.success && saved) {
        listSetter((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  ...item,
                  id: saved.id,
                  updatedAt: saved.updatedAt
                    ? toWibDateKey(saved.updatedAt) ?? item.updatedAt
                    : item.updatedAt,
                }
              : item
          )
        );
        broadcastStateSync("MASTER_DATA");
        return true;
      }
      listSetter((prev) => prev.filter((item) => item.id !== tempId));
      toast.error(res.error || errorFallback);
      return false;
    } catch (err) {
      listSetter((prev) => prev.filter((item) => item.id !== tempId));
      toast.error(formatErrorMessage(err, errorFallback));
      return false;
    }
  }

  async function runUpdateMasterData<
    T extends { id: string; updatedAt: string },
    R extends { success: boolean; error?: string },
  >(
    currentList: T[],
    listSetter: React.Dispatch<React.SetStateAction<T[]>>,
    id: string,
    patch: Partial<T>,
    actionFn: (id: string, patch: Partial<T>) => Promise<R>,
    errorFallback: string
  ): Promise<boolean> {
    const original = currentList.find((item) => item.id === id);
    listSetter((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, ...patch, updatedAt: getTodayDateString() } : item
      )
    );
    try {
      const res = await actionFn(id, patch);
      if (!res.success) {
        if (original) {
          listSetter((prev) => prev.map((item) => (item.id === id ? original : item)));
        }
        toast.error(res.error || errorFallback);
        return false;
      }
      broadcastStateSync("MASTER_DATA");
      return true;
    } catch (err) {
      if (original) {
        listSetter((prev) => prev.map((item) => (item.id === id ? original : item)));
      }
      toast.error(formatErrorMessage(err, errorFallback));
      return false;
    }
  }

  async function runDeleteMasterData<
    T extends { id: string },
    R extends { success: boolean; error?: string },
  >(
    currentList: T[],
    listSetter: React.Dispatch<React.SetStateAction<T[]>>,
    id: string,
    actionFn: (id: string) => Promise<R>,
    errorFallback: string
  ): Promise<boolean> {
    const original = currentList.find((item) => item.id === id);
    listSetter((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await actionFn(id);
      if (!res.success) {
        if (original) {
          listSetter((prev) => [...prev, original]);
        }
        toast.error(res.error || errorFallback);
        return false;
      }
      broadcastStateSync("MASTER_DATA");
      return true;
    } catch (err) {
      if (original) {
        listSetter((prev) => [...prev, original]);
      }
      toast.error(formatErrorMessage(err, errorFallback));
      return false;
    }
  }

  const addMasterDataRegion = (reg: Omit<Region, "id" | "updatedAt">) =>
    runAddMasterData(
      setRegions,
      "reg",
      reg,
      addMasterDataRegionAction,
      (res) => res.region,
      "Gagal menyimpan wilayah ke server. Coba lagi."
    );
  const updateMasterDataRegion = (id: string, reg: Partial<Region>) =>
    runUpdateMasterData(
      regions,
      setRegions,
      id,
      reg,
      updateMasterDataRegionAction,
      "Gagal memperbarui data wilayah. Coba lagi."
    );
  const deleteMasterDataRegion = (id: string) =>
    runDeleteMasterData(
      regions,
      setRegions,
      id,
      deleteMasterDataRegionAction,
      "Gagal menghapus wilayah. Coba lagi."
    );

  const addMasterDataCompany = (cmp: Omit<Company, "id" | "updatedAt">) =>
    runAddMasterData(
      setCompanies,
      "cmp",
      cmp,
      addMasterDataCompanyAction,
      (res) => res.company,
      "Gagal menyimpan perusahaan ke server. Coba lagi."
    );
  const updateMasterDataCompany = (id: string, cmp: Partial<Company>) =>
    runUpdateMasterData(
      companies,
      setCompanies,
      id,
      cmp,
      updateMasterDataCompanyAction,
      "Gagal memperbarui data perusahaan. Coba lagi."
    );
  const deleteMasterDataCompany = (id: string) =>
    runDeleteMasterData(
      companies,
      setCompanies,
      id,
      deleteMasterDataCompanyAction,
      "Gagal menghapus perusahaan. Coba lagi."
    );

  const addMasterDataLocation = (loc: Omit<EstateLocation, "id" | "updatedAt">) =>
    runAddMasterData(
      setLocations,
      "loc",
      loc,
      addMasterDataLocationAction,
      (res) => res.location,
      "Gagal menyimpan kebun ke server. Coba lagi."
    );
  const updateMasterDataLocation = (id: string, loc: Partial<EstateLocation>) =>
    runUpdateMasterData(
      locations,
      setLocations,
      id,
      loc,
      updateMasterDataLocationAction,
      "Gagal memperbarui data kebun. Coba lagi."
    );
  const deleteMasterDataLocation = (id: string) =>
    runDeleteMasterData(
      locations,
      setLocations,
      id,
      deleteMasterDataLocationAction,
      "Gagal menghapus kebun. Coba lagi."
    );

  const addMasterDataBlock = (blk: Omit<EstateBlock, "id" | "updatedAt">) =>
    runAddMasterData(
      setBlocks,
      "blk",
      blk,
      addMasterDataBlockAction,
      (res) => res.block,
      "Gagal menyimpan blok kebun ke server. Coba lagi."
    );
  const updateMasterDataBlock = (id: string, blk: Partial<EstateBlock>) =>
    runUpdateMasterData(
      blocks,
      setBlocks,
      id,
      blk,
      updateMasterDataBlockAction,
      "Gagal memperbarui data blok kebun. Coba lagi."
    );
  const deleteMasterDataBlock = (id: string) =>
    runDeleteMasterData(
      blocks,
      setBlocks,
      id,
      deleteMasterDataBlockAction,
      "Gagal menghapus blok kebun. Coba lagi."
    );

  const addMasterDataMaterial = (mat: Omit<MaterialCatalogItem, "id" | "updatedAt">) =>
    runAddMasterData(
      setMaterials,
      "mat",
      mat,
      addMasterDataMaterialAction,
      (res) => res.material,
      "Gagal menyimpan katalog material ke server. Coba lagi."
    );
  const updateMasterDataMaterial = (id: string, mat: Partial<MaterialCatalogItem>) =>
    runUpdateMasterData(
      materials,
      setMaterials,
      id,
      mat,
      updateMasterDataMaterialAction,
      "Gagal memperbarui katalog material. Coba lagi."
    );
  const deleteMasterDataMaterial = (id: string) =>
    runDeleteMasterData(
      materials,
      setMaterials,
      id,
      deleteMasterDataMaterialAction,
      "Gagal menghapus item material. Coba lagi."
    );

  const addMasterDataSupplier = (sup: Omit<Supplier, "id" | "updatedAt">) =>
    runAddMasterData(
      setSuppliers,
      "sup",
      sup,
      addMasterDataSupplierAction,
      (res) => res.supplier,
      "Gagal menyimpan data rekanan ke server. Coba lagi."
    );
  const updateMasterDataSupplier = (id: string, sup: Partial<Supplier>) =>
    runUpdateMasterData(
      suppliers,
      setSuppliers,
      id,
      sup,
      updateMasterDataSupplierAction,
      "Gagal memperbarui data rekanan. Coba lagi."
    );
  const deleteMasterDataSupplier = (id: string) =>
    runDeleteMasterData(
      suppliers,
      setSuppliers,
      id,
      deleteMasterDataSupplierAction,
      "Gagal menghapus data rekanan. Coba lagi."
    );

  const addMasterDataUserWithResult = async (
    user: AddMasterDataUserInput
  ): Promise<AddMasterDataUserResult> => {
    const { password, ...userFields } = user;
    const trimmedPassword = typeof password === "string" ? password.trim() : "";
    const tempId = `usr-${Date.now()}`;
    const optimisticUser: AppUser = {
      ...userFields,
      id: tempId,
      updatedAt: getTodayDateString(),
    };
    const actionPayload =
      trimmedPassword.length > 0
        ? { ...optimisticUser, password: trimmedPassword }
        : optimisticUser;

    setUsers((prev) => [...prev, optimisticUser]);
    try {
      const res = await addMasterDataUserAction(actionPayload);
      const saved = res.success && "user" in res ? res.user : undefined;
      if (res.success && saved) {
        setUsers((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  ...item,
                  id: saved.id,
                  updatedAt: saved.updatedAt
                    ? toWibDateKey(saved.updatedAt) ?? item.updatedAt
                    : item.updatedAt,
                }
              : item
          )
        );
        broadcastStateSync("MASTER_DATA");
        return {
          success: true,
          generatedTemporaryPassword:
            "generatedTemporaryPassword" in res
              ? res.generatedTemporaryPassword
              : undefined,
        };
      }
      setUsers((prev) => prev.filter((item) => item.id !== tempId));
      const errorMessage = res.error || "Gagal menyimpan pengguna ke server. Coba lagi.";
      toast.error(errorMessage);
      return { success: false, error: errorMessage };
    } catch (err) {
      setUsers((prev) => prev.filter((item) => item.id !== tempId));
      const errorMessage = formatErrorMessage(
        err,
        "Gagal menyimpan pengguna ke server. Coba lagi."
      );
      toast.error(errorMessage);
      return { success: false, error: errorMessage };
    }
  };

  const addMasterDataUser = async (user: AddMasterDataUserInput): Promise<boolean> => {
    const res = await addMasterDataUserWithResult(user);
    return res.success;
  };

  const updateMasterDataUser = async (
    id: string,
    user: UpdateMasterDataUserInput
  ): Promise<boolean> => {
    const { password, ...userFields } = user;
    const hasPasswordUpdate = typeof password === "string" && password.length > 0;
    const actionPayload: UpdateMasterDataUserInput = hasPasswordUpdate
      ? { ...userFields, password }
      : userFields;

    const original = users.find((item) => item.id === id);
    setUsers((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, ...userFields, updatedAt: getTodayDateString() }
          : item
      )
    );

    try {
      const res = await updateMasterDataUserAction(id, actionPayload);
      if (!res.success) {
        if (original) {
          setUsers((prev) => prev.map((item) => (item.id === id ? original : item)));
        }
        toast.error(
          res.error ||
            (hasPasswordUpdate
              ? "Gagal mereset kata sandi pengguna. Coba lagi."
              : "Gagal memperbarui data pengguna. Coba lagi.")
        );
        return false;
      }

      const saved = "user" in res ? res.user : undefined;
      if (saved?.updatedAt) {
        const normalizedDate = toWibDateKey(saved.updatedAt);
        if (normalizedDate) {
          setUsers((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, updatedAt: normalizedDate } : item
            )
          );
        }
      }

      if (hasPasswordUpdate) {
        toast.success(
          "Kata sandi pengguna berhasil direset. Sesi aktif pengguna telah dicabut."
        );
      }

      broadcastStateSync("MASTER_DATA");
      return true;
    } catch (err) {
      if (original) {
        setUsers((prev) => prev.map((item) => (item.id === id ? original : item)));
      }
      toast.error(
        formatErrorMessage(
          err,
          hasPasswordUpdate
            ? "Gagal mereset kata sandi pengguna. Coba lagi."
            : "Gagal memperbarui data pengguna. Coba lagi."
        )
      );
      return false;
    }
  };

  const deleteMasterDataUser = async (id: string): Promise<boolean> => {
    const original = users.find((u) => u.id === id);
    setUsers((prev) => prev.filter((u) => u.id !== id));

    try {
      const res = await deleteMasterDataUserAction(id);
      if (!res.success) {
        if (original) {
          setUsers((prev) => [...prev, original]);
        }
        toast.error(res.error || "Gagal menghapus pengguna. Coba lagi.");
        return false;
      }

      if (res.deactivated && original) {
        setUsers((prev) => [
          ...prev,
          { ...original, status: "Inactive", updatedAt: getTodayDateString() },
        ]);
        toast.info(
          ("message" in res && typeof res.message === "string" && res.message) ||
            "Pengguna memiliki riwayat transaksi sehingga statusnya dinonaktifkan, bukan dihapus permanen."
        );
      }
      broadcastStateSync("MASTER_DATA");
      return true;
    } catch (err) {
      if (original) {
        setUsers((prev) => [...prev, original]);
      }
      toast.error(formatErrorMessage(err, "Gagal menghapus pengguna. Coba lagi."));
      return false;
    }
  };

  const addApprovalMatrixRule = (rule: Omit<ApprovalMatrixRule, "id" | "updatedAt">) =>
    runAddMasterData(
      setApprovalMatrix,
      "rule",
      rule,
      addApprovalMatrixRuleAction,
      (res) => res.rule,
      "Gagal menyimpan tingkatan persetujuan ke server. Coba lagi."
    );
  const updateApprovalMatrixRule = (id: string, rule: Partial<ApprovalMatrixRule>) =>
    runUpdateMasterData(
      approvalMatrix,
      setApprovalMatrix,
      id,
      rule,
      updateApprovalMatrixRuleAction,
      "Gagal memperbarui tingkatan persetujuan. Coba lagi."
    );
  const deleteApprovalMatrixRule = (id: string) =>
    runDeleteMasterData(
      approvalMatrix,
      setApprovalMatrix,
      id,
      deleteApprovalMatrixRuleAction,
      "Gagal menghapus tingkatan persetujuan. Coba lagi."
    );

  const toggleApprovalLevel = async (tierId: string, levelIndex: number): Promise<boolean> => {
    const originalRule = approvalMatrix.find((r) => r.id === tierId);
    if (!originalRule) return false;

    const newLevels = [...originalRule.levels] as (ApprovalLevel | null)[];
    newLevels[levelIndex] =
      newLevels[levelIndex] !== null ? null : APPROVAL_LEVEL_ORDER[levelIndex];

    setApprovalMatrix((prev) =>
      prev.map((rule) =>
        rule.id === tierId
          ? { ...rule, levels: newLevels, updatedAt: getTodayDateString() }
          : rule
      )
    );

    try {
      const res = await updateApprovalMatrixAction(tierId, newLevels);
      if (!res.success) {
        setApprovalMatrix((prev) =>
          prev.map((rule) => (rule.id === tierId ? originalRule : rule))
        );
        toast.error(res.error || "Gagal memperbarui level matriks persetujuan. Coba lagi.");
        return false;
      }
      broadcastStateSync("MASTER_DATA");
      return true;
    } catch (err) {
      setApprovalMatrix((prev) =>
        prev.map((rule) => (rule.id === tierId ? originalRule : rule))
      );
      toast.error(
        formatErrorMessage(err, "Gagal memperbarui level matriks persetujuan. Coba lagi.")
      );
      return false;
    }
  };

  const addMasterDataProjectCategory = (item: Omit<ProjectCategoryItem, "id" | "updatedAt">) =>
    runAddMasterData(
      setProjectCategories,
      "cat",
      item,
      addMasterDataProjectCategoryAction,
      (res) => res.category,
      "Gagal menyimpan kategori proyek ke server. Coba lagi."
    );
  const updateMasterDataProjectCategory = (
    id: string,
    item: Partial<ProjectCategoryItem>
  ) =>
    runUpdateMasterData(
      projectCategories,
      setProjectCategories,
      id,
      item,
      updateMasterDataProjectCategoryAction,
      "Gagal memperbarui kategori proyek. Coba lagi."
    );
  const deleteMasterDataProjectCategory = (id: string) =>
    runDeleteMasterData(
      projectCategories,
      setProjectCategories,
      id,
      deleteMasterDataProjectCategoryAction,
      "Gagal menghapus kategori proyek. Coba lagi."
    );

  const addMasterDataProjectType = (item: Omit<ProjectTypeItem, "id" | "updatedAt">) =>
    runAddMasterData(
      setProjectTypes,
      "pt",
      item,
      addMasterDataProjectTypeAction,
      (res) => res.projectType,
      "Gagal menyimpan tipe proyek ke server. Coba lagi."
    );
  const updateMasterDataProjectType = (id: string, item: Partial<ProjectTypeItem>) =>
    runUpdateMasterData(
      projectTypes,
      setProjectTypes,
      id,
      item,
      updateMasterDataProjectTypeAction,
      "Gagal memperbarui tipe proyek. Coba lagi."
    );
  const deleteMasterDataProjectType = (id: string) =>
    runDeleteMasterData(
      projectTypes,
      setProjectTypes,
      id,
      deleteMasterDataProjectTypeAction,
      "Gagal menghapus tipe proyek. Coba lagi."
    );

  const addMasterDataProcurementType = (item: Omit<ProcurementTypeItem, "id" | "updatedAt">) =>
    runAddMasterData(
      setProcurementTypes,
      "proc",
      item,
      addMasterDataProcurementTypeAction,
      (res) => res.procurementType,
      "Gagal menyimpan metode pengadaan ke server. Coba lagi."
    );
  const updateMasterDataProcurementType = (
    id: string,
    item: Partial<ProcurementTypeItem>
  ) =>
    runUpdateMasterData(
      procurementTypes,
      setProcurementTypes,
      id,
      item,
      updateMasterDataProcurementTypeAction,
      "Gagal memperbarui metode pengadaan. Coba lagi."
    );
  const deleteMasterDataProcurementType = (id: string) =>
    runDeleteMasterData(
      procurementTypes,
      setProcurementTypes,
      id,
      deleteMasterDataProcurementTypeAction,
      "Gagal menghapus metode pengadaan. Coba lagi."
    );

  const saveReportingCalendarSetting = async (payload: {
    weekStartDay: number;
    defaultWeekPrefix?: string;
  }): Promise<boolean> => {
    try {
      const res = await saveReportingCalendarSettingAction(payload);
      if (!res.success) {
        toast.error(
          res.error || "Gagal menyimpan pengaturan siklus minggu laporan. Coba lagi."
        );
        return false;
      }
      await refreshMasterDataSlice({ broadcast: true });
      toast.success("Pengaturan siklus minggu laporan berhasil disimpan.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal menyimpan pengaturan siklus minggu laporan. Coba lagi.")
      );
      return false;
    }
  };

  const saveReportingWeekDefinitions = async (payload: {
    year: number;
    month: number;
    weeks: Array<{
      weekOrder: number;
      weekName: string;
      startDate: string;
      endDate: string;
    }>;
  }): Promise<boolean> => {
    try {
      const res = await saveReportingWeekDefinitionsAction(payload);
      if (!res.success) {
        toast.error(
          res.error || "Gagal menyimpan definisi minggu laporan. Periksa rentang tanggal lalu coba lagi."
        );
        return false;
      }
      await refreshMasterDataSlice({ broadcast: true });
      toast.success("Definisi minggu laporan berhasil diperbarui.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(
          err,
          "Gagal menyimpan definisi minggu laporan. Periksa rentang tanggal lalu coba lagi."
        )
      );
      return false;
    }
  };

  const resetReportingWeekDefinitions = async (payload: {
    year: number;
    month: number;
  }): Promise<boolean> => {
    try {
      const res = await resetReportingWeekDefinitionsAction(payload);
      if (!res.success) {
        toast.error(res.error || "Gagal mereset definisi minggu laporan. Coba lagi.");
        return false;
      }
      await refreshMasterDataSlice({ broadcast: true });
      toast.success("Definisi minggu laporan dikembalikan ke generasi otomatis.");
      return true;
    } catch (err) {
      toast.error(
        formatErrorMessage(err, "Gagal mereset definisi minggu laporan. Coba lagi.")
      );
      return false;
    }
  };

  const actionsRef = useRef({
    applyMasterDataSlice,
    clearMasterDataSlice,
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
    addMasterDataMaterial,
    updateMasterDataMaterial,
    deleteMasterDataMaterial,
    addMasterDataSupplier,
    updateMasterDataSupplier,
    deleteMasterDataSupplier,
    addMasterDataUser,
    addMasterDataUserWithResult,
    updateMasterDataUser,
    deleteMasterDataUser,
    addApprovalMatrixRule,
    updateApprovalMatrixRule,
    deleteApprovalMatrixRule,
    toggleApprovalLevel,
    addMasterDataProjectCategory,
    updateMasterDataProjectCategory,
    deleteMasterDataProjectCategory,
    addMasterDataProjectType,
    updateMasterDataProjectType,
    deleteMasterDataProjectType,
    addMasterDataProcurementType,
    updateMasterDataProcurementType,
    deleteMasterDataProcurementType,
    saveReportingCalendarSetting,
    saveReportingWeekDefinitions,
    resetReportingWeekDefinitions,
  });
  actionsRef.current = {
    applyMasterDataSlice,
    clearMasterDataSlice,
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
    addMasterDataMaterial,
    updateMasterDataMaterial,
    deleteMasterDataMaterial,
    addMasterDataSupplier,
    updateMasterDataSupplier,
    deleteMasterDataSupplier,
    addMasterDataUser,
    addMasterDataUserWithResult,
    updateMasterDataUser,
    deleteMasterDataUser,
    addApprovalMatrixRule,
    updateApprovalMatrixRule,
    deleteApprovalMatrixRule,
    toggleApprovalLevel,
    addMasterDataProjectCategory,
    updateMasterDataProjectCategory,
    deleteMasterDataProjectCategory,
    addMasterDataProjectType,
    updateMasterDataProjectType,
    deleteMasterDataProjectType,
    addMasterDataProcurementType,
    updateMasterDataProcurementType,
    deleteMasterDataProcurementType,
    saveReportingCalendarSetting,
    saveReportingWeekDefinitions,
    resetReportingWeekDefinitions,
  };

  const stableActions = useMemo(
    () => ({
      applyMasterDataSlice: ((...a: Parameters<typeof applyMasterDataSlice>) =>
        actionsRef.current.applyMasterDataSlice(...a)) as typeof applyMasterDataSlice,
      clearMasterDataSlice: (() =>
        actionsRef.current.clearMasterDataSlice()) as typeof clearMasterDataSlice,
      refreshMasterDataSlice: ((...a: Parameters<typeof refreshMasterDataSlice>) =>
        actionsRef.current.refreshMasterDataSlice(...a)) as typeof refreshMasterDataSlice,
      addMasterDataRegion: ((...a: Parameters<typeof addMasterDataRegion>) =>
        actionsRef.current.addMasterDataRegion(...a)) as typeof addMasterDataRegion,
      updateMasterDataRegion: ((...a: Parameters<typeof updateMasterDataRegion>) =>
        actionsRef.current.updateMasterDataRegion(...a)) as typeof updateMasterDataRegion,
      deleteMasterDataRegion: ((...a: Parameters<typeof deleteMasterDataRegion>) =>
        actionsRef.current.deleteMasterDataRegion(...a)) as typeof deleteMasterDataRegion,
      addMasterDataCompany: ((...a: Parameters<typeof addMasterDataCompany>) =>
        actionsRef.current.addMasterDataCompany(...a)) as typeof addMasterDataCompany,
      updateMasterDataCompany: ((...a: Parameters<typeof updateMasterDataCompany>) =>
        actionsRef.current.updateMasterDataCompany(...a)) as typeof updateMasterDataCompany,
      deleteMasterDataCompany: ((...a: Parameters<typeof deleteMasterDataCompany>) =>
        actionsRef.current.deleteMasterDataCompany(...a)) as typeof deleteMasterDataCompany,
      addMasterDataLocation: ((...a: Parameters<typeof addMasterDataLocation>) =>
        actionsRef.current.addMasterDataLocation(...a)) as typeof addMasterDataLocation,
      updateMasterDataLocation: ((...a: Parameters<typeof updateMasterDataLocation>) =>
        actionsRef.current.updateMasterDataLocation(...a)) as typeof updateMasterDataLocation,
      deleteMasterDataLocation: ((...a: Parameters<typeof deleteMasterDataLocation>) =>
        actionsRef.current.deleteMasterDataLocation(...a)) as typeof deleteMasterDataLocation,
      addMasterDataBlock: ((...a: Parameters<typeof addMasterDataBlock>) =>
        actionsRef.current.addMasterDataBlock(...a)) as typeof addMasterDataBlock,
      updateMasterDataBlock: ((...a: Parameters<typeof updateMasterDataBlock>) =>
        actionsRef.current.updateMasterDataBlock(...a)) as typeof updateMasterDataBlock,
      deleteMasterDataBlock: ((...a: Parameters<typeof deleteMasterDataBlock>) =>
        actionsRef.current.deleteMasterDataBlock(...a)) as typeof deleteMasterDataBlock,
      addMasterDataMaterial: ((...a: Parameters<typeof addMasterDataMaterial>) =>
        actionsRef.current.addMasterDataMaterial(...a)) as typeof addMasterDataMaterial,
      updateMasterDataMaterial: ((...a: Parameters<typeof updateMasterDataMaterial>) =>
        actionsRef.current.updateMasterDataMaterial(...a)) as typeof updateMasterDataMaterial,
      deleteMasterDataMaterial: ((...a: Parameters<typeof deleteMasterDataMaterial>) =>
        actionsRef.current.deleteMasterDataMaterial(...a)) as typeof deleteMasterDataMaterial,
      addMasterDataSupplier: ((...a: Parameters<typeof addMasterDataSupplier>) =>
        actionsRef.current.addMasterDataSupplier(...a)) as typeof addMasterDataSupplier,
      updateMasterDataSupplier: ((...a: Parameters<typeof updateMasterDataSupplier>) =>
        actionsRef.current.updateMasterDataSupplier(...a)) as typeof updateMasterDataSupplier,
      deleteMasterDataSupplier: ((...a: Parameters<typeof deleteMasterDataSupplier>) =>
        actionsRef.current.deleteMasterDataSupplier(...a)) as typeof deleteMasterDataSupplier,
      addMasterDataUser: ((...a: Parameters<typeof addMasterDataUser>) =>
        actionsRef.current.addMasterDataUser(...a)) as typeof addMasterDataUser,
      addMasterDataUserWithResult: ((
        ...a: Parameters<typeof addMasterDataUserWithResult>
      ) =>
        actionsRef.current.addMasterDataUserWithResult(
          ...a
        )) as typeof addMasterDataUserWithResult,
      updateMasterDataUser: ((...a: Parameters<typeof updateMasterDataUser>) =>
        actionsRef.current.updateMasterDataUser(...a)) as typeof updateMasterDataUser,
      deleteMasterDataUser: ((...a: Parameters<typeof deleteMasterDataUser>) =>
        actionsRef.current.deleteMasterDataUser(...a)) as typeof deleteMasterDataUser,
      addApprovalMatrixRule: ((...a: Parameters<typeof addApprovalMatrixRule>) =>
        actionsRef.current.addApprovalMatrixRule(...a)) as typeof addApprovalMatrixRule,
      updateApprovalMatrixRule: ((...a: Parameters<typeof updateApprovalMatrixRule>) =>
        actionsRef.current.updateApprovalMatrixRule(...a)) as typeof updateApprovalMatrixRule,
      deleteApprovalMatrixRule: ((...a: Parameters<typeof deleteApprovalMatrixRule>) =>
        actionsRef.current.deleteApprovalMatrixRule(...a)) as typeof deleteApprovalMatrixRule,
      toggleApprovalLevel: ((...a: Parameters<typeof toggleApprovalLevel>) =>
        actionsRef.current.toggleApprovalLevel(...a)) as typeof toggleApprovalLevel,
      addMasterDataProjectCategory: ((...a: Parameters<typeof addMasterDataProjectCategory>) =>
        actionsRef.current.addMasterDataProjectCategory(...a)) as typeof addMasterDataProjectCategory,
      updateMasterDataProjectCategory: ((...a: Parameters<typeof updateMasterDataProjectCategory>) =>
        actionsRef.current.updateMasterDataProjectCategory(...a)) as typeof updateMasterDataProjectCategory,
      deleteMasterDataProjectCategory: ((...a: Parameters<typeof deleteMasterDataProjectCategory>) =>
        actionsRef.current.deleteMasterDataProjectCategory(...a)) as typeof deleteMasterDataProjectCategory,
      addMasterDataProjectType: ((...a: Parameters<typeof addMasterDataProjectType>) =>
        actionsRef.current.addMasterDataProjectType(...a)) as typeof addMasterDataProjectType,
      updateMasterDataProjectType: ((...a: Parameters<typeof updateMasterDataProjectType>) =>
        actionsRef.current.updateMasterDataProjectType(...a)) as typeof updateMasterDataProjectType,
      deleteMasterDataProjectType: ((...a: Parameters<typeof deleteMasterDataProjectType>) =>
        actionsRef.current.deleteMasterDataProjectType(...a)) as typeof deleteMasterDataProjectType,
      addMasterDataProcurementType: ((...a: Parameters<typeof addMasterDataProcurementType>) =>
        actionsRef.current.addMasterDataProcurementType(...a)) as typeof addMasterDataProcurementType,
      updateMasterDataProcurementType: ((...a: Parameters<typeof updateMasterDataProcurementType>) =>
        actionsRef.current.updateMasterDataProcurementType(...a)) as typeof updateMasterDataProcurementType,
      deleteMasterDataProcurementType: ((...a: Parameters<typeof deleteMasterDataProcurementType>) =>
        actionsRef.current.deleteMasterDataProcurementType(...a)) as typeof deleteMasterDataProcurementType,
      saveReportingCalendarSetting: ((...a: Parameters<typeof saveReportingCalendarSetting>) =>
        actionsRef.current.saveReportingCalendarSetting(...a)) as typeof saveReportingCalendarSetting,
      saveReportingWeekDefinitions: ((...a: Parameters<typeof saveReportingWeekDefinitions>) =>
        actionsRef.current.saveReportingWeekDefinitions(...a)) as typeof saveReportingWeekDefinitions,
      resetReportingWeekDefinitions: ((...a: Parameters<typeof resetReportingWeekDefinitions>) =>
        actionsRef.current.resetReportingWeekDefinitions(...a)) as typeof resetReportingWeekDefinitions,
    }),
    []
  );

  const value = useMemo<MasterDataContextValue>(
    () => ({
      regions,
      companies,
      locations,
      blocks,
      materials,
      suppliers,
      users,
      approvalMatrix,
      projectCategories,
      projectTypes,
      procurementTypes,
      reportingCalendarSetting,
      reportingWeekDefinitions,
      ...stableActions,
    }),
    [
      regions,
      companies,
      locations,
      blocks,
      materials,
      suppliers,
      users,
      approvalMatrix,
      projectCategories,
      projectTypes,
      procurementTypes,
      reportingCalendarSetting,
      reportingWeekDefinitions,
      stableActions,
    ]
  );

  return <MasterDataContext.Provider value={value}>{children}</MasterDataContext.Provider>;
}

export function useMasterDataState(): MasterDataContextValue {
  const ctx = useContext(MasterDataContext);
  if (!ctx) {
    throw new Error("useMasterDataState harus digunakan di dalam AppStateProvider.");
  }
  return ctx;
}
