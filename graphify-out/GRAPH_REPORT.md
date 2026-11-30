# Graph Report - PM_Revamp  (2026-11-30)

## Corpus Check
- 208 files · ~194,487 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 3 file(s) not represented in the graph (top: .example 1, (none) 1, .prisma 1)

## Summary
- 1620 nodes · 6424 edges · 72 communities (63 shown, 9 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 47 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- DialogContent
- AppStateProvider
- app-state-context.tsx
- useAppState
- SelectContent
- server/initial-state.ts
- dashboard-widgets.tsx
- reports/page.tsx
- actions/master-data.ts
- google-drive.ts
- db.ts
- react
- gantt-matrix-utils.ts
- react
- package.json
- dependencies
- AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek)
- shared/index.ts
- Project
- cn
- unified-gantt.tsx
- Button
- onboarding-guide.ts
- UnifiedExecutionHubContent
- types/index.ts
- searchable-select.tsx
- dashboard/page.tsx
- new/page.tsx
- Entity Relationship
- app-topbar.tsx
- utils.ts
- admin.ts
- app-sidebar.tsx
- formatIDDate
- xlsx-writer.ts
- report-export-utils.ts
- afce-stepper.tsx
- portfolio-charts.tsx
- ScheduleGanttMatrix
- clsx
- @prisma/adapter-pg
- @radix-ui/react-avatar
- app-layout-shell.tsx
- MasterDataLocationsContent
- compilerOptions
- @radix-ui/react-select
- Laporan Audit Kode & Arsitektur WM-Toolkit
- components.json
- 3. Fitur MVP (semua wajib rilis pertama)
- projects.ts
- AddProjectWizard
- AFCEDocument
- app/layout.tsx
- 2. Langkah-demi-Langkah Pengaturan di Google Cloud Console
- master-data/page.tsx
- WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan
- date-picker-input.tsx
- scripts
- Architecture - Arsitektur WM-Toolkit
- 2. Arsitektur Terpadu Workspace Proyek
- Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)
- CONTEXT.md - Konteks Proyek WM-Toolkit
- .eslintrc.json
- allowBuilds
- MVP Scope - WM-Toolkit
- tailwindcss
- master-data/layout.tsx
- postcss.config.mjs
- getCurrentWeekWindow
- next
- vercel.json
- { GET, POST }

## God Nodes (most connected - your core abstractions)
1. `cn()` - 160 edges
2. `Button` - 138 edges
3. `react` - 113 edges
4. `useAppState()` - 111 edges
5. `formatActionError()` - 102 edges
6. `safeRevalidatePath()` - 99 edges
7. `AppStateProvider()` - 96 edges
8. `recordServerAuditLog()` - 94 edges
9. `lucide-react` - 90 edges
10. `Input` - 86 edges

## Surprising Connections (you probably didn't know these)
- `3. Mock Data & State Management Terkini` --references--> `AppStateProvider()`  [INFERRED]
  AUDIT.md → src/context/app-state-context.tsx
- `5. Spesifikasi Shared Components (Fase 1)` --references--> `CompactTable()`  [INFERRED]
  docs/DESIGN.md → src/components/shared/compact-table.tsx
- `5. Spesifikasi Shared Components (Fase 1)` --references--> `StatusBadge()`  [INFERRED]
  docs/DESIGN.md → src/components/shared/status-badge.tsx
- `5. Spesifikasi Shared Components (Fase 1)` --references--> `StatusPill()`  [INFERRED]
  docs/DESIGN.md → src/components/shared/status-pill.tsx
- `5. Spesifikasi Shared Components (Fase 1)` --references--> `ThemeToggle()`  [INFERRED]
  docs/DESIGN.md → src/components/shared/theme-toggle.tsx

## Import Cycles
- None detected.

## Communities (72 total, 9 thin omitted)

### Community 0 - "DialogContent"
Cohesion: 0.10
Nodes (28): ProjectDetailLayout(), ProjectOverviewTab(), ArchiveTarget, UnifiedProcurementHub(), UnifiedProcurementHubContent(), AFCEActionDialog(), AFCEEditDialog(), AuditLogDetailDialog() (+20 more)

### Community 1 - "AppStateProvider"
Cohesion: 0.05
Nodes (91): AppStateProvider(), addApprovalMatrixRule(), addAttachment(), addBoqItem(), addComment(), addDailyProgress(), addMasterDataBlock(), addMasterDataCompany() (+83 more)

### Community 2 - "app-state-context.tsx"
Cohesion: 0.13
Nodes (81): runTestSuite(), AppStateContext, InitialAppStatePayload, clearDemoDataAction(), deleteAllTransactionTablesTx(), resetToEmptyProductionAction(), seedMasterDataAction(), processAfceApprovalAction() (+73 more)

### Community 3 - "useAppState"
Cohesion: 0.08
Nodes (25): GuidePage(), FLAT_PERMISSION_ROWS, FlatPermissionRow, MasterDataRbacPage(), PERMISSION_MATRIX, PermissionRow, ROLES_INFO, SettingsPage() (+17 more)

### Community 4 - "SelectContent"
Cohesion: 0.13
Nodes (16): DocumentsTab(), DashboardFilterBar(), CATEGORY_OPTIONS, extractDriveFileIdFromUrl(), GDriveLinkDialog(), handleSubmit(), isValidHttpsUrl(), GDriveUploadDialog() (+8 more)

### Community 5 - "server/initial-state.ts"
Cohesion: 0.12
Nodes (31): DashboardFilterBarProps, GDriveLinkDialogProps, GDriveUploadDialogProps, AppStateContextType, AFCE_STATUS_MAP, CorePayload, InitialAppStateData, InitialAppStateResult (+23 more)

### Community 6 - "dashboard-widgets.tsx"
Cohesion: 0.27
Nodes (12): ENTITY_FILTER_OPTIONS, HistoryTab(), WIB_FORMATTER, AFCEStepper(), AuditLogDetailDialogProps, getAuditActionTone(), DashboardWidgets(), DashboardWidgetsProps (+4 more)

### Community 7 - "reports/page.tsx"
Cohesion: 0.16
Nodes (16): ReportsPage(), ReportsPageContent(), PortfolioCharts(), PortfolioExecutiveSummary(), PortfolioFilterBar(), PortfolioFilterBarProps, buildPortfolioReportRows(), computeLocationBreakdown() (+8 more)

### Community 8 - "actions/master-data.ts"
Cohesion: 0.06
Nodes (47): toAfceDbStatus(), updateAfceAction(), USER_PUBLIC_SELECT, AddAttachmentSchema, AddCommentSchema, APPROVAL_LEVEL_ENUM, ApprovalMatrixRuleBaseSchema, ChangePasswordSchema (+39 more)

### Community 9 - "google-drive.ts"
Cohesion: 0.07
Nodes (40): googleapis@^189.0.0, googleapis, createSamplePdf(), main(), VALID_PNG_BUFFER, main(), main(), main() (+32 more)

### Community 10 - "db.ts"
Cohesion: 0.07
Nodes (34): addNotification(), clearAllNotificationsAction(), createNotificationAction(), deleteNotificationAction(), markAllNotificationsAsReadAction(), markNotificationAsReadAction(), updateNotificationSettingAction(), createPoAction() (+26 more)

### Community 11 - "react"
Cohesion: 0.07
Nodes (24): getInitials(), getRoleBadge(), MasterDataUsersPage(), CommentList(), CommentListProps, AuditLogViewer(), handleExportCSV(), getJakartaDateStr() (+16 more)

### Community 12 - "gantt-matrix-utils.ts"
Cohesion: 0.15
Nodes (26): ProgressLogTablesProps, ScheduleGanttMatrixProps, buildManualOverrideLookup(), buildMergedScheduleMatrix(), BuildScheduleMatrixInput, calculateDynamicWeekColumns(), formatShortIdDate(), getLatestDate() (+18 more)

### Community 13 - "react"
Cohesion: 0.16
Nodes (26): lucide-react, react, sonner, GLOSSARY_CATEGORIES, GlossaryCategoryFilter, LevelCellProps, CommentFormProps, CATEGORY_OPTIONS (+18 more)

### Community 14 - "package.json"
Cohesion: 0.08
Nodes (32): devDependencies, autoprefixer@^10.4.20, eslint@^9.39.5, eslint-config-next@15.1.0, postcss@^8.4.49, prisma@7.10.1, puppeteer-core@^25.16.0, tsx@^4.23.15 (+24 more)

### Community 15 - "dependencies"
Cohesion: 0.05
Nodes (40): dependencies, bcryptjs@^3.0.3, cmdk@^1.1.1, date-fns@^4.1.0, lucide-react@^1.16.0, next@^15.1.0, next-themes@^0.4.4, pg@^8.23.1 (+32 more)

### Community 16 - "AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek)"
Cohesion: 0.06
Nodes (31): AGENTS.md - Aturan untuk AI Agent (Antigravity / Rules Resmi Proyek), Aturan Anti-AI Slop (Wajib Dipatuhi), Aturan Design System & UI/UX (Acuan Wajib), Aturan Wajib, Konsep Kunci, Peran Agent, Struktur Folder, Teknologi (+23 more)

### Community 17 - "shared/index.ts"
Cohesion: 0.11
Nodes (31): 5. Spesifikasi Shared Components (Fase 1), PortfolioViewMode, ProjectPreviewDrawer(), resolveProjectAssignees(), resolveProjectPriority(), STATUS_GROUPS, WorkspaceContent(), WorkspacePage() (+23 more)

### Community 18 - "Project"
Cohesion: 0.16
Nodes (22): GoodsHandoverDialogProps, GRReceiptDialogProps, POCreateDialogProps, PRRecordDialogProps, VendorEvaluationDialogProps, DailyProgressDialogProps, WeeklyProgressDialogProps, SPKCreateDialogProps (+14 more)

### Community 19 - "cn"
Cohesion: 0.11
Nodes (26): StatusBadge(), StatusBadgeProps, SelectLabel, SelectSeparator, Separator, Table, TableBody, TableCaption (+18 more)

### Community 20 - "unified-gantt.tsx"
Cohesion: 0.17
Nodes (12): BULAN_INDO, formatDateLabel(), formatMonthKey(), formatMonthLabel(), GanttFilter, GanttZoom, getQuarterLabel(), MonthGroup (+4 more)

### Community 21 - "Button"
Cohesion: 0.05
Nodes (14): ErrorBoundary(), LoginForm(), LoginPage(), MasterDataApprovalMatrixPage(), MasterDataMaterialsPage(), MasterDataProcurementTypesPage(), MasterDataProjectCategoriesPage(), MasterDataProjectTypesPage() (+6 more)

### Community 22 - "onboarding-guide.ts"
Cohesion: 0.13
Nodes (25): StepNodeButton(), WorkflowBranchMap(), WorkflowBranchMapProps, FALLBACK_ONBOARDING_CONTEXT, OnboardingContext, OnboardingContextType, OnboardingProvider(), DEFAULT_ONBOARDING_STORAGE (+17 more)

### Community 23 - "UnifiedExecutionHubContent"
Cohesion: 0.11
Nodes (19): normalizeExecutionTab(), UnifiedExecutionHub(), UnifiedExecutionHubContent(), handleQuickSubmit(), WorkItemInput, AutoSCurvePoint, buildAutoSCurveData(), calculateLinearPlannedProgress() (+11 more)

### Community 24 - "types/index.ts"
Cohesion: 0.08
Nodes (23): NOTIFICATION_CHANNELS, NotificationsTab(), BoqItemInput, AFCEApprovalRecord, AFCEStatus, APPROVAL_LEVEL_ORDER, AttachmentSource, AuditEntityType (+15 more)

### Community 25 - "searchable-select.tsx"
Cohesion: 0.19
Nodes (16): MentionPicker(), MentionPickerProps, GlobalSearch(), NavigationMenuItem, Command, CommandDialog(), CommandDialogProps, CommandEmpty (+8 more)

### Community 26 - "dashboard/page.tsx"
Cohesion: 0.18
Nodes (15): DashboardContent(), handleTabChange(), DashboardPage(), DashboardTab, formatCompactIDR(), resolveTabParam(), DashboardFilterState, ICON_TONE_CLASSES (+7 more)

### Community 27 - "new/page.tsx"
Cohesion: 0.22
Nodes (7): CommentsPage(), CommentForm(), Card, CardDescription, CardFooter, ProcurementType, ProjectType

### Community 28 - "Entity Relationship"
Cohesion: 0.09
Nodes (22): afce, approval_matrix_levels, approval_records, attachments, audit_logs, comments, Data Model - Skema Database WM-Toolkit, Entity Relationship (+14 more)

### Community 29 - "app-topbar.tsx"
Cohesion: 0.11
Nodes (18): AppTopbar(), AppTopbarProps, BreadcrumbSegment, getRoleAvatarClass(), getRoleTone(), MASTER_DATA_LABELS, PROJECT_SUBROUTE_LABELS, StatusPillProps (+10 more)

### Community 30 - "utils.ts"
Cohesion: 0.22
Nodes (10): handleSaveEditProject(), calculateDaysBetween(), calculateWeeksBetween(), ID_MONTHS, ID_MONTHS_FULL, isProjectDelayed(), resolveStatusMeta(), SemanticStatus (+2 more)

### Community 31 - "admin.ts"
Cohesion: 0.18
Nodes (17): adapter, pool, prisma, bcryptjs, INITIAL_APPROVAL_MATRIX, INITIAL_BLOCKS, INITIAL_COMPANIES, INITIAL_LOCATIONS (+9 more)

### Community 32 - "app-sidebar.tsx"
Cohesion: 0.24
Nodes (7): LevelCell(), AppSidebar(), AppSidebarProps, SidebarGroupHeading(), SidebarNavItem, SidebarNavRow(), TooltipContent

### Community 33 - "formatIDDate"
Cohesion: 0.24
Nodes (10): handleSubmit(), formatTimestamp(), PortfolioDetailTable(), renderPrintRowCells(), PortfolioDetailTableProps, SortKey, handleSubmit(), PortfolioProjectRow (+2 more)

### Community 34 - "xlsx-writer.ts"
Cohesion: 0.27
Nodes (11): buildWorksheetXml(), buildXlsxBlob(), colIndexToLetter(), crc32(), CRC32_TABLE, createZipArchive(), escapeXml(), sanitizeSheetName() (+3 more)

### Community 35 - "report-export-utils.ts"
Cohesion: 0.33
Nodes (10): handleExportCsv(), handleExportExcel(), escapeCsvCell(), exportPortfolioToCsv(), exportPortfolioToExcel(), formatDateStamp(), ReportExportMeta, formatWibTime() (+2 more)

### Community 36 - "afce-stepper.tsx"
Cohesion: 0.53
Nodes (5): AFCEActionDialogProps, AFCEEditDialogProps, AFCEStepperProps, AFCEApprovalLevelItem, AFCEDocument

### Community 37 - "portfolio-charts.tsx"
Cohesion: 0.53
Nodes (4): PortfolioChartsProps, PortfolioExecutiveSummaryProps, LocationBreakdownRow, PortfolioSummary

### Community 38 - "ScheduleGanttMatrix"
Cohesion: 0.47
Nodes (4): ScheduleGanttMatrix(), handleResetCellToAuto(), handleSaveCell(), persistGroups()

### Community 39 - "clsx"
Cohesion: 0.33
Nodes (4): clsx@^2.1.1, @radix-ui/react-slot@^1.5.0, clsx, @radix-ui/react-slot

### Community 42 - "app-layout-shell.tsx"
Cohesion: 0.19
Nodes (14): class-variance-authority@^0.7.1, class-variance-authority, AppLayoutShell(), handleToggleDesktopSidebar(), handleToggleMobileMenu(), handleToggleSidebar(), SheetContent, SheetContentProps (+6 more)

### Community 44 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 48 - "Laporan Audit Kode & Arsitektur WM-Toolkit"
Cohesion: 0.11
Nodes (17): 1. Pemetaan 33 Rute App Router, 2. Struktur Komponen Repositori, 3. Mock Data & State Management Terkini, 4. Alur Navigasi Antar Halaman, 5. Matriks Kesiapan Fitur Terhadap Cakupan MVP (PRD & MVP-SCOPE), 6. Status Penyelesaian Kesenjangan Teknis (Resolution Log), 7. Analisis Risiko Operasional, 8. Arsitektur Produksi Saat Ini (+9 more)

### Community 56 - "components.json"
Cohesion: 0.12
Nodes (16): aliases, components, hooks, lib, ui, utils, rsc, $schema (+8 more)

### Community 57 - "3. Fitur MVP (semua wajib rilis pertama)"
Cohesion: 0.12
Nodes (16): 1. Tujuan, 2. Target Pengguna, 3. Fitur MVP (semua wajib rilis pertama), 4. Non-Functional & Standar UI/UX, 5. Out of Scope, F10. Audit Log, F1. CRUD Proyek + Progress, F2. Pencatatan Approval AFCE (Manual Berbasis SAP) (+8 more)

### Community 58 - "projects.ts"
Cohesion: 0.17
Nodes (14): handleOpenDriveFolder(), cascadeDeleteSingleProject(), createProjectAction(), emptyRecycleBinAction(), getProjectDriveFolderAction(), hardDeleteProjectAction(), toAfceStatusEnum(), toProjectStatusEnum() (+6 more)

### Community 61 - "AddProjectWizard"
Cohesion: 0.21
Nodes (7): AddProjectWizard(), handleNext(), handleSaveProject(), validateStep1(), validateStep2(), validateStep3(), CircularProgressRing()

### Community 62 - "AFCEDocument"
Cohesion: 0.26
Nodes (11): AFCEApprovalTab(), findMatchingApprovalTier(), formatApprovalChainSummary(), generateMatrixLevelsFromTier(), getActiveLevelsFromTier(), getInitialApprovalStatus(), isAfceLevelsOutOfSync(), APPROVAL_LEVEL_LABELS (+3 more)

### Community 66 - "app/layout.tsx"
Cohesion: 0.09
Nodes (22): next-auth@5.0.0-beta.32, next-auth, dynamic, ibmPlexMono, metadata, plusJakartaSans, RootLayout(), auth (+14 more)

### Community 71 - "2. Langkah-demi-Langkah Pengaturan di Google Cloud Console"
Cohesion: 0.14
Nodes (13): 1. Mengapa Menggunakan Google Service Account? (Rekomendasi Utama), 2. Langkah-demi-Langkah Pengaturan di Google Cloud Console, 3. Skrip Pengujian Koneksi Google Drive, 4. Alternatif Akun Pribadi (@gmail.com): OAuth 2.0 Refresh Token, A. Pada file `.env` lokal:, B. Pada Dashboard Vercel (Produksi):, Cara A: Untuk Google Workspace (Shared Drive / Drive Bersama), Langkah 1: Buat Project di Google Cloud Console (+5 more)

### Community 78 - "master-data/page.tsx"
Cohesion: 0.21
Nodes (12): DOMAIN_DESCRIPTIONS, DOMAIN_LABELS, DOMAIN_ORDER, DomainFilter, DomainKey, formatAuditAction(), MasterDataHubPage(), MasterModuleItem (+4 more)

### Community 85 - "WM-Toolkit - Aplikasi Pencatatan & Monitoring Proyek Teknis Perkebunan"
Cohesion: 0.18
Nodes (10): Fitur Utama, Instalasi & Pengembangan, Konsep Kunci Operasional, Menjalankan Build Produksi Lokal, Pengujian, Lint, & Build Produksi, Prasyarat, Prasyarat & Menjalankan Secara Lokal, Ringkasan Alur Uji Operasional End-to-End (+2 more)

### Community 86 - "date-picker-input.tsx"
Cohesion: 0.31
Nodes (8): DatePickerInput, DatePickerInputProps, formatYmd(), getTodayLocal(), ID_MONTHS_FULL, ID_WEEKDAYS_SHORT, parseYmd(), SIZE_CLASSES

### Community 97 - "scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:push, db:seed, dev, lint, postinstall, prisma:generate (+2 more)

### Community 105 - "Architecture - Arsitektur WM-Toolkit"
Cohesion: 0.25
Nodes (7): Alur Data Utama (Dua Cabang setelah AFCE), Architecture - Arsitektur WM-Toolkit, Arsitektur Frontend & Design System, High-Level, Notifikasi, Pola, Stack

### Community 106 - "2. Arsitektur Terpadu Workspace Proyek"
Cohesion: 0.25
Nodes (7): 1. Diagram Alur Kerja End-to-End & Status Halaman, 2. Arsitektur Terpadu Workspace Proyek, 3. Matriks Pemetaan Lengkap Alur Kerja, A. 4 Primary Integrated Tabs, B. Universal Collaboration Drawer (`Sheet`), C. Kompatibilitas Sub-Rute Lama (Redirect Kanonik), Pemetaan Alur Kerja WM-Toolkit (FLOW-MAPPING)

### Community 110 - "Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)"
Cohesion: 0.29
Nodes (6): Alur Utama, Konsep, Matriks Approval, Notifikasi, Soft Delete, Workflow - Alur Proses WM-Toolkit (Pencatatan Manual Berbasis SAP)

### Community 111 - "CONTEXT.md - Konteks Proyek WM-Toolkit"
Cohesion: 0.33
Nodes (5): CONTEXT.md - Konteks Proyek WM-Toolkit, Deskripsi, Keputusan Penting, Pengguna & Role, Skala

### Community 112 - ".eslintrc.json"
Cohesion: 0.33
Nodes (5): extends, rules, react/no-unescaped-entities, @typescript-eslint/no-explicit-any, next/core-web-vitals

### Community 113 - "allowBuilds"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, prisma, @prisma/engines

### Community 116 - "MVP Scope - WM-Toolkit"
Cohesion: 0.50
Nodes (3): Kriteria Selesai, MVP Scope - WM-Toolkit, Semua fitur MASUK rilis pertama:

### Community 117 - "tailwindcss"
Cohesion: 0.50
Nodes (3): tailwindcss@^3.4.17, tailwindcss, config

### Community 124 - "next"
Cohesion: 0.07
Nodes (3): nextConfig, next, dynamic

## Knowledge Gaps
- **2 isolated node(s):** `next/core-web-vitals`, `{ GET, POST }`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 562 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `DialogContent`, `useAppState`, `SelectContent`, `dashboard-widgets.tsx`, `reports/page.tsx`, `google-drive.ts`, `db.ts`, `react`, `react`, `package.json`, `dependencies`, `shared/index.ts`, `Project`, `unified-gantt.tsx`, `Button`, `onboarding-guide.ts`, `searchable-select.tsx`, `dashboard/page.tsx`, `new/page.tsx`, `app-topbar.tsx`, `app-sidebar.tsx`, `formatIDDate`, `app-layout-shell.tsx`, `AFCEDocument`, `app/layout.tsx`, `master-data/page.tsx`, `master-data/layout.tsx`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **What connects `next/core-web-vitals`, `{ GET, POST }` to the rest of the system?**
  _2 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DialogContent` be split into smaller, more focused modules?**
  _Cohesion score 0.10382293762575452 - nodes in this community are weakly interconnected._
- **Why does `AppStateProvider()` connect `AppStateProvider` to `Laporan Audit Kode & Arsitektur WM-Toolkit`, `db.ts`, `app/layout.tsx`, `app-state-context.tsx`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `AppStateProvider` be split into smaller, more focused modules?**
  _Cohesion score 0.0451505016722408 - nodes in this community are weakly interconnected._
- **Why does `cn()` connect `cn` to `DialogContent`, `useAppState`, `SelectContent`, `dashboard-widgets.tsx`, `reports/page.tsx`, `react`, `gantt-matrix-utils.ts`, `react`, `shared/index.ts`, `Project`, `unified-gantt.tsx`, `Button`, `onboarding-guide.ts`, `UnifiedExecutionHubContent`, `searchable-select.tsx`, `dashboard/page.tsx`, `new/page.tsx`, `app-topbar.tsx`, `utils.ts`, `app-sidebar.tsx`, `formatIDDate`, `portfolio-charts.tsx`, `ScheduleGanttMatrix`, `app-layout-shell.tsx`, `AddProjectWizard`, `master-data/page.tsx`, `date-picker-input.tsx`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `app-state-context.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.13370555392300912 - nodes in this community are weakly interconnected._