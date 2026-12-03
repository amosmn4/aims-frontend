import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/production/components/app-shell";
import { LoadError } from "@/production/components/load-error";
import { Input } from "@/production/components/ui/input";
import { Button } from "@/production/components/ui/button";
import {
  ledgerDate,
  ledgerMoney,
  sourceLabels,
  useLedgerAccess,
  useLedgerData,
  useLedgerMutation,
  type LedgerApplications,
  type PaymentSource,
} from "./use-payment-ledger";
type Delivery = {
  id?: string | undefined;
  kind?: string | undefined;
  status: string;
  attempt_count: number;
  next_retry_at?: string | null | undefined;
  last_error?: string | undefined;
  attempts: unknown[];
};
type Refund = {
  id: string;
  amount: string;
  reason: string;
  status: string;
  requested_by: string;
  created_at: string;
};
type Detail = {
  id: string;
  ledgerSource: PaymentSource;
  receipt: string;
  provider: string;
  paybill: string;
  reference: string;
  amount: string | null;
  refunded_amount?: string | undefined;
  currency: string;
  direction: string;
  destination: string;
  destination_name: string;
  application_code?: string | null | undefined;
  channel: string;
  payment_status: string;
  status: string;
  payer_name: string;
  payer_phone: string;
  payer_email?: string | undefined;
  card_brand?: string | undefined;
  card_last4?: string | undefined;
  meter_number: string | null;
  transaction_at: string | null;
  received_at: string;
  processed_at: string | null;
  syncedAt: string;
  requires_review: boolean;
  error_message: string;
  dispatch?: Delivery | null | undefined;
  dispatches?: Delivery[] | undefined;
  refunds?: Refund[] | undefined;
  water_tokens?:
    | {
        token_value: string;
        customer_name?: string | undefined;
        meter_id?: string | undefined;
      }[]
    | undefined;
  metadata: {
    water_token?:
      | {
          token_value?: string | undefined;
          customer_name?: string | undefined;
          meter_number?: string | undefined;
        }
      | undefined;
    vend_by_units?: boolean | undefined;
    units?: unknown | undefined;
    intent_amount_mismatch?: boolean | undefined;
    intent_expired?: boolean | undefined;
    dispute?: { id: string; status: string; reason: string } | undefined;
  };
  raw_payload: unknown;
  notifications: unknown;
  intent_detail: unknown;
  history: unknown;
  water_payment_detail?: unknown;
};
function JsonRecord({ title, data }: { title: string; data: unknown }) {
  return (
    <details className="rounded-lg border p-4">
      <summary className="cursor-pointer text-sm font-medium">{title}</summary>
      <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-all text-xs">
        {JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}
function ReasonForm({
  title,
  button,
  busy,
  onSubmit,
  children,
}: {
  title: string;
  button: string;
  busy: boolean;
  onSubmit: (reason: string) => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      onSubmit={(form) => {
        form.preventDefault();
        onSubmit(reason);
        setReason("");
      }}
      className="max-w-xl space-y-3 rounded-lg border p-4"
    >
      <h2 className="font-semibold">{title}</h2>
      {children}
      <label className="grid gap-1 text-sm">
        Reason
        <Input
          required
          minLength={5}
          maxLength={500}
          value={reason}
          onChange={(input) => setReason(input.target.value)}
        />
      </label>
      <Button disabled={busy}>{button}</Button>
    </form>
  );
}
export function PaymentLedgerDetail({ id }: { id: string }) {
  const access = useLedgerAccess();
  const detail = useLedgerData<Detail>(`entries/${id}`, access.data?.read === true);
  const event = detail.data;
  const isCard = event?.ledgerSource === "amsol-pay";
  const applications = useLedgerData<LedgerApplications>(
    "applications",
    access.data?.write === true && !isCard && event?.destination === "unallocated",
  );
  const [destination, setDestination] = useState("water");
  const [meterSearch, setMeterSearch] = useState("");
  const [target, setTarget] = useState("");
  const [allocationReason, setAllocationReason] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const mutation = useLedgerMutation<Detail>();
  const queryClient = useQueryClient();
  const meters = useLedgerData<
    {
      id: string;
      meter_number: string;
    }[]
  >(
    `meters?${new URLSearchParams({ paybill: event?.paybill ?? "", search: meterSearch })}`,
    !!(
      access.data?.write &&
      !isCard &&
      event?.destination === "unallocated" &&
      destination === "water"
    ),
  );
  const run = (action: string, data: Record<string, unknown>, done: string) =>
    mutation.mutate(
      { path: `entries/${id}/${action}`, data },
      {
        onSuccess: (result) => {
          queryClient.setQueriesData(
            {
              predicate: (query) =>
                query.queryKey[0] === "payment-ledger" && query.queryKey[3] === `entries/${id}`,
            },
            (current: Detail | undefined) =>
              current ? { ...result, ledgerSource: current.ledgerSource } : result,
          );
          toast.success(done);
        },
        onError: (error) => toast.error(error.message),
      },
    );
  const allocate = (form: FormEvent) => {
    form.preventDefault();
    run(
      "allocate",
      {
        destination,
        reason: allocationReason,
        [destination === "water" ? "meter_id" : "application_id"]: target,
      },
      "Payment allocated. The next sync will update the record.",
    );
    setAllocationReason("");
  };
  if (detail.isError)
    return (
      <LoadError what="transaction details" error={detail.error} onRetry={() => detail.refetch()} />
    );
  if (!event) return <p>Loading transaction details...</p>;
  const deliveries = event.dispatches ?? (event.dispatch ? [event.dispatch] : []);
  const refunds = event.refunds ?? [];
  const reserved = refunds
    .filter((refund) => ["requested", "pending"].includes(refund.status))
    .reduce((total, refund) => total + Number(refund.amount), 0);
  const refundable = Math.max(
    0,
    Number(event.amount ?? 0) - Number(event.refunded_amount ?? 0) - reserved,
  );
  const token = event.water_tokens?.[0] ?? event.metadata?.water_token;
  const fields: Record<string, string | undefined | null> = isCard
    ? {
        Receipt: event.receipt,
        "Ledger ID": event.id,
        Gateway: sourceLabels[event.ledgerSource],
        Provider: event.provider,
        Reference: event.reference,
        System: event.destination_name,
        Amount: ledgerMoney(event.amount, event.currency),
        Refunded: ledgerMoney(event.refunded_amount ?? "0", event.currency),
        Card: event.card_last4 ? `${event.card_brand ?? "Card"} ending ${event.card_last4}` : "",
        "Paid by": event.payer_name,
        Email: event.payer_email,
        "Payment status": event.payment_status,
        Delivery: event.status === "unallocated" ? "held for review" : event.status,
        "Needs review": event.requires_review ? "Yes" : "No",
        "Paid at": ledgerDate(event.transaction_at),
        Received: ledgerDate(event.received_at),
        Delivered: ledgerDate(event.processed_at),
        Synchronized: ledgerDate(event.syncedAt),
      }
    : {
        Receipt: event.receipt,
        "Ledger ID": event.id,
        Gateway: sourceLabels[event.ledgerSource] ?? "M-Pesa paybill",
        Provider: event.provider,
        Paybill: event.paybill,
        "Original account": event.reference,
        System: event.destination_name,
        Destination: event.destination,
        Amount: event.metadata?.vend_by_units
          ? `${String(event.metadata.units ?? "")} units granted`
          : ledgerMoney(event.amount, event.currency),
        Direction: event.direction === "in" ? "Incoming" : "Outgoing",
        Channel: event.channel.toUpperCase(),
        "Payment status": event.payment_status,
        "Processing status": event.status,
        "Payer or recipient": event.payer_name,
        Phone: event.payer_phone,
        Meter:
          event.meter_number ??
          (token && "meter_id" in token
            ? token.meter_id
            : event.metadata?.water_token?.meter_number),
        Customer: token?.customer_name,
        Token: token?.token_value,
        "Needs review": event.requires_review ? "Yes" : "No",
        "Transaction time": ledgerDate(event.transaction_at),
        Received: ledgerDate(event.received_at),
        Processed: ledgerDate(event.processed_at),
        Synchronized: ledgerDate(event.syncedAt),
      };
  const canWrite = access.data?.write === true;
  const flags = [
    event.metadata?.intent_amount_mismatch && "The paid amount differs from the order amount.",
    event.metadata?.intent_expired && "The payment arrived after the checkout expired.",
    event.metadata?.dispute &&
      `The customer opened a dispute (${event.metadata.dispute.status || "open"}).`,
  ].filter(Boolean) as string[];
  return (
    <div className="space-y-5">
      <PageHeader title="Transaction details" description={event.receipt} />
      <Link to="/payment-ledger" className="text-sm text-primary underline">
        Back to transactions
      </Link>
      <dl className="grid gap-4 rounded-lg border bg-card p-5 sm:grid-cols-2 xl:grid-cols-4">
        {Object.entries(fields).map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 break-all text-sm font-medium">{value || "Unavailable"}</dd>
          </div>
        ))}
      </dl>
      {event.error_message && <p className="text-sm text-destructive">{event.error_message}</p>}
      {flags.map((flag) => (
        <p key={flag} className="text-sm text-destructive">
          {flag}
        </p>
      ))}
      {canWrite && !isCard && event.destination === "unallocated" && (
        <form onSubmit={allocate} className="max-w-xl space-y-3 rounded-lg border p-4">
          <h2 className="font-semibold">Allocate payment</h2>
          <label className="grid gap-1 text-sm">
            Destination
            <select
              aria-label="Destination"
              className="h-10 rounded-md border bg-background px-2"
              value={destination}
              onChange={(input) => {
                setDestination(input.target.value);
                setTarget("");
              }}
            >
              <option value="water">Water</option>
              <option value="external">Other system</option>
            </select>
          </label>
          {destination === "water" && (
            <label className="grid gap-1 text-sm">
              Search meter
              <Input
                value={meterSearch}
                onChange={(input) => {
                  setMeterSearch(input.target.value);
                  setTarget("");
                }}
              />
            </label>
          )}
          <label className="grid gap-1 text-sm">
            {destination === "water" ? "Meter" : "Payment system"}
            <select
              aria-label={destination === "water" ? "Meter" : "Payment system"}
              required
              className="h-10 rounded-md border bg-background px-2"
              value={target}
              onChange={(input) => setTarget(input.target.value)}
            >
              <option value="">Select</option>
              {destination === "water"
                ? meters.data?.map((meter) => (
                    <option key={meter.id} value={meter.id}>
                      {meter.meter_number}
                    </option>
                  ))
                : applications.data?.data
                    .filter(
                      (app) =>
                        app.source === "water-paybill" &&
                        app.is_active &&
                        app.paybill === event.paybill,
                    )
                    .map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.name}
                      </option>
                    ))}
            </select>
          </label>
          {(meters.isError || applications.isError) && (
            <p className="text-sm text-destructive">
              Could not load allocation destinations. Refresh and retry.
            </p>
          )}
          <label className="grid gap-1 text-sm">
            Reason
            <Input
              required
              minLength={5}
              maxLength={1000}
              value={allocationReason}
              onChange={(input) => setAllocationReason(input.target.value)}
            />
          </label>
          <Button
            disabled={
              mutation.isPending ||
              !target ||
              event.amount === null ||
              event.payment_status !== "succeeded"
            }
          >
            Allocate payment
          </Button>
        </form>
      )}
      {canWrite && isCard && event.status === "unallocated" && (
        <ReasonForm
          title="Release held payment"
          button="Release to the system"
          busy={mutation.isPending}
          onSubmit={(reason) =>
            run("release", { reason }, "Payment released for delivery to its system.")
          }
        >
          <p className="text-sm text-muted-foreground">
            This payment was held because it did not match its order. Release it only after
            confirming the amount with the system owner, or refund it instead.
          </p>
        </ReasonForm>
      )}
      {canWrite && isCard && event.requires_review && event.status !== "unallocated" && (
        <ReasonForm
          title="Mark review as resolved"
          button="Resolve review"
          busy={mutation.isPending}
          onSubmit={(reason) => run("resolve", { reason }, "Review marked as resolved.")}
        />
      )}
      {canWrite &&
        deliveries.some((delivery) => delivery.status === "failed") &&
        (isCard || event.status !== "succeeded") && (
          <ReasonForm
            title="Retry exhausted delivery"
            button="Queue another delivery cycle"
            busy={mutation.isPending}
            onSubmit={(reason) => run("retry", { reason }, "Delivery queued again.")}
          />
        )}
      {canWrite && isCard && event.payment_status === "succeeded" && refundable > 0 && (
        <ReasonForm
          title="Refund to card"
          button="Send refund"
          busy={mutation.isPending}
          onSubmit={(reason) =>
            run(
              "refund",
              {
                reason,
                ...(refundAmount && { amount: refundAmount }),
                idempotency_key: `${id}:${refunds.length}:${refundAmount || "full"}`,
              },
              "Refund sent to Paystack. The system will be notified when it completes.",
            )
          }
        >
          <label className="grid gap-1 text-sm">
            Amount ({event.currency}), leave blank to refund the remaining{" "}
            {ledgerMoney(String(refundable), event.currency)}
            <Input
              type="number"
              min="0.01"
              max={refundable}
              step="0.01"
              value={refundAmount}
              onChange={(input) => setRefundAmount(input.target.value)}
            />
          </label>
        </ReasonForm>
      )}
      {!!refunds.length && (
        <section className="overflow-x-auto rounded-lg border bg-card">
          <h2 className="p-3 font-semibold">Refunds</h2>
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {["Requested", "Amount", "Status", "Reason", "By"].map((label) => (
                  <th key={label} className="p-3">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {refunds.map((refund) => (
                <tr key={refund.id} className="border-t">
                  <td className="p-3 whitespace-nowrap">{ledgerDate(refund.created_at)}</td>
                  <td className="p-3">{ledgerMoney(refund.amount, event.currency)}</td>
                  <td className="p-3">{refund.status}</td>
                  <td className="p-3">{refund.reason}</td>
                  <td className="p-3">{refund.requested_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {!!deliveries.length && (
        <section className="space-y-3">
          <h2 className="font-semibold">Deliveries to {event.destination_name}</h2>
          {deliveries.map((delivery, index) => (
            <div key={delivery.id ?? index} className="space-y-2 rounded-lg border p-4">
              <p className="text-sm">
                {delivery.kind === "refund" ? "Refund notice" : "Payment notice"}: {delivery.status}
                , {delivery.attempt_count} attempts
                {delivery.next_retry_at && `, next retry ${ledgerDate(delivery.next_retry_at)}`}
              </p>
              {delivery.last_error && (
                <p className="text-xs text-destructive">{delivery.last_error}</p>
              )}
              {delivery.attempts.map((attempt, number) => (
                <JsonRecord key={number} title={`Attempt ${number + 1}`} data={attempt} />
              ))}
            </div>
          ))}
        </section>
      )}
      <section className="space-y-3">
        <h2 className="font-semibold">Transaction records</h2>
        {(
          [
            ["Original provider payload", event.raw_payload],
            ["All received notifications", event.notifications],
            ["Payment intent and order", event.intent_detail],
            ...(isCard
              ? []
              : [
                  ["Water payment", event.water_payment_detail],
                  ["Water tokens and SMS delivery", event.water_tokens],
                ]),
            ["Metadata", event.metadata],
            ["Audit history", event.history],
          ] as [string, unknown][]
        ).map(([title, data]) => (
          <JsonRecord key={title} title={title} data={data} />
        ))}
      </section>
    </div>
  );
}
