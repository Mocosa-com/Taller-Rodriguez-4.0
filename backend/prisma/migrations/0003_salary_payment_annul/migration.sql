-- AlterTable
ALTER TABLE "SalaryPayment" ADD COLUMN     "annulReason" VARCHAR(255),
ADD COLUMN     "annulledAt" TIMESTAMP(3),
ADD COLUMN     "annulledById" UUID,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AddForeignKey
ALTER TABLE "SalaryPayment" ADD CONSTRAINT "SalaryPayment_annulledById_fkey" FOREIGN KEY ("annulledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
