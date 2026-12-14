-- CreateEnum
CREATE TYPE "TransitType" AS ENUM ('CITY', 'INDUSTRIAL');

-- CreateEnum
CREATE TYPE "Zone" AS ENUM ('ORIENTE', 'OCCIDENTE');

-- CreateEnum
CREATE TYPE "DailyStatus" AS ENUM ('PENDING', 'AUTO_FILLED', 'REVIEWED', 'LOCKED');

-- CreateEnum
CREATE TYPE "ManualKpi" AS ENUM ('TRUCK_CARE', 'APPS', 'GOODS_INCIDENTS', 'CUSTOMER_INCIDENTS', 'MATERIAL_CARE', 'PERSONAL_APPEARANCE');

-- CreateEnum
CREATE TYPE "ManualStatus" AS ENUM ('OK', 'INCIDENT');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('GOLPE', 'ROTURA', 'REITERACION', 'INFRACCION_LEVE', 'INFRACCION_GRAVE', 'SUSPENSION', 'REGISTRO_ERRONEO', 'MATERIAL_PENDIENTE');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "SyncSource" AS ENUM ('OPTIMOROUTE', 'SESAME');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('RUNNING', 'SUCCESS', 'PARTIAL', 'ERROR', 'SKIPPED');

-- CreateEnum
CREATE TYPE "SyncTrigger" AS ENUM ('CRON', 'MANUAL');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "driverId" TEXT;

-- CreateTable
CREATE TABLE "Driver" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dni" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "optimorouteDriverId" TEXT,
    "sesameEmployeeId" TEXT,
    "defaultZone" "Zone",
    "defaultTransit" "TransitType",
    "defaultTruckId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Truck" (
    "id" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "pallets" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "optimorouteVehicleId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Truck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KpiConfig" (
    "id" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "values" JSONB NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KpiConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyRecord" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "worked" BOOLEAN NOT NULL DEFAULT true,
    "truckId" TEXT,
    "deliveries" INTEGER,
    "pendingDeliveries" INTEGER,
    "justifiedPendingDeliveries" INTEGER,
    "pendingReasons" TEXT,
    "transitType" "TransitType",
    "zone" "Zone",
    "loadingMinutes" INTEGER,
    "platformExcessMinutes" INTEGER,
    "unloadingMinutes" INTEGER,
    "plannedEndMinutes" INTEGER,
    "actualEndMinutes" INTEGER,
    "overtimeMinutes" INTEGER,
    "status" "DailyStatus" NOT NULL DEFAULT 'PENDING',
    "manuallyOverridden" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "syncedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualKpiEntry" (
    "id" TEXT NOT NULL,
    "dailyRecordId" TEXT NOT NULL,
    "kpi" "ManualKpi" NOT NULL,
    "status" "ManualStatus" NOT NULL,
    "incidents" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "photoKey" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManualKpiEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyAdjustment" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "percent" INTEGER,
    "date" DATE NOT NULL,
    "note" TEXT,
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "sourceId" TEXT,
    "settledAt" DATE,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MonthlyPeriod" (
    "month" TEXT NOT NULL,
    "status" "PeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "reopenedAt" TIMESTAMP(3),
    "reopenedById" TEXT,
    "reopenReason" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MonthlyPeriod_pkey" PRIMARY KEY ("month")
);

-- CreateTable
CREATE TABLE "MonthlySettlement" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "configId" TEXT,
    "closedById" TEXT,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MonthlySettlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncRun" (
    "id" TEXT NOT NULL,
    "source" "SyncSource" NOT NULL,
    "date" DATE NOT NULL,
    "status" "SyncStatus" NOT NULL,
    "trigger" "SyncTrigger" NOT NULL,
    "recordsAffected" INTEGER NOT NULL DEFAULT 0,
    "warnings" JSONB,
    "error" TEXT,
    "triggeredById" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "SyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "userEmail" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "field" TEXT,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "ip" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntegrationCredential" (
    "provider" "SyncSource" NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntegrationCredential_pkey" PRIMARY KEY ("provider")
);

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Driver_optimorouteDriverId_key" ON "Driver"("optimorouteDriverId");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_sesameEmployeeId_key" ON "Driver"("sesameEmployeeId");

-- CreateIndex
CREATE INDEX "Driver_active_idx" ON "Driver"("active");

-- CreateIndex
CREATE UNIQUE INDEX "Truck_plate_key" ON "Truck"("plate");

-- CreateIndex
CREATE UNIQUE INDEX "Truck_optimorouteVehicleId_key" ON "Truck"("optimorouteVehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "KpiConfig_effectiveFrom_key" ON "KpiConfig"("effectiveFrom");

-- CreateIndex
CREATE INDEX "DailyRecord_date_idx" ON "DailyRecord"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyRecord_driverId_date_key" ON "DailyRecord"("driverId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ManualKpiEntry_dailyRecordId_kpi_key" ON "ManualKpiEntry"("dailyRecordId", "kpi");

-- CreateIndex
CREATE INDEX "MonthlyAdjustment_driverId_month_idx" ON "MonthlyAdjustment"("driverId", "month");

-- CreateIndex
CREATE INDEX "MonthlyAdjustment_type_idx" ON "MonthlyAdjustment"("type");

-- CreateIndex
CREATE INDEX "MonthlySettlement_month_idx" ON "MonthlySettlement"("month");

-- CreateIndex
CREATE UNIQUE INDEX "MonthlySettlement_driverId_month_key" ON "MonthlySettlement"("driverId", "month");

-- CreateIndex
CREATE INDEX "SyncRun_date_idx" ON "SyncRun"("date");

-- CreateIndex
CREATE INDEX "SyncRun_startedAt_idx" ON "SyncRun"("startedAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "user_driverId_key" ON "user"("driverId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_defaultTruckId_fkey" FOREIGN KEY ("defaultTruckId") REFERENCES "Truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyRecord" ADD CONSTRAINT "DailyRecord_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyRecord" ADD CONSTRAINT "DailyRecord_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "Truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManualKpiEntry" ADD CONSTRAINT "ManualKpiEntry_dailyRecordId_fkey" FOREIGN KEY ("dailyRecordId") REFERENCES "DailyRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyAdjustment" ADD CONSTRAINT "MonthlyAdjustment_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlyAdjustment" ADD CONSTRAINT "MonthlyAdjustment_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "MonthlyAdjustment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MonthlySettlement" ADD CONSTRAINT "MonthlySettlement_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Seguridad Supabase: RLS sin políticas en todas las tablas nuevas (ver README).
ALTER TABLE "Driver" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Truck" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "KpiConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DailyRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ManualKpiEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MonthlyAdjustment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MonthlyPeriod" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MonthlySettlement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SyncRun" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IntegrationCredential" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AppSetting" ENABLE ROW LEVEL SECURITY;
