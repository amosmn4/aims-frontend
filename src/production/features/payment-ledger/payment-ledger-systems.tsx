import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/production/components/app-shell";

import { LoadError } from "@/production/components/load-error";
import { Input } from "@/production/components/ui/input";
import { Button } from "@/production/components/ui/button";
import {
  sourceLabels,
  useLedgerAccess,
  useLedgerData,
  useLedgerMutation,
  type LedgerApplication,
  type LedgerApplications,
  type PaymentSource,
} from "./use-payment-ledger";
import { Edit } from "@/components/icons";
const emptyForm = {
  source: "water-paybill" as PaymentSource,
  name: "",
  code: "",
  paybill: "",
  reference_prefix: "",
  callback_url: "",
  is_active: true,
};
type Credentials = {
  api_key: string;
  signing_secret: string;
  gateway: string;
};
const gatewayHelp: Record<PaymentSource, string> = {
  "water-paybill":
    "Receives M-Pesa paybill and STK push payments. Customers pay to the shared paybill using this system's account prefix.",
  "amsol-pay":
    "Takes card payments and saved cards through Amsol Pay. No paybill is needed; references use the account prefix.",
};
export function PaymentLedgerSystems() {
  const access = useLedgerAccess();
  const applications = useLedgerData<LedgerApplications>(
    "applications",
    access.data?.write === true,
  );
  const mutation = useLedgerMutation<Partial<Credentials>>();
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<LedgerApplication | null>(null);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [rotation, setRotation] = useState<string | null>(null);
  useEffect(() => {
    if (!access.data?.write) {
      setCredentials(null);
      setRotation(null);
    }
  }, [access.data?.write]);
  const saved = (gateway: PaymentSource) => (result: Partial<Credentials>) => {
    if (result.api_key && result.signing_secret)
      setCredentials({
        api_key: result.api_key,
        signing_secret: result.signing_secret,
        gateway: sourceLabels[gateway],
      });
    setForm(emptyForm);
    setEditing(null);
    setRotation(null);
    toast.success("Payment system saved");
  };
  const isCard = form.source === "amsol-pay";
  const save = (event: FormEvent) => {
    event.preventDefault();
    const { source, paybill, ...rest } = form;
    const data = isCard ? rest : { ...rest, paybill };
    mutation.mutate(
      {
        path: editing ? `applications/${editing.id}?source=${editing.source}` : "applications",
        method: editing ? "PATCH" : "POST",
        data: editing ? data : { ...data, source },
      },
      { onSuccess: saved(source), onError: (error) => toast.error(error.message) },
    );
  };
  if (access.data?.write !== true)
    return <p role="alert">Payment system administration requires Manage access to Amsol Pay.</p>;
  const connected = applications.data?.sources ?? [];
  const fieldList = [
    ["name", "System name"],
    ["code", "System code"],
    ...(isCard ? [] : [["paybill", "Paybill"]]),
    ["reference_prefix", "Account prefix"],
    ["callback_url", "HTTPS callback URL"],
  ] as [keyof typeof form, string][];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Payment systems"
        description="Register each system that takes payments, choose how it gets paid, and hand its credentials to the system's server."
      />
      {credentials && (
        <section className="space-y-3 rounded-lg border bg-card p-4">
          <h2 className="font-semibold">Save these {credentials.gateway} credentials now</h2>
          <p className="text-sm text-muted-foreground">
            They are shown once. Put them in the receiving system's server configuration, never in
            its frontend.
          </p>
          <label className="grid gap-1 text-sm">
            API key
            <Input readOnly value={credentials.api_key} />
          </label>
          <label className="grid gap-1 text-sm">
            Callback signing secret
            <Input readOnly value={credentials.signing_secret} />
          </label>
          <Button variant="outline" onClick={() => setCredentials(null)}>
            Dismiss credentials
          </Button>
        </section>
      )}
      {!!applications.data?.unavailable.length && (
        <p role="alert" className="text-sm text-destructive">
          Could not reach: {applications.data.unavailable.join(", ")}. Systems on that gateway are
          not listed until it responds.
        </p>
      )}
      <form onSubmit={save} className="grid max-w-3xl gap-4 rounded-lg border p-4 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">
          {editing ? `Edit ${editing.name}` : "Register payment system"}
        </h2>
        <label className="grid gap-1 text-sm sm:col-span-2">
          Payment gateway
          <select
            aria-label="Payment gateway"
            className="h-10 rounded-md border bg-background px-2"
            disabled={!!editing}
            value={form.source}
            onChange={(event) =>
              setForm((current) => ({ ...current, source: event.target.value as PaymentSource }))
            }
          >
            {(Object.keys(sourceLabels) as PaymentSource[]).map((source) => (
              <option
                key={source}
                value={source}
                disabled={!!connected.length && !connected.some((c) => c.source === source)}
              >
                {sourceLabels[source]}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">{gatewayHelp[form.source]}</span>
        </label>
        {fieldList.map(([key, label]) => (
          <label key={key} className="grid gap-1 text-sm">
            {label}
            <Input
              required
              disabled={!!editing && ["code", "paybill", "reference_prefix"].includes(key)}
              value={String(form[key])}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  [key]:
                    key === "reference_prefix"
                      ? event.target.value.toUpperCase()
                      : event.target.value,
                }))
              }
              type={key === "callback_url" ? "url" : "text"}
              maxLength={
                key === "reference_prefix"
                  ? 8
                  : key === "callback_url"
                    ? 500
                    : key === "name"
                      ? 100
                      : key === "code"
                        ? 50
                        : 12
              }
            />
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                is_active: event.target.checked,
              }))
            }
          />
          Active
        </label>
        <div className="flex gap-2 sm:col-span-2">
          <Button disabled={mutation.isPending}>
            {editing ? "Save changes" : "Register system"}
          </Button>
          {editing && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setEditing(null);
                setForm(emptyForm);
              }}
            >
              Cancel edit
            </Button>
          )}
        </div>
      </form>
      {applications.isError ? (
        <LoadError
          what="payment systems"
          error={applications.error}
          onRetry={() => applications.refetch()}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {["System", "Gateway", "Paybill", "Prefix", "Callback", "Status", "Actions"].map(
                  (label) => (
                    <th key={label} className="p-3">
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {applications.data?.data.map((app) => (
                <tr key={`${app.source}:${app.id}`} className="border-t">
                  <td className="p-3">
                    {app.name}
                    <p className="text-xs text-muted-foreground">{app.code}</p>
                  </td>
                  <td className="p-3">{sourceLabels[app.source] ?? app.gateway}</td>
                  <td className="p-3">{app.paybill || "Not used"}</td>
                  <td className="p-3">{app.reference_prefix}</td>
                  <td className="max-w-sm break-all p-3">{app.callback_url}</td>
                  <td className="p-3">{app.is_active ? "Active" : "Disabled"}</td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Edit ${app.name}`}
                        title="Edit"
                        disabled={mutation.isPending}
                        onClick={() => {
                          setEditing(app);
                          setForm({
                            source: app.source,
                            name: app.name,
                            code: app.code,
                            paybill: app.paybill ?? "",
                            reference_prefix: app.reference_prefix,
                            callback_url: app.callback_url,
                            is_active: app.is_active,
                          });
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        disabled={mutation.isPending}
                        onClick={() => setRotation(`${app.source}:${app.id}`)}
                      >
                        Rotate keys
                      </Button>
                    </div>
                    {rotation === `${app.source}:${app.id}` && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs">
                          This revokes the current API key and signing secret immediately.
                        </p>
                        <Button
                          disabled={mutation.isPending}
                          onClick={() =>
                            mutation.mutate(
                              {
                                path: `applications/${app.id}/rotate-credentials?source=${app.source}`,
                              },
                              {
                                onSuccess: saved(app.source),
                                onError: (error) => toast.error(error.message),
                              },
                            )
                          }
                        >
                          Confirm rotation
                        </Button>
                        <Button variant="outline" onClick={() => setRotation(null)}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {!applications.data?.data.length && (
                <tr>
                  <td colSpan={7} className="p-4 text-center">
                    {applications.isPending
                      ? "Loading systems..."
                      : "No payment systems registered."}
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
