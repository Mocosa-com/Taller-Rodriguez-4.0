-- 0002_hardening: integridad, indices y soporte de los modulos restantes.

-- ===== Normalizacion de datos existentes (debe ir antes de las restricciones) =====
UPDATE "Vehicle" SET "plate" = NULL WHERE "plate" IS NOT NULL AND (btrim("plate") = '' OR upper(btrim("plate")) IN ('PENDIENTE', 'EN TRAMITE', 'EN TRÁMITE'));
UPDATE "Vehicle" SET "plate" = upper(btrim("plate")) WHERE "plate" IS NOT NULL;
UPDATE "User" SET "email" = lower(btrim("email")) WHERE "email" IS NOT NULL;
UPDATE "Product" SET "sku" = upper(btrim("sku"));
-- Solo puede quedar una caja abierta: se cierran las mas antiguas si hubiera varias.
UPDATE "CashShift" SET "status" = 'CERRADA', "closedAt" = CURRENT_TIMESTAMP, "notes" = btrim("notes" || ' [Cerrada automaticamente por migracion]')
WHERE "status" = 'ABIERTA' AND "id" <> (SELECT "id" FROM "CashShift" WHERE "status" = 'ABIERTA' ORDER BY "openedAt" DESC LIMIT 1);

-- AlterTable
ALTER TABLE "EmployeeReport" ADD COLUMN     "customerId" UUID;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "manualDiscountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Offer" ADD COLUMN     "archived" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Vacation" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "plate" DROP NOT NULL;

-- AlterTable
ALTER TABLE "WorkOrderTask" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "CashShift_openedAt_idx" ON "CashShift"("openedAt");

-- CreateIndex
CREATE INDEX "Customer_active_createdAt_idx" ON "Customer"("active", "createdAt");

-- CreateIndex
CREATE INDEX "EmployeeReport_createdAt_idx" ON "EmployeeReport"("createdAt");

-- CreateIndex
CREATE INDEX "EmployeeReport_employeeId_idx" ON "EmployeeReport"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeReport_customerId_idx" ON "EmployeeReport"("customerId");

-- CreateIndex
CREATE INDEX "InventoryMovement_productId_createdAt_idx" ON "InventoryMovement"("productId", "createdAt");

-- CreateIndex
CREATE INDEX "InventoryMovement_invoiceId_idx" ON "InventoryMovement"("invoiceId");

-- CreateIndex
CREATE INDEX "Invoice_issuedAt_idx" ON "Invoice"("issuedAt");

-- CreateIndex
CREATE INDEX "Invoice_customerId_idx" ON "Invoice"("customerId");

-- CreateIndex
CREATE INDEX "Invoice_vehicleId_idx" ON "Invoice"("vehicleId");

-- CreateIndex
CREATE INDEX "Invoice_shiftId_idx" ON "Invoice"("shiftId");

-- CreateIndex
CREATE INDEX "Invoice_status_issuedAt_idx" ON "Invoice"("status", "issuedAt");

-- CreateIndex
CREATE INDEX "InvoiceItem_invoiceId_idx" ON "InvoiceItem"("invoiceId");

-- CreateIndex
CREATE INDEX "InvoiceItem_productId_idx" ON "InvoiceItem"("productId");

-- CreateIndex
CREATE INDEX "Offer_productId_idx" ON "Offer"("productId");

-- CreateIndex
CREATE INDEX "Product_supplierId_idx" ON "Product"("supplierId");

-- CreateIndex
CREATE INDEX "Product_active_name_idx" ON "Product"("active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "RefreshToken_expiresAt_idx" ON "RefreshToken"("expiresAt");

-- CreateIndex
CREATE INDEX "SalaryPayment_employeeId_paidAt_idx" ON "SalaryPayment"("employeeId", "paidAt");

-- CreateIndex
CREATE INDEX "Vacation_employeeId_startsOn_idx" ON "Vacation"("employeeId", "startsOn");

-- CreateIndex
CREATE INDEX "Vehicle_customerId_idx" ON "Vehicle"("customerId");

-- CreateIndex
CREATE INDEX "Vehicle_assignedMechanicId_idx" ON "Vehicle"("assignedMechanicId");

-- CreateIndex
CREATE INDEX "Vehicle_status_intakeAt_idx" ON "Vehicle"("status", "intakeAt");

-- CreateIndex
CREATE INDEX "WorkOrder_vehicleId_status_idx" ON "WorkOrder"("vehicleId", "status");

-- CreateIndex
CREATE INDEX "WorkOrderTask_workOrderId_idx" ON "WorkOrderTask"("workOrderId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_annulledById_fkey" FOREIGN KEY ("annulledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeReport" ADD CONSTRAINT "EmployeeReport_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vacation" ADD CONSTRAINT "Vacation_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ===== Reglas de negocio que Prisma no modela =====
-- Solo una caja abierta a la vez (evita condiciones de carrera al abrir caja).
CREATE UNIQUE INDEX "CashShift_single_open_key" ON "CashShift"("status") WHERE "status" = 'ABIERTA';

-- Correlativo de facturas sin colisiones bajo concurrencia.
CREATE SEQUENCE IF NOT EXISTS "invoice_code_seq" START 1;

ALTER TABLE "User" ADD CONSTRAINT "User_baseSalary_check" CHECK ("baseSalary" >= 0);
ALTER TABLE "User" ADD CONSTRAINT "User_commissionPercent_check" CHECK ("commissionPercent" BETWEEN 0 AND 100);
ALTER TABLE "User" ADD CONSTRAINT "User_failedLoginAttempts_check" CHECK ("failedLoginAttempts" >= 0);

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_visitFrequency_check" CHECK ("visitFrequency" IN ('FRECUENTE', 'REGULAR', 'MUY_POCO'));

ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_modelYear_check" CHECK ("modelYear" BETWEEN 1900 AND 2200);
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_deliveredAt_check" CHECK ("deliveredAt" IS NULL OR "deliveredAt" >= "intakeAt");

ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_status_check" CHECK ("status" IN ('ABIERTA', 'CERRADA'));

ALTER TABLE "Product" ADD CONSTRAINT "Product_stock_check" CHECK ("stock" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_purchasePrice_check" CHECK ("purchasePrice" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_salePrice_check" CHECK ("salePrice" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_minimumStock_check" CHECK ("minimumStock" >= 0);
ALTER TABLE "Product" ADD CONSTRAINT "Product_maximumStock_check" CHECK ("maximumStock" >= 0);

ALTER TABLE "Offer" ADD CONSTRAINT "Offer_discountPercent_check" CHECK ("discountPercent" > 0 AND "discountPercent" <= 100);
ALTER TABLE "Offer" ADD CONSTRAINT "Offer_dates_check" CHECK ("endsAt" >= "startsAt");

ALTER TABLE "CashShift" ADD CONSTRAINT "CashShift_openingAmount_check" CHECK ("openingAmount" >= 0);
ALTER TABLE "CashShift" ADD CONSTRAINT "CashShift_countedAmount_check" CHECK ("countedAmount" IS NULL OR "countedAmount" >= 0);

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_amounts_check" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "taxableBase" >= 0 AND "tax" >= 0 AND "total" >= 0 AND "discount" <= "subtotal");
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_manualDiscountPercent_check" CHECK ("manualDiscountPercent" BETWEEN 0 AND 100);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_annulment_check" CHECK ("status" = 'ACTIVA' OR "annulledAt" IS NOT NULL);

ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_amounts_check" CHECK ("unitPrice" >= 0 AND "lineTotal" >= 0);

ALTER TABLE "InventoryMovement" ADD CONSTRAINT "InventoryMovement_quantity_check" CHECK ("quantity" <> 0);

ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_commissionPercent_check" CHECK ("commissionPercent" BETWEEN 0 AND 100);

ALTER TABLE "Vacation" ADD CONSTRAINT "Vacation_dates_check" CHECK ("endsOn" >= "startsOn");
ALTER TABLE "Vacation" ADD CONSTRAINT "Vacation_totalDays_check" CHECK ("totalDays" > 0);
ALTER TABLE "Vacation" ADD CONSTRAINT "Vacation_status_check" CHECK ("status" IN ('PENDIENTE', 'APROBADO', 'GOZADO', 'RECHAZADO'));
