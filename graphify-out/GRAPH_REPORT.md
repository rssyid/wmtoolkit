# Graph Report - PM_Revamp  (2026-12-10)

## Corpus Check
- 329 files · ~318,062 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .example 1, (none) 1, .prisma 1)

## Summary
- 2512 nodes · 10141 edges · 108 communities (74 shown, 34 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 116 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `46688fe4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- DialogContent
- formatErrorMessage
- app-state-context.tsx
- rbac/page.tsx
- react
- slices.ts
- StatusPill
- reports/page.tsx
- actions/master-data.ts
- google-drive.ts
- auth-guard.ts
- DialogContent
- gantt-matrix-utils.ts
- Button
- package.json
- dependencies
- AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek)
- shared/index.ts
- Project
- afce-stepper.tsx
- unified-gantt.tsx
- users/page.tsx
- onboarding-guide.ts
- execution/page.tsx
- types/index.ts
- searchable-select.tsx
- dashboard/page.tsx
- collaboration-drawer.tsx
- 3. Model Transaksional & Sistem (`24 Model`)
- app-topbar.tsx
- settings/page.tsx
- demo-projects-seed.ts
- projects-workflow-context.tsx
- approval-sheet-data.ts
- report-export-utils.ts
- report-weekly-outlook-utils.ts
- MasterDataProvider
- state-slices.ts
- cloudflare-r2.ts
- clsx
- @prisma/adapter-pg
- @radix-ui/react-avatar
- app-layout-shell.tsx
- quality
- compilerOptions
- master-data-utils.ts
- rate-limit.ts
- report-weekly-image-capture.ts
- Laporan Audit Kode & Arsitektur WM-Toolkit
- report-wm-summary-utils.ts
- upload/route.ts
- package.json
- check-deadlines/route.ts
- admin.ts
- user-ui-context.tsx
- MasterDataUsersContent
- components.json
- PRD - Product Requirements Document
- auth.ts
- googleapis
- page-title-utils.ts
- scurve-chart.tsx
- master-data-page-header.tsx
- next.config.ts
- dashboard/layout.tsx
- guide/layout.tsx
- app/layout.tsx
- login/layout.tsx
- approval-matrix/layout.tsx
- locations/layout.tsx
- materials/layout.tsx
- Panduan Deployment WM-Toolkit ke Vercel
- procurement-types/layout.tsx
- project-categories/layout.tsx
- project-types/layout.tsx
- rbac/layout.tsx
- suppliers/layout.tsx
- users/layout.tsx
- master-data/page.tsx
- notifications/layout.tsx
- reports/layout.tsx
- settings/layout.tsx
- workspace/layout.tsx
- @aws-sdk/s3-request-presigner
- docx
- WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan
- @prisma/client@^7.10.1
- @radix-ui/react-dialog
- @radix-ui/react-popover
- scripts
- Architecture - Arsitektur WM-Toolkit
- 2. Arsitektur Terpadu Workspace Proyek
- Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)
- CONTEXT.md - Konteks Proyek WM-Toolkit
- .eslintrc.json
- allowBuilds
- MVP Scope - WM-Toolkit
- tailwindcss
- document-attachments.ts
- postcss.config.mjs
- getCurrentWeekWindow
- next
- vercel.json

## God Nodes (most connected - your core abstractions)
1. `cn()` - 214 edges
2. `Button` - 179 edges
3. `react` - 146 edges
4. `formatActionError()` - 140 edges
5. `recordServerAuditLog()` - 117 edges
6. `requireRole()` - 116 edges
7. `lucide-react` - 110 edges
8. `Input` - 106 edges
9. `useAppState()` - 104 edges
10. `StatusPill()` - 96 edges

## Surprising Connections (you probably didn't know these)
- `7. Analisis Risiko Operasional & Mitigasi` --references--> `buildWmSummaryReport()`  [INFERRED]
  AUDIT.md → src/lib/report-wm-summary-utils.ts
- `API Routes (`src/app/api/`)` --references--> `validateUploadMagicBytes()`  [INFERRED]
  docs/ARCHITECTURE.md → src/lib/upload-validation.ts
- `1. Keunggulan Cloudflare R2 untuk WM-Toolkit` --references--> `authorizeStorageFileAccess()`  [INFERRED]
  docs/CLOUDFLARE-R2-SETUP.md → src/server/document-attachments.ts
- `Pola Arsitektur & Optimasi` --references--> `measureServerTiming()`  [INFERRED]
  docs/ARCHITECTURE.md → src/server/perf-logger.ts
- `F1. CRUD Proyek, WBS, BOQ, Jadwal, & Progress` --references--> `ScheduleRevision`  [INFERRED]
  docs/PRD.md → src/types/index.ts

## Import Cycles
- None detected.

## Communities (108 total, 34 thin omitted)

### Community 0 - "DialogContent"
Cohesion: 0.06
Nodes (43): ProjectDetailLayout(), ProjectOverviewTab(), ArchiveTarget, UnifiedProcurementHub(), UnifiedProcurementHubContent(), handleFileUpload(), handleSubmit(), GoodsHandoverDialog() (+35 more)

### Community 1 - "formatErrorMessage"
Cohesion: 0.07
Nodes (56): ProjectsWorkflowProvider(), addBoqItem(), addDailyProgress(), addProject(), addWeeklyProgress(), addWorkItem(), closeProject(), createAfce() (+48 more)

### Community 2 - "app-state-context.tsx"
Cohesion: 0.14
Nodes (59): Ringkasan Metrik & Komunitas Utama, bcryptjs, runTestSuite(), MasterDataContext, processAfceApprovalAction(), softDeleteAfceAction(), submitAfceApprovalAction(), addAttachmentAction() (+51 more)

### Community 3 - "rbac/page.tsx"
Cohesion: 0.08
Nodes (30): LocationTabKey, MasterDataLocationsContent(), handleInspectEstateBlocks(), handleTabChange(), MasterDataLocationsPage(), resolveLocationTab(), VALID_TABS, FLAT_PERMISSION_ROWS (+22 more)

### Community 4 - "react"
Cohesion: 0.14
Nodes (32): class-variance-authority, lucide-react, react, sonner, CallbackUrlReader(), LoginPage(), sanitizeCallbackUrl(), PROJECT_TEMPLATES (+24 more)

### Community 5 - "slices.ts"
Cohesion: 0.10
Nodes (63): A. Halaman Aplikasi (`36 page.tsx`), 4. Model Master Data (`10 Model`), AuditLogDetailDialogProps, DashboardFilterBarProps, LocationsBlocksTabProps, LocationsCompaniesTabProps, LocationsEstatesTabProps, LocationsRegionsTabProps (+55 more)

### Community 6 - "StatusPill"
Cohesion: 0.12
Nodes (31): ENTITY_FILTER_OPTIONS, HistoryTab(), mapEntityFilterToTypes(), WIB_FORMATTER, handleSubmit(), formatTimestamp(), AuditLogDetailDialog(), getAuditActionTone() (+23 more)

### Community 7 - "reports/page.tsx"
Cohesion: 0.09
Nodes (33): PortfolioCharts, ReportsPage(), ReportsPageContent(), handleCopyWmPng(), ReportsTab, WeeklyOutlookCharts, PortfolioCharts(), PortfolioChartsProps (+25 more)

### Community 8 - "actions/master-data.ts"
Cohesion: 0.04
Nodes (74): zod, USER_PUBLIC_SELECT, AddAttachmentSchema, AddCommentSchema, APPROVAL_LEVEL_ENUM, ApprovalMatrixRuleBaseSchema, BoqItemInputSchema, CloseProjectSchema (+66 more)

### Community 9 - "google-drive.ts"
Cohesion: 0.13
Nodes (37): createSamplePdf(), main(), VALID_PNG_BUFFER, main(), main(), main(), cleanEnvValue(), isGoogleDriveEnvConfigured() (+29 more)

### Community 10 - "auth-guard.ts"
Cohesion: 0.09
Nodes (31): handleOpenDriveFolder(), createProjectAction(), emptyRecycleBinAction(), getProjectDriveFolderAction(), hardDeleteProjectAction(), updateProjectAction(), cascadeDeleteSingleProject(), PrismaTx (+23 more)

### Community 11 - "DialogContent"
Cohesion: 0.11
Nodes (33): AFCEApprovalTab(), AFCEActionDialog(), AFCECreateDialog(), AFCEEditDialog(), OnboardingWelcomeDialog(), RINGKASAN_FASE, AttachmentPreviewProps, AvatarPickerDialog() (+25 more)

### Community 12 - "gantt-matrix-utils.ts"
Cohesion: 0.10
Nodes (32): handleQuickSubmit(), WmSummaryEditDrawerProps, buildManualOverrideLookup(), buildMergedScheduleMatrix(), calculateDynamicWeekColumns(), formatShortIdDate(), getLatestDate(), groupWeeksByMonth() (+24 more)

### Community 13 - "Button"
Cohesion: 0.09
Nodes (19): ErrorBoundary(), GLOSSARY_CATEGORIES, GlossaryCategoryFilter, GuidePage(), NotFound(), OnboardingChecklistBanner(), OnboardingChecklistBannerProps, MaintenanceDangerTab() (+11 more)

### Community 14 - "package.json"
Cohesion: 0.08
Nodes (25): devDependencies, autoprefixer@^10.4.20, eslint@^9.39.5, eslint-config-next@15.1.0, postcss@^8.4.49, prisma@7.10.1, tsx@^4.23.15, @types/bcryptjs@^3.0.0 (+17 more)

### Community 15 - "dependencies"
Cohesion: 0.07
Nodes (28): dependencies, @aws-sdk/client-s3@^3.1183.0, bcryptjs@^3.0.3, class-variance-authority@^0.7.1, jspdf-autotable@^5.0.9, lucide-react@^1.16.0, next@^15.1.0, pg@^8.23.1 (+20 more)

### Community 16 - "AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek)"
Cohesion: 0.06
Nodes (31): AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek), Aturan Anti-AI Slop (Wajib Dipatuhi), Aturan Design System & UI/UX (Acuan Wajib), Aturan Wajib, Konsep Kunci, Peran Agent, Struktur Folder, Teknologi (+23 more)

### Community 17 - "shared/index.ts"
Cohesion: 0.09
Nodes (37): 5. Spesifikasi Shared Components (Fase 1), UnifiedGantt, WorkspaceContent(), WorkspacePage(), RISK_PRINT_CLASS_MAP, RISK_TONE_MAP, WmSummaryTable, AvatarGroup() (+29 more)

### Community 18 - "Project"
Cohesion: 0.12
Nodes (46): F3. Jalur Barang: PR -> Evaluasi Vendor -> PO -> GR -> BAST, AFCECreateDialogProps, AFCEEditDialogProps, GoodsHandoverDialogProps, GRReceiptDialogProps, POCreateDialogProps, PRRecordDialogProps, VendorEvaluationDialogProps (+38 more)

### Community 19 - "afce-stepper.tsx"
Cohesion: 0.08
Nodes (39): AFCEActionDialogProps, AFCEStepper(), handleCopyTimelineImage(), AFCEStepperProps, resolveTimelineStatus(), INDICATOR_CLASSES, Timeline(), TimelineContent() (+31 more)

### Community 20 - "unified-gantt.tsx"
Cohesion: 0.12
Nodes (20): BULAN_INDO, formatDateLabel(), formatMonthKey(), formatMonthLabel(), GanttFilter, GanttZoom, getQuarterLabel(), MonthGroup (+12 more)

### Community 21 - "users/page.tsx"
Cohesion: 0.05
Nodes (67): LevelCell(), LevelCellProps, MasterDataApprovalMatrixPage(), handleDeactivateInstead(), handleToggleTierStatus(), SIMULATOR_PRESETS, MasterDataMaterialsPage(), handleDeactivateInstead() (+59 more)

### Community 22 - "onboarding-guide.ts"
Cohesion: 0.12
Nodes (29): StepNodeButton(), WorkflowBranchMap(), WorkflowBranchMapProps, FALLBACK_ONBOARDING_CONTEXT, OnboardingContext, OnboardingContextType, OnboardingProvider(), ResetAllOnboardingResult (+21 more)

### Community 23 - "execution/page.tsx"
Cohesion: 0.07
Nodes (13): normalizeExecutionTab(), UnifiedExecutionHub(), UnifiedExecutionHubContent(), handleSaveEditProject(), ProgressPeriodTab, CurrencyTextProps, ScheduleGanttMatrix(), handleResetCellToAuto() (+5 more)

### Community 24 - "types/index.ts"
Cohesion: 0.07
Nodes (47): GDriveLinkDialogProps, GDriveUploadDialogProps, NotificationChannelItem, AppStateContext, AppStateContextType, NotificationsContextValue, ProjectCollaborationContextValue, BoqItemInput (+39 more)

### Community 25 - "searchable-select.tsx"
Cohesion: 0.08
Nodes (34): AddProjectWizard(), handleNext(), handleSaveProject(), validateStep1(), validateStep2(), validateStep3(), CircularProgressRing(), MentionPicker() (+26 more)

### Community 26 - "dashboard/page.tsx"
Cohesion: 0.27
Nodes (10): DashboardContent(), handleTabChange(), DashboardPage(), DashboardTab, formatCompactIDR(), resolveTabParam(), UnifiedGantt, DashboardFilterState (+2 more)

### Community 27 - "collaboration-drawer.tsx"
Cohesion: 0.15
Nodes (18): CommentsPage(), DocumentsTab(), CommentForm(), CommentFormProps, CommentList(), CommentListProps, extractDriveFileIdFromUrl(), GDriveLinkDialog() (+10 more)

### Community 28 - "3. Model Transaksional & Sistem (`24 Model`)"
Cohesion: 0.11
Nodes (24): 1. Daftar Enum (`11 Enum`), 2. Entity Relationship, 3. Model Transaksional & Sistem (`24 Model`), 5. Indeks Performa & Soft Delete, Data Model - Skema Database WM-Toolkit, Konsep Utama, 3. Fitur Utama (MVP Terimplementasi + Pengembangan Terkini), F10. Audit Log & Modul Operasional Pendukung (+16 more)

### Community 29 - "app-topbar.tsx"
Cohesion: 0.10
Nodes (29): AppTopbar(), AppTopbarProps, BreadcrumbSegment, getRoleAvatarClass(), getRoleTone(), ThemeToggle(), ThemeToggleProps, CardDescription (+21 more)

### Community 30 - "settings/page.tsx"
Cohesion: 0.06
Nodes (39): getInitials(), ROLE_PILL_TONE, SETTINGS_NAV_ITEMS, SettingsNavItem, SettingsPage(), SettingsPageContent(), handleFocusIncompleteField(), handleTabKeyDown() (+31 more)

### Community 31 - "demo-projects-seed.ts"
Cohesion: 0.06
Nodes (47): adapter, pool, prisma, seedDatabase(), INITIAL_APPROVAL_MATRIX, INITIAL_BLOCKS, INITIAL_COMPANIES, INITIAL_LOCATIONS (+39 more)

### Community 32 - "projects-workflow-context.tsx"
Cohesion: 0.15
Nodes (45): ProjectsWorkflowContext, createAfceAction(), restoreAfceAction(), syncAfceWithMatrixAction(), updateAfceAction(), createPoAction(), createPrAction(), deleteGoodsReceiptAction() (+37 more)

### Community 33 - "approval-sheet-data.ts"
Cohesion: 0.07
Nodes (34): jspdf@^4.2.1, jspdf, handleDownload(), ApprovalSheetBoqRow, ApprovalSheetKeyValue, ApprovalSheetMeta, ApprovalSheetSignatureColumn, ApprovalSheetWorkItemRow (+26 more)

### Community 34 - "report-export-utils.ts"
Cohesion: 0.09
Nodes (44): handleDownloadWmPng(), handleExportCsv(), handleExportExcel(), handleExportCSV(), getJakartaDateStr(), WmSummaryTableProps, escapeCsvCell(), exportPortfolioToCsv() (+36 more)

### Community 35 - "report-weekly-outlook-utils.ts"
Cohesion: 0.09
Nodes (42): WeeklyAttentionTableProps, WeeklyOutlookEditDrawerProps, WeeklyOutlookSummaryProps, DocFlagCell(), EXEC_STATUS_TONE, OUTLOOK_TONE, OutlookBadge(), ProgressBarCell() (+34 more)

### Community 36 - "MasterDataProvider"
Cohesion: 0.10
Nodes (39): MasterDataProvider(), addApprovalMatrixRule(), addMasterDataBlock(), addMasterDataCompany(), addMasterDataLocation(), addMasterDataMaterial(), addMasterDataProcurementType(), addMasterDataProjectCategory() (+31 more)

### Community 37 - "state-slices.ts"
Cohesion: 0.11
Nodes (32): handleChangePassword(), useMasterDataState(), NotificationsContext, NotificationsProvider(), ProjectCollaborationContext, ProjectCollaborationProvider(), useProjectsWorkflowState(), InitialAppStatePayload (+24 more)

### Community 38 - "cloudflare-r2.ts"
Cohesion: 0.17
Nodes (28): main(), buildAttachmentContentDisposition(), buildR2ObjectKey(), checkR2Connection(), classifyR2Status(), CloudflareR2Error, createR2Client(), createR2PresignedDownloadUrl() (+20 more)

### Community 42 - "app-layout-shell.tsx"
Cohesion: 0.23
Nodes (12): AppLayoutShell(), handleToggleDesktopSidebar(), handleToggleMobileMenu(), handleToggleSidebar(), SheetContent, SheetContentProps, SheetDescription, SheetFooter() (+4 more)

### Community 43 - "quality"
Cohesion: 0.07
Nodes (27): concurrency, cancel-in-progress, group, AUTH_SECRET, DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL, jobs (+19 more)

### Community 44 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 45 - "master-data-utils.ts"
Cohesion: 0.13
Nodes (22): MasterDataProcurementTypesPage(), MasterDataProjectCategoriesPage(), MasterDataProjectTypesPage(), handleSubmit(), analyzeApprovalMatrixCoverage(), buildClassificationUsageCounts(), buildLocationUsageCounts(), buildMasterDataAlerts() (+14 more)

### Community 46 - "rate-limit.ts"
Cohesion: 0.11
Nodes (13): GET, POST(), handlers, BucketEntry, checkRateLimit(), clearAllRateLimitsForTest(), extractClientIp(), globalForRateLimit (+5 more)

### Community 47 - "report-weekly-image-capture.ts"
Cohesion: 0.13
Nodes (19): handlePrintPdf(), downloadWmSummaryPdf(), CanvasPdfSlice, computeCanvasPdfSlices(), ComputeCanvasPdfSlicesParams, exportCanvasToPdfFile(), RenderedReportCanvas, ATT_COLUMNS (+11 more)

### Community 48 - "Laporan Audit Kode & Arsitektur WM-Toolkit"
Cohesion: 0.17
Nodes (11): 1. Pemetaan Rute App Router & API, 2. Struktur Komponen Repositori, 4. Alur Navigasi Antar Halaman, 5. Matriks Kesiapan Fitur (MVP & Pengembangan Lanjutan), 6. Status Penyelesaian Kesenjangan Teknis (Resolution Log), 7. Analisis Risiko Operasional & Mitigasi, 8. Arsitektur Produksi Saat Ini, 9. Kronologi Pembaruan Pasca-Audit (Desember 2026) (+3 more)

### Community 49 - "report-wm-summary-utils.ts"
Cohesion: 0.15
Nodes (21): buildWmSummaryReport(), computeMaterialOnsitePercent(), computePoAutoRiskStatus(), computeWorkItemAutoRiskStatus(), formatLastUpdateLabel(), formatQuantityBreakdown(), formatQuantityNumber(), ID_MONTHS_FULL (+13 more)

### Community 50 - "upload/route.ts"
Cohesion: 0.18
Nodes (18): maxDuration, POST(), maxDuration, POST(), handleFileSelect(), ALLOWED_UPLOAD_EXTENSIONS, ALLOWED_UPLOAD_MIMES, CANONICAL_MIME_BY_EXTENSION (+10 more)

### Community 51 - "package.json"
Cohesion: 0.10
Nodes (19): cmdk@^1.1.1, date-fns@^4.1.0, next-themes@^0.4.4, @radix-ui/react-separator@^1.2.0, @radix-ui/react-switch@^1.4.1, tailwind-merge@^3.0.2, engines, node (+11 more)

### Community 52 - "check-deadlines/route.ts"
Cohesion: 0.18
Nodes (15): authorizeCronRequest(), dynamic, GET(), isValidBearerSecret(), maxDuration, POST(), runDeadlineCheck(), createBatchTargetedNotificationsTx() (+7 more)

### Community 53 - "admin.ts"
Cohesion: 0.23
Nodes (11): main(), AppStateCoordinator(), clearDemoDataAction(), resetAllUsersOnboardingAction(), resetToEmptyProductionAction(), seedDemoProjectsAction(), seedMasterDataAction(), deleteAllTransactionTablesTx() (+3 more)

### Community 54 - "user-ui-context.tsx"
Cohesion: 0.36
Nodes (12): UserUiContext, UserUiProvider(), AccessControlProject, AccessControlUser, canAccessCompany(), canApproveProject(), canManageProject(), canViewProject() (+4 more)

### Community 55 - "MasterDataUsersContent"
Cohesion: 0.21
Nodes (8): getInitials(), getRoleBadge(), MasterDataUsersContent(), handleDeactivateInstead(), handleOpenEdit(), handleToggleStatus(), MasterDataUsersPage(), resolveSystemRole()

### Community 56 - "components.json"
Cohesion: 0.12
Nodes (16): aliases, components, hooks, lib, ui, utils, rsc, $schema (+8 more)

### Community 57 - "PRD - Product Requirements Document"
Cohesion: 0.33
Nodes (5): 1. Tujuan, 2. Target Pengguna (4 Peran RBAC + Isolasi PT), 4. Non-Functional, Keamanan, & Standar UI/UX, 5. Out of Scope, PRD - Product Requirements Document

### Community 58 - "auth.ts"
Cohesion: 0.29
Nodes (7): next-auth@5.0.0-beta.32, next-auth, authConfig, signIn, signOut, { auth }, config

### Community 60 - "page-title-utils.ts"
Cohesion: 0.39
Nodes (6): APP_TITLE_PREFIX, MASTER_DATA_LABELS, normalizePath(), PROJECT_SUBROUTE_LABELS, resolvePageLabel(), resolvePageTitle()

### Community 61 - "scurve-chart.tsx"
Cohesion: 0.33
Nodes (5): recharts@^2.15.1, recharts, SCurveChart, SCurveChartProps, AutoSCurvePoint

### Community 62 - "master-data-page-header.tsx"
Cohesion: 0.50
Nodes (3): MasterDataPageHeaderProps, MasterDataSummaryItem, VALUE_TONE_CLASSES

### Community 66 - "app/layout.tsx"
Cohesion: 0.16
Nodes (11): 3. State Management, Persistensi, & Seed Data Terkini, dynamic, ibmPlexMono, metadata, plusJakartaSans, RootLayout(), auth, SessionProvider() (+3 more)

### Community 71 - "Panduan Deployment WM-Toolkit ke Vercel"
Cohesion: 0.05
Nodes (36): 1. Keunggulan Cloudflare R2 untuk WM-Toolkit, 2. Langkah Pengaturan di Cloudflare Dashboard, 3. Konfigurasi Environment Variables, 4. Uji Koneksi & Upload End-to-End, 5. Troubleshooting Umum, A. Pada `.env` Lokal, B. Pada Vercel Dashboard (Produksi & Preview), Langkah 1: Buat Bucket R2 (+28 more)

### Community 78 - "master-data/page.tsx"
Cohesion: 0.20
Nodes (13): DOMAIN_DESCRIPTIONS, DOMAIN_LABELS, DOMAIN_ORDER, DomainFilter, DomainKey, formatAuditAction(), formatInactiveSuffix(), MasterDataHubPage() (+5 more)

### Community 85 - "WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan"
Cohesion: 0.15
Nodes (12): Fitur Utama, Grafik Arsitektur Kode (Graphify), Instalasi & Pengembangan, Konsep Kunci Operasional, Memperbarui Grafik Secara Lokal (PowerShell), Menjalankan Build Produksi Lokal, Pengujian, Lint, & Build Produksi, Prasyarat (+4 more)

### Community 97 - "scripts"
Cohesion: 0.17
Nodes (12): scripts, build, db:push, db:seed, db:seed:demo, dev, lint, postinstall (+4 more)

### Community 105 - "Architecture - Arsitektur WM-Toolkit"
Cohesion: 0.22
Nodes (8): Alur Data Utama (Dua Cabang setelah AFCE), API Routes (`src/app/api/`), Architecture - Arsitektur WM-Toolkit, Arsitektur Frontend & Design System, High-Level, Keamanan & Kontrol Akses, Pola Arsitektur & Optimasi, Stack

### Community 106 - "2. Arsitektur Terpadu Workspace Proyek"
Cohesion: 0.18
Nodes (10): 1. Diagram Alur Kerja End-to-End & Status Halaman, 2. Arsitektur Terpadu Workspace Proyek, 3. Alur Pelaporan (`/reports`) & Pengaturan (`/settings`), 4. Matriks Pemetaan Lengkap Alur Kerja, A. 4 Primary Integrated Tabs, A. Hub Pelaporan (`/reports` - 3 Tab + Submenu Sidebar), B. Hub Pengaturan (`/settings` - 5 Sub-Tab Terkelompok), B. Universal Collaboration Drawer (`Sheet`) (+2 more)

### Community 110 - "Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)"
Cohesion: 0.22
Nodes (8): Alur Utama, Konsep, Matriks Approval, Notifikasi & Pemeriksaan Cron Harian (`/api/cron/check-deadlines`), Otorisasi & Guardrails Workflow Server-Side, Pelaporan Berkala & Dokumen Cetak (`/reports`), Soft Delete & Aturan Pemulihan, Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)

### Community 111 - "CONTEXT.md - Konteks Proyek WM-Toolkit"
Cohesion: 0.33
Nodes (5): CONTEXT.md - Konteks Proyek WM-Toolkit, Deskripsi, Keputusan Penting, Pengguna & Role, Skala

### Community 112 - ".eslintrc.json"
Cohesion: 0.33
Nodes (5): extends, rules, react/no-unescaped-entities, @typescript-eslint/no-explicit-any, next/core-web-vitals

### Community 113 - "allowBuilds"
Cohesion: 0.33
Nodes (5): allowBuilds, core-js, esbuild, prisma, @prisma/engines

### Community 116 - "MVP Scope - WM-Toolkit"
Cohesion: 0.40
Nodes (4): Cakupan Rilis Pertama (MVP - Terimplementasi Penuh), Kriteria Selesai, MVP Scope - WM-Toolkit, Pengembangan Pasca-MVP yang Sudah Rilis

### Community 117 - "tailwindcss"
Cohesion: 0.50
Nodes (3): tailwindcss@^3.4.17, tailwindcss, config

### Community 118 - "document-attachments.ts"
Cohesion: 0.10
Nodes (32): dynamic, GET(), maxDuration, dynamic, GET(), INLINE_PREVIEW_MIMES, maxDuration, dynamic (+24 more)

### Community 139 - "vercel.json"
Cohesion: 0.40
Nodes (4): crons, framework, regions, $schema

## Knowledge Gaps
- **1 isolated node(s):** `next/core-web-vitals`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 799 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **34 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `DialogContent`, `rbac/page.tsx`, `react`, `StatusPill`, `reports/page.tsx`, `auth-guard.ts`, `DialogContent`, `Button`, `dependencies`, `shared/index.ts`, `Project`, `unified-gantt.tsx`, `users/page.tsx`, `onboarding-guide.ts`, `execution/page.tsx`, `searchable-select.tsx`, `dashboard/page.tsx`, `collaboration-drawer.tsx`, `app-topbar.tsx`, `settings/page.tsx`, `report-weekly-outlook-utils.ts`, `app-layout-shell.tsx`, `rate-limit.ts`, `upload/route.ts`, `package.json`, `check-deadlines/route.ts`, `admin.ts`, `auth.ts`, `master-data-page-header.tsx`, `next.config.ts`, `dashboard/layout.tsx`, `guide/layout.tsx`, `app/layout.tsx`, `login/layout.tsx`, `approval-matrix/layout.tsx`, `locations/layout.tsx`, `materials/layout.tsx`, `procurement-types/layout.tsx`, `project-categories/layout.tsx`, `project-types/layout.tsx`, `rbac/layout.tsx`, `suppliers/layout.tsx`, `users/layout.tsx`, `master-data/page.tsx`, `notifications/layout.tsx`, `reports/layout.tsx`, `settings/layout.tsx`, `workspace/layout.tsx`, `document-attachments.ts`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **What connects `next/core-web-vitals` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DialogContent` be split into smaller, more focused modules?**
  _Cohesion score 0.06269592476489028 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `DialogContent`, `app-state-context.tsx`, `rbac/page.tsx`, `StatusPill`, `reports/page.tsx`, `DialogContent`, `Button`, `dependencies`, `shared/index.ts`, `Project`, `afce-stepper.tsx`, `unified-gantt.tsx`, `users/page.tsx`, `onboarding-guide.ts`, `execution/page.tsx`, `types/index.ts`, `searchable-select.tsx`, `dashboard/page.tsx`, `collaboration-drawer.tsx`, `app-topbar.tsx`, `settings/page.tsx`, `projects-workflow-context.tsx`, `report-weekly-outlook-utils.ts`, `state-slices.ts`, `app-layout-shell.tsx`, `master-data-utils.ts`, `package.json`, `user-ui-context.tsx`, `scurve-chart.tsx`, `master-data-page-header.tsx`, `app/layout.tsx`, `master-data/page.tsx`?**
  _High betweenness centrality (0.067) - this node is a cross-community bridge._
- **Should `formatErrorMessage` be split into smaller, more focused modules?**
  _Cohesion score 0.07205513784461152 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `app-topbar.tsx` to `DialogContent`, `app-state-context.tsx`, `rbac/page.tsx`, `react`, `StatusPill`, `reports/page.tsx`, `DialogContent`, `Button`, `shared/index.ts`, `Project`, `afce-stepper.tsx`, `unified-gantt.tsx`, `users/page.tsx`, `onboarding-guide.ts`, `execution/page.tsx`, `searchable-select.tsx`, `collaboration-drawer.tsx`, `settings/page.tsx`, `report-weekly-outlook-utils.ts`, `app-layout-shell.tsx`, `MasterDataUsersContent`, `master-data-page-header.tsx`, `master-data/page.tsx`?**
  _High betweenness centrality (0.065) - this node is a cross-community bridge._
- **Should `app-state-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13696456901110524 - nodes in this community are weakly interconnected._