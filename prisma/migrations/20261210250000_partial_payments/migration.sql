ALTER TABLE "Invoice" ADD COLUMN "paidPart" DECIMAL(10,2) NOT NULL DEFAULT 0;
CREATE TABLE "InvoicePart" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InvoicePart_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InvoicePart_invoiceId_idx" ON "InvoicePart"("invoiceId");
CREATE INDEX "InvoicePart_paymentId_idx" ON "InvoicePart"("paymentId");
ALTER TABLE "InvoicePart" ADD CONSTRAINT "InvoicePart_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InvoicePart" ADD CONSTRAINT "InvoicePart_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
