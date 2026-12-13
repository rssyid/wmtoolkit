# Data Model - Skema Database WM-Toolkit

Skema basis data dikelola menggunakan **Prisma 7** (`prisma/schema.prisma`) pada PostgreSQL (Neon) melalui `@prisma/adapter-pg`, terdiri atas **39 model** (`27` model transaksional/sistem dan `12` model Master Data dan Kalender Pelaporan) serta **11 enum**.

---

## Konsep Utama
- Approval AFCE dicatat manual berdasarkan dokumen SAP (`DRAFT -> PENDING_APPROVAL -> APPROVED / NEED_REVISION / REJECTED`).
- Setelah AFCE `APPROVED`, dua cabang berjalan paralel dan dapat aktif bersamaan pada satu proyek:
  - **Jalur Barang:** `purchase_requisitions` -> `vendor_evaluations` -> `purchase_orders` (`po_items`) -> `goods_receipts` -> `goods_handovers`
  - **Jalur Jasa:** `uspk` -> `technical_evaluations` -> `spk` -> `progress_logs` -> `service_handovers` (`PHO` / `FHO`)

---

## 1. Daftar Enum (`11 Enum`)
1. `Role`: `ADMIN`, `PIC`, `APPROVER`, `VIEWER`
2. `ProjectStatus`: `PLANNED`, `IN_PROGRESS`, `ON_HOLD`, `COMPLETED`, `CANCELLED`
3. `AfceStatus`: `DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`, `NEED_REVISION`
4. `PrStatus`: `DRAFT`, `RELEASED`, `CLOSED`, `CANCELLED`
5. `PoStatus`: `DRAFT`, `RELEASED`, `CLOSED`, `CANCELLED`
6. `UspkStatus`: `DRAFT`, `SUBMITTED`, `APPROVED`, `REJECTED`
7. `SpkStatus`: `DRAFT`, `ACTIVE`, `CLOSED`
8. `GoodsHandoverStatus`: `PENDING`, `COMPLETED`
9. `ServiceHandoverType`: `PHO`, `FHO`
10. `AuditLogAction`: `CREATE`, `UPDATE`, `DELETE`, `APPROVE`, `REJECT`, `RELEASE`, `SUBMIT`, `CLOSE`
11. `AuditEntityType`: `PROJECT`, `AFCE`, `PR`, `PO`, `GR`, `GOODS_HANDOVER`, `VENDOR_EVALUATION`, `USPK`, `TECHNICAL_EVALUATION`, `SPK`, `SERVICE_HANDOVER`, `PROGRESS_LOG`, `SCHEDULE_REVISION`, `WORK_ITEM`, `BOQ_ITEM`, `COMMENT`, `ATTACHMENT`, `USER`, `MASTER_DATA`, `SYSTEM`

---

## 2. Entity Relationship
```
users 1---N projects (picId / createdById)
projects 1---N work_items
locations 1---N work_items
work_items 1---N work_item_weekly_entries
projects 1---N work_item_weekly_entries
projects 1---N boq_items
projects 1---N schedule_revisions
projects 1---N afce
afce 1---N afce_approval_levels
afce 1---N afce_approval_records
afce 1---N purchase_requisitions (PR)           [Jalur Barang]
purchase_requisitions 1---N vendor_evaluations
purchase_requisitions 1---N purchase_orders (PO)
purchase_orders 1---N po_items
purchase_orders 1---N goods_receipts (GR)
po_items 1---N goods_receipts
purchase_orders 1---N goods_handovers (BAST Barang)
afce 1---N uspk                                  [Jalur Jasa]
uspk 1---N technical_evaluations
uspk 1---N spk (invarian aplikasi: 1 USPK : 1 SPK aktif)
spk 1---N service_handovers (PHO / FHO)
spk 1---N progress_logs
work_items 1---N progress_logs
projects 1---N progress_logs
projects 1---N comments
comments 1---N attachments
projects 1---N attachments
projects 1---N storage_objects
users 1---N storage_objects
users 1---N notifications
users 1---N notification_settings
users 1---N audit_logs
suppliers 1---N purchase_orders / vendor_evaluations
```

---

## 3. Model Transaksional & Sistem (`27 Model`)

- **`users` (`User`):** `id`, `name`, `email` (unique), `passwordHash`, `role` (`Role`, default `PIC`), `jabatan`, `estateName`, `assignedCompanyIds` (`Json`, daftar ID PT untuk isolasi akses fail-closed), `bio`, `timeZone` (default `"WIB"`), `avatarUrl`, `isActive`, `sessionVersion` (default `1`, untuk pencabutan sesi JWT), `onboardingState` (`Json`), `createdAt`, `updatedAt`.
- **`projects` (`Project`):** `id`, `projectCode` (unique), `name`, `description`, `picId` (FK `users`), `status` (`ProjectStatus`), `projectType`, `procurementType`, multi-lokasi (`locationId`, `locationName`, `locationIds`, `locationNames`, `regionId`, `regionName`, `companyId`, `companyName`, `blockId`, `blockCode`, `blockIds`, `blockCodes`), `projectCategoryId`, `projectCategoryName`, jadwal (`baselineStartDate`, `baselineEndDate`, `targetEndDate`, `actualStartDate`, `actualEndDate`, `durationDays`, `scheduleVarianceDays`), `progressPercent`, `ewsStatus`, `scheduleMatrix` (`Json`), field laporan Ringkasan proyek WM & Laporan mingguan (`unitCount`, `poDeadlineDate`, `materialDeadlineDate`, `monthlyRiskStatus`, `reportNotes`, `weeklyOutlook`, `reportUom`, `reportVolume`, `needsAttention`, `weeklyIssue`, `correctiveAction`), `createdById`, `createdAt`, `updatedAt`, `deletedAt`.
- **`work_items` (`WorkItem`):** `id`, `projectId` (FK), `name`, `type` (`Physical` / `Material`), `weight`, `startDate`, `endDate`, `procurementType`, `progressMode`, `progress`, `status` (`ProjectStatus`), `phase` (`Physical Execution` / `Supporting Materials`), `notes`, metadata laporan WM dan matriks mingguan (`unitCount`, `unitLabel`, `poDeadlineDate`, `materialDeadlineDate`, `monthlyRiskStatus`, `reportNotes`, `locationId` FK nullable `locations`, `plannedVolume`, `unit`).
- **`work_item_weekly_entries` (`WorkItemWeeklyEntry`):** `id`, `projectId` (FK), `workItemId` (FK), `year`, `month`, `weekOrder`, `plannedVolume` (default `0`), `manualActualVolume`, `notes`, `updatedById`, `createdAt`, `updatedAt` (unique `[workItemId, year, month, weekOrder]`).
- **`boq_items` (`BoqItem`):** `id`, `projectId` (FK), `itemCode`, `name`, `volume`, `unit`, `unitPrice` (`Decimal(15,2)`), `totalPrice` (`Decimal(15,2)`), `weight`, `status`.
- **`schedule_revisions` (`ScheduleRevision`):** `id`, `projectId` (FK), `revisionNumber`, `previousEndDate`, `newEndDate`, `extendedWeeks`, `reason`, `revisedAt`, `approvalDate`, `approvedBy`, `revisedBy`, `approvalStatus`, `attachmentName`.
- **`afce` (`Afce`):** `id`, `projectId` (FK), `afceNumber` (unique), `amount` (`Decimal(15,2)`), `status` (`AfceStatus`), `sapDocNumber`, `sapReference`, `sapScreenshotUrl`, `currentLevel`, `requiredLevels`, `currentApproverRole`, `submittedAt`, `approvedAt`, `createdById`, `deletedAt`.
- **`afce_approval_levels` (`AfceApprovalLevel`):** `id`, `afceId` (FK), `level`, `code`, `label`, `isRequired`, `status`, `approverName`, `approverJabatan`, `decidedAt`, `note`, `sapEvidenceUrl`, `sapDocNumber`.
- **`afce_approval_records` (`AfceApprovalRecord`):** `id`, `afceId` (FK), `matrixLevelId`, `approverName`, `approverRole`, `approverJabatan`, `action`, `timestamp`, `approvalDate`, `note`, `previousStatus`, `newStatus`, `sapEvidenceUrl`, `sapDocNumber`, `recordedById`.
- **`purchase_requisitions` (`PurchaseRequisition`):** `id`, `afceId`, `projectId`, `workItemId`, `prNumber` (unique), `sapPrNumber`, `prType`, `description`, `status` (`PrStatus`), `releaseDate`, `poDeadlineDate`, `attachmentName`, `createdById`, `deletedAt`.
- **`vendor_evaluations` (`VendorEvaluation`):** `id`, `prId` (FK), `projectId`, `supplierId`, `supplierName`, `evaluatorId`, `evaluatorName`, `evaluatorJabatan`, `evaluationDate`, `result`, `score`, `notes`, `attachmentName`.
- **`purchase_orders` (`PurchaseOrder`):** `id`, `prId`, `projectId`, `workItemId`, `poNumber` (unique), `supplierId`, `supplierName`, `poDate`, `releaseDate`, `materialDeadlineDate`, `poValue` (`Decimal(15,2)`), `status` (`PoStatus`), `receiptProgressPercent`, `attachmentName`, `createdById`, `deletedAt`.
- **`po_items` (`PoItem`):** `id`, `poId` (FK), `materialName`, `sapMaterialCode`, `volume`, `unit`, `unitPrice` (`Decimal(15,2)`), `totalPrice` (`Decimal(15,2)`), `receivedVolume`, `remainingVolume`, `status`.
- **`goods_receipts` (`GoodsReceipt`):** `id`, `grNumber` (unique), `poId` (FK), `itemId` (FK `po_items`), `materialName`, `receiptDate`, `receivedVolume`, `unit`, `notes`, `attachmentName`, `recordedById`, `recordedByName`.
- **`goods_handovers` (`GoodsHandover`):** `id`, `handoverNumber` (unique), `poId` (FK), `projectId`, `supplierId`, `supplierName`, `handoverDate`, `receiverName`, `receiverJabatan`, `giverName`, `giverCompany`, `notes`, `beritaAcaraUrl`, `status` (`GoodsHandoverStatus`), `attachmentName`, `createdById`.
- **`uspk` (`Uspk`):** `id`, `afceId`, `projectId`, `workItemId`, `uspkNumber` (unique), `vendorName`, `vendorId`, `scope`, `targetVolume`, `unit`, `value` (`Decimal(15,2)`), `startDate`, `endDate`, `status` (`UspkStatus`), `submittedAt`, `decidedAt`, `attachmentName`, `createdById`, `createdBy`, `deletedAt`.
- **`technical_evaluations` (`TechnicalEvaluation`):** `id`, `uspkId` (FK), `projectId`, `evaluatorId`, `evaluatorName`, `evaluatorJabatan`, `evaluationDate`, `result`, `score`, `rekomendasi`, `notes`, `attachmentName`.
- **`spk` (`Spk`):** `id`, `uspkId` (FK), `projectId`, `workItemId`, `spkNumber` (unique), `vendorName`, `vendorId`, `targetVolume`, `unit`, `value` (`Decimal(15,2)`), `startDate`, `endDate`, `status` (`SpkStatus`), `releasedAt`, `attachmentName`, `notes`, `createdById`, `createdBy`, `deletedAt`.
- **`service_handovers` (`ServiceHandover`):** `id`, `handoverNumber` (unique), `spkId` (FK), `projectId` (FK), `handoverType` (`ServiceHandoverType`: `PHO` / `FHO`), `handoverDate`, `retentionEndDate`, `receiverName`, `receiverJabatan`, `giverName`, `giverCompany`, `status` (`GoodsHandoverStatus`), `notes`, `attachmentName`, `createdById`.
- **`progress_logs` (`ProgressLog`):** `id`, `projectId` (FK), `workItemId` (FK), `spkId`, `periodType` (`DAILY` / `WEEKLY`), `logDate`, `activity`, `period`, `startDate`, `endDate`, `plannedVolume`, `actualVolume`, `targetVolume`, `remainingVolume`, `cumulativeVolume`, `unit`, `progressPercent`, `plannedProgress`, `actualProgress`, `variance`, `achievement`, `manpower`, `weather`, `notes`, `photoName`, `photoUrl`, `reportName`, `createdById`, `recordedAt`.
- **`comments` (`ProjectComment`):** `id`, `projectId` (FK), `userId` (FK), `userName`, `userRole`, `userAvatar`, `content`, `mentionedUserIds` (`Json`), `createdAt`.
- **`attachments` (`ProjectAttachment`):** `id`, `projectId` (FK), `commentId` (FK nullable), `source` (`UPLOAD` / `GOOGLE_DRIVE_LINK`), `fileName`, `fileUrl`, `fileSize`, `mimeType`, `category`, `docNumber`, `googleDriveFileId` (menyimpan ID Google Drive atau kunci objek Cloudflare R2 berawalan `r2:`), `uploadedById`, `uploadedBy`, `uploadedAt`.
- **`notifications` (`Notification`):** `id`, `userId` (FK), `type`, `title`, `message`, `isRead`, `linkUrl`, `projectId`, `projectCode`, `projectName`, `priority`, `createdAt`.
- **`notification_settings` (`NotificationSetting`):** `id`, `userId` (FK), `notificationType`, `isEnabled` (unique `[userId, notificationType]`).
- **`audit_logs` (`AuditLog`):** `id`, `userId` (FK nullable), `userName`, `userRole`, `userJabatan`, `action` (`AuditLogAction`), `entityType` (`AuditEntityType`), `entityId`, `entityTitle`, `projectId`, `projectName`, `beforeData` (`Json`), `afterData` (`Json`), `ipAddress`, `userAgent`, `notes`, `createdAt`.
- **`storage_objects` (`StorageObject`):** `id`, `fileId` (unique), `provider` (`"r2"` / `"google_drive"`), `objectKey`, `projectId` (FK nullable `projects`), `uploadedById` (FK nullable `users`), `fileName`, `mimeType`, `sizeBytes`, `status` (`"PENDING"` / `"VERIFIED"`), `verifiedAt`, `createdAt`.
- **`rate_limit_buckets` (`RateLimitBucket`):** `key` (PK), `count` (default `0`), `resetAt`, `updatedAt`.

---

## 4. Model Master Data & Kalender Pelaporan (`12 Model`)
1. **`regions` (`Region`):** `id`, `code` (unique), `name`, `description`, `status`.
2. **`companies` (`Company`):** `id`, `code` (unique), `name`, `npwp`, `status`.
3. **`locations` (`EstateLocation`):** `id`, `code` (unique), `name`, `regionId`, `companyId`, `district`, `hectares`, `status`.
4. **`blocks` (`EstateBlock`):** `id`, `estateId`, `code`, `name`, `afdeling`, `cropType`, `plantingYear`, `hectares`, `status`.
5. **`materials` (`MaterialCatalogItem`):** `id`, `sapCode` (unique), `name`, `category`, `unit`, `standardPrice` (`Decimal(15,2)`), `status`.
6. **`suppliers` (`Supplier`):** `id`, `code` (unique), `name`, `category`, `contactPerson`, `phone`, `npwp`, `rating`, `status`.
7. **`approval_matrix_rules` (`ApprovalMatrixRule`):** `id`, `tierName`, `minValue` (`Decimal(15,2)`), `maxValue` (`Decimal(15,2)`), `levels` (`Json`), `active`.
8. **`project_categories` (`ProjectCategoryItem`):** `id`, `code` (unique), `name`, `description`, `status`.
9. **`project_types` (`ProjectTypeItem`):** `id`, `code` (unique), `name`, `description`, `status`.
10. **`procurement_types` (`ProcurementTypeItem`):** `id`, `code` (unique), `name`, `description`, `status`.
11. **`reporting_calendar_settings` (`ReportingCalendarSetting`):** `id` (default `"default"`), `weekStartDay` (default `1` / Senin), `defaultWeekPrefix` (default `"W"`), `updatedById`, `updatedAt`.
12. **`reporting_week_definitions` (`ReportingWeekDefinition`):** `id`, `year`, `month`, `weekOrder`, `weekName`, `startDate`, `endDate`, `updatedById`, `createdAt`, `updatedAt` (unique `[year, month, weekOrder]`).

---

## 5. Indeks Performa & Soft Delete
- **Soft Delete:** Tabel `projects`, `afce`, `purchase_requisitions`, `purchase_orders`, `uspk`, dan `spk` menggunakan kolom `deletedAt` untuk Recycle Bin dan pemulihan aman.
- **Indeks Non-Destruktif:** Tersedia indeks komposit dan FK untuk query berkinerja tinggi, meliputi `[deletedAt, projectCode]` dan `[companyId, deletedAt]` pada `projects`; `[projectId, deletedAt]` pada dokumen pengadaan; `[googleDriveFileId]` pada `attachments`; `[projectId]` dan `[locationId]` pada `work_items`; `[projectId, year, month]` pada `work_item_weekly_entries`; `[projectId]` pada `boq_items` dan `progress_logs`; `[periodType, logDate(sort: Desc)]` serta `[projectId, workItemId, periodType, logDate]` pada `progress_logs`; `[userId, isRead]` dan `[userId, createdAt(sort: Desc)]` pada `notifications`; `[createdAt(sort: Desc)]` pada `audit_logs`; `[status, createdAt]` pada `storage_objects`; `[resetAt]` pada `rate_limit_buckets`; serta `[year, month]` pada `reporting_week_definitions`.
