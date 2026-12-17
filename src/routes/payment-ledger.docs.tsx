import { createFileRoute } from "@tanstack/react-router";
import { PaymentLedgerDocs } from "@/production/features/payment-ledger/payment-ledger-docs";

export const Route = createFileRoute("/payment-ledger/docs")({
  component: PaymentLedgerDocs,
});
