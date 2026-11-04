-- Facturas a nombre de un cliente escrito a mano (sin registrar) y copia historica del nombre.
ALTER TABLE "Invoice" ADD COLUMN "customerName" VARCHAR(150);
UPDATE "Invoice" i SET "customerName" = c."name" FROM "Customer" c WHERE c."id" = i."customerId";
UPDATE "Invoice" SET "customerName" = 'Cliente' WHERE "customerName" IS NULL;
ALTER TABLE "Invoice" ALTER COLUMN "customerName" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "customerId" DROP NOT NULL;

-- Credito Fiscal y vehiculo requieren un cliente registrado.
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_registered_customer_check"
  CHECK ("customerId" IS NOT NULL OR ("type" = 'CONSUMIDOR_FINAL' AND "vehicleId" IS NULL));
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_customerName_check" CHECK (length(btrim("customerName")) >= 2);

-- Un DUI no puede repetirse entre clientes activos. Si ya existen duplicados (datos anteriores a esta regla),
-- no se crea el indice para no impedir el arranque; el servidor igual rechaza nuevos duplicados.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "Customer" WHERE "active" AND "dui" IS NOT NULL GROUP BY "dui" HAVING count(*) > 1) THEN
    CREATE UNIQUE INDEX "Customer_active_dui_key" ON "Customer"("dui") WHERE "active" AND "dui" IS NOT NULL;
  ELSE
    RAISE NOTICE 'Hay clientes activos con DUI repetido; indice unico Customer_active_dui_key no creado.';
  END IF;
END $$;
