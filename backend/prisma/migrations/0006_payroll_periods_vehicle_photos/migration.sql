-- Frecuencia de pago del empleado (MENSUAL o QUINCENAL).
ALTER TABLE "User" ADD COLUMN "payFrequency" VARCHAR(10) NOT NULL DEFAULT 'MENSUAL';
ALTER TABLE "User" ADD CONSTRAINT "User_payFrequency_check" CHECK ("payFrequency" IN ('MENSUAL', 'QUINCENAL'));

-- Periodo estructurado del pago de sueldo. Los pagos anteriores quedan con periodMonth NULL (texto libre).
ALTER TABLE "SalaryPayment" ADD COLUMN "periodMonth" VARCHAR(7);
ALTER TABLE "SalaryPayment" ADD COLUMN "periodType" VARCHAR(12) NOT NULL DEFAULT 'MENSUAL';
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_periodType_check" CHECK ("periodType" IN ('MENSUAL', 'QUINCENA_1', 'QUINCENA_2'));
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_periodMonth_check" CHECK ("periodMonth" IS NULL OR "periodMonth" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
-- Respaldo en BD: un mismo periodo no puede pagarse dos veces (los pagos anulados no cuentan).
CREATE UNIQUE INDEX "SalaryPayment_employee_period_key" ON "SalaryPayment"("employeeId", "periodMonth", "periodType") WHERE "annulledAt" IS NULL AND "periodMonth" IS NOT NULL;

-- Fotos del estado del vehiculo.
CREATE TABLE "VehiclePhoto" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "mimeType" VARCHAR(30) NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "uploadedById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VehiclePhoto_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VehiclePhoto_vehicleId_createdAt_idx" ON "VehiclePhoto"("vehicleId", "createdAt");
ALTER TABLE "VehiclePhoto" ADD CONSTRAINT "VehiclePhoto_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VehiclePhoto" ADD CONSTRAINT "VehiclePhoto_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
