import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/production/components/app-shell";
import { LoadError } from "@/production/components/load-error";
import { Input } from "@/production/components/ui/input";
import { Button } from "@/production/components/ui/button";
import {
  ledgerDate,
  useLedgerAccess,
  useLedgerData,
  useLedgerMutation,
  type LedgerApplications,
} from "./use-payment-ledger";
type SavedCard = {
  id: string;
  system: string;
  customer_ref: string;
  email: string;
  brand: string;
  card_type: string;
  bank: string;
  last4: string;
  exp_month: string;
  exp_year: string;
  is_active: boolean;
  created_at: string;
  last_used_at: string | null;
};
function expiry(card: SavedCard) {
  if (!card.exp_month || !card.exp_year) return "Unknown";
  const expired =
    new Date(Number(card.exp_year), Number(card.exp_month), 1).getTime() <= Date.now();
  return `${card.exp_month.padStart(2, "0")}/${card.exp_year}${expired ? " (expired)" : ""}`;
}
export function PaymentLedgerCards() {
  const access = useLedgerAccess();
  const [search, setSearch] = useState("");
  const [application, setApplication] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const query = new URLSearchParams(
    Object.entries({ search: search.trim(), application }).filter(([, value]) => value),
  );
  const cards = useLedgerData<SavedCard[]>(`cards?${query}`, access.data?.write === true);
  const systems = useLedgerData<LedgerApplications>("applications", access.data?.write === true);
  const mutation = useLedgerMutation();
  if (access.data?.write !== true)
    return <p role="alert">Saved cards require Manage access to Amsol Pay.</p>;
  const cardSystems = systems.data?.data.filter((app) => app.source === "amsol-pay") ?? [];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Saved cards"
        description="Cards customers chose to keep for faster payment. Only the brand, last four digits and expiry are stored here; the card itself stays with Paystack."
      />
      <div className="grid max-w-3xl gap-3 rounded-lg border p-4 sm:grid-cols-3">
        <label className="grid gap-1 text-xs sm:col-span-2">
          Search
          <Input
            placeholder="Last four digits, email or customer reference"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs">
          System
          <select
            aria-label="System"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={application}
            onChange={(event) => setApplication(event.target.value)}
          >
            <option value="">All</option>
            {cardSystems.map((app) => (
              <option key={app.id} value={app.id}>
                {app.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {cards.isError ? (
        <LoadError what="saved cards" error={cards.error} onRetry={() => cards.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {["Card", "Customer", "System", "Expiry", "Saved", "Last used", "Status", ""].map(
                  (label, index) => (
                    <th key={index} className="p-3">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {cards.data?.map((card) => (
                <tr key={card.id} className="border-t align-top">
                  <td className="p-3">
                    <span className="capitalize">{card.brand || "Card"}</span> ending {card.last4}
                    <p className="text-xs text-muted-foreground">
                      {[card.bank, card.card_type].filter(Boolean).join(", ")}
                    </p>
                  </td>
                  <td className="p-3">
                    {card.customer_ref}
                    <p className="text-xs text-muted-foreground">{card.email}</p>
                  </td>
                  <td className="p-3">{card.system}</td>
                  <td className="p-3 whitespace-nowrap">{expiry(card)}</td>
                  <td className="p-3 whitespace-nowrap">{ledgerDate(card.created_at)}</td>
                  <td className="p-3 whitespace-nowrap">
                    {card.last_used_at ? ledgerDate(card.last_used_at) : "Not yet"}
                  </td>
                  <td className="p-3">{card.is_active ? "Active" : "Removed"}</td>
                  <td className="p-3">
                    {card.is_active && removing !== card.id && (
                      <Button
                        variant="outline"
                        disabled={mutation.isPending}
                        onClick={() => {
                          setRemoving(card.id);
                          setReason("");
                        }}
                      >
                        Remove
                      </Button>
                    )}
                    {removing === card.id && (
                      <form
                        className="grid min-w-56 gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          mutation.mutate(
                            { path: `cards/${card.id}/deactivate`, data: { reason } },
                            {
                              onSuccess: () => {
                                toast.success("Card removed and deactivated at Paystack");
                                setRemoving(null);
                              },
                              onError: (error) => toast.error(error.message),
                            },
                          );
                        }}
                      >
                        <Input
                          required
                          minLength={5}
                          maxLength={500}
                          placeholder="Reason for removal"
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                        />
                        <div className="flex gap-2">
                          <Button disabled={mutation.isPending}>Confirm</Button>
                          <Button type="button" variant="outline" onClick={() => setRemoving(null)}>
                            Cancel
                          </Button>
                        </div>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {!cards.data?.length && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-muted-foreground">
                    {cards.isPending ? "Loading saved cards..." : "No saved cards match."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
