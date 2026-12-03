import { createFileRoute } from "@tanstack/react-router";
import { PaymentLedgerCards } from "@/production/features/payment-ledger/payment-ledger-cards";

export const Route = createFileRoute("/payment-ledger/cards")({
  component: PaymentLedgerCards,
});
