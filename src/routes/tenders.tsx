import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Card, PageHeader, Pill, fmtDate } from "@/components/kit";
import { EmptyState, RecordActions, SearchField } from "@/components/RecordDialog";
import { TenderForm } from "@/components/WorkspaceForms";
import { tenderStages, type Tender } from "@/lib/data";
import { canSeeTenders, fmtKes, visibleTenders } from "@/lib/business";
import { perform, useWorkspace } from "@/lib/workspace";
import { meta } from "@/lib/meta";
import { useRole } from "@/lib/role";
import { api, isDemo } from "@/lib/api";
import { useModuleAccess } from "@/lib/modules";
import { TenderDetails, ProductionTenderEditor } from "@/components/TenderDetails";
import { Button } from "@/components/ui/button";
import {
  DateRangeFilter,
  inDateRange,
  tableCell as td,
  tableHead as th,
} from "@/components/DateRangeFilter";

export const Route = createFileRoute("/tenders")({
  head: () => ({ meta: meta("Tenders", "Log and manage the Amsol tender pipeline.") }),
  component: Tenders,
});
function Tenders() {
  return isDemo ? <DemoTenders /> : <ProductionTenders />;
}

type ProductionTender = {
  id: string;
  referenceNumber: string | null;
  title: string;
  description: string | null;
  client: { name: string } | null;
  prospectClientName: string | null;
  department: { name: string } | null;
  accountManager: { id: string; fullName: string | null } | null;
  stage: string;
  estimatedValue: number | string | null;
  currency: string;
  submissionDeadline: string | null;
  notes: string | null;
  createdAt: string;
};

const productionStageLabel: Record<string, string> = {
  identified: "Identified",
  applying: "Under application",
  submitted: "Submitted",
  withdrawn: "Withdrawn",
  cancelled: "Cancelled",
  won: "Won",
  lost: "Lost",
};

function ProductionTenders() {
  const { mode } = useRole();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("all");
  const [dateField, setDateField] = useState<"closing" | "created">("closing");
  const [range, setRange] = useState({ from: "", to: "" });
  const [detail, setDetail] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const access = useModuleAccess("tender");
  const query = useQuery({
    queryKey: ["ops-production-tenders"],
    queryFn: () => api<ProductionTender[]>("/tenders"),
    staleTime: 30_000,
  });
  const assignees = useQuery({
    queryKey: ["ops-tender-assignees"],
    queryFn: () => api<{ id: string; name: string }[]>("/tenders/assignees"),
    enabled: mode === "ceo",
  });
  const tenders = query.data ?? [];
  const list = tenders.filter((tender) => {
    const label = productionStageLabel[tender.stage] ?? tender.stage;
    const date =
      (dateField === "closing" ? tender.submissionDeadline : tender.createdAt)?.slice(0, 10) ?? "";
    return (
      (stage === "all" || label === stage) &&
      inDateRange(date, range) &&
      `${tender.title} ${tender.referenceNumber ?? ""} ${tender.client?.name ?? tender.prospectClientName ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  });
  return (
    <div>
      <PageHeader
        title="Tenders"
        subtitle="Assigned bids, requirements, financials and supporting documents"
        action={
          access === "manage" ? (
            <Button onClick={() => setCreating(true)}>New tender</Button>
          ) : undefined
        }
      />
      {query.error && (
        <p role="alert" className="mb-4 rounded-lg border p-4">
          {query.error instanceof Error
            ? query.error.message
            : "Production tenders could not load."}
        </p>
      )}
      {mode === "ceo" && assignees.error && (
        <p role="alert" className="mb-4 rounded-lg border p-4">
          Staff assignments could not load: {assignees.error.message}
        </p>
      )}
      {query.isPending && <p role="status">Loading production tenders...</p>}
      {!query.error && (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            <button
              className="rounded-md px-3 py-1 text-sm"
              aria-pressed={stage === "all"}
              onClick={() => setStage("all")}
            >
              All ({tenders.length})
            </button>
            {Object.values(productionStageLabel).map((value) => (
              <button
                key={value}
                aria-pressed={stage === value}
                className={`rounded-md px-3 py-1 text-sm ${stage === value ? "font-semibold" : ""}`}
                onClick={() => setStage(value)}
              >
                {value} (
                {tenders.filter((tender) => productionStageLabel[tender.stage] === value).length})
              </button>
            ))}
          </div>
          <SearchField value={search} onChange={setSearch} placeholder="Search tenders" />
          <DateRangeFilter
            range={range}
            onChange={setRange}
            field={dateField}
            onField={setDateField}
            fields={[
              { value: "closing", label: "Closing date" },
              { value: "created", label: "Date created" },
            ]}
          />
          {!query.isPending && !list.length && (
            <EmptyState>
              {tenders.length
                ? "No tenders match your selection."
                : "No production tenders are visible to your account."}
            </EmptyState>
          )}
          {!!list.length && (
            <Card className="overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    {[
                      "#",
                      "Tender",
                      "Client",
                      "Department",
                      "Owner",
                      "Closing date",
                      "Created",
                      "Value",
                      "Status",
                      "Actions",
                    ].map((title) => (
                      <th key={title} className={th}>
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((tender, index) => (
                    <tr key={tender.id} className="border-b last:border-0">
                      <td className={`${td} text-muted-foreground`}>{index + 1}</td>
                      <td className={`${td} min-w-56`}>
                        <div className="font-medium">{tender.title}</div>
                        {tender.referenceNumber && (
                          <div className="text-xs text-muted-foreground">
                            {tender.referenceNumber}
                          </div>
                        )}
                      </td>
                      <td className={td}>
                        {tender.client?.name ?? tender.prospectClientName ?? "Not recorded"}
                      </td>
                      <td className={td}>{tender.department?.name ?? "Not set"}</td>
                      <td className={`${td} min-w-44`}>
                        {mode === "ceo" ? (
                          <select
                            className="field-input py-1.5"
                            aria-label={`Assign ${tender.title}`}
                            value={tender.accountManager?.id ?? ""}
                            disabled={assignees.isPending || !!assignees.error}
                            onChange={async (event) => {
                              const accountManagerId = event.target.value;
                              if (!accountManagerId) return;
                              await perform(async () => {
                                await api(`/tenders/${encodeURIComponent(tender.id)}/assignment`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ accountManagerId }),
                                });
                                await queryClient.invalidateQueries({
                                  queryKey: ["ops-production-tenders"],
                                });
                              }, "Tender assignment updated");
                            }}
                          >
                            <option value="" disabled>
                              Choose staff
                            </option>
                            {tender.accountManager &&
                              !assignees.data?.some(
                                (person) => person.id === tender.accountManager?.id,
                              ) && (
                                <option value={tender.accountManager.id}>
                                  {tender.accountManager.fullName ?? "Current owner"}
                                </option>
                              )}
                            {assignees.data?.map((person) => (
                              <option key={person.id} value={person.id}>
                                {person.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          (tender.accountManager?.fullName ?? "Unassigned")
                        )}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        {tender.submissionDeadline
                          ? fmtDate(tender.submissionDeadline.slice(0, 10))
                          : "Not set"}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        {fmtDate(tender.createdAt.slice(0, 10))}
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        {tender.estimatedValue == null
                          ? "Not set"
                          : `${tender.currency} ${Number(tender.estimatedValue).toLocaleString("en-KE")}`}
                      </td>
                      <td className={td}>
                        <Pill>{productionStageLabel[tender.stage] ?? tender.stage}</Pill>
                      </td>
                      <td className={td}>
                        <Button size="sm" onClick={() => setDetail(tender.id)}>
                          Open tender
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}
      {detail && <TenderDetails id={detail} onClose={() => setDetail(null)} />}
      {creating && (
        <ProductionTenderEditor
          onClose={() => setCreating(false)}
          onSaved={async () => {
            await queryClient.invalidateQueries({ queryKey: ["ops-production-tenders"] });
          }}
        />
      )}
    </div>
  );
}

function DemoTenders() {
  const { mode, me } = useRole();
  const { tenders, person } = useWorkspace();
  const [edit, setEdit] = useState<Tender | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("all");
  const [range, setRange] = useState({ from: "", to: "" });
  if (!canSeeTenders(mode, me.id, tenders))
    return <Card>You are not assigned to tenders. Ask the CEO to assign you to a tender.</Card>;
  const visible = visibleTenders(mode, me.id, tenders);
  const list = visible.filter(
    (tender) =>
      (stage === "all" || tender.stage === stage) &&
      inDateRange(tender.due, range) &&
      `${tender.title} ${tender.issuer}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <div>
      <PageHeader
        title="Tenders"
        subtitle="From identified opportunities to won contracts"
        action={
          <button className="action-button" onClick={() => setEdit("new")}>
            Log tender
          </button>
        }
      />
      <div className="mb-5 flex flex-wrap gap-2">
        <button
          className="rounded-md px-3 py-1 text-sm"
          aria-pressed={stage === "all"}
          onClick={() => setStage("all")}
        >
          All ({visible.length})
        </button>
        {tenderStages.map((value) => (
          <button
            key={value}
            aria-pressed={stage === value}
            className={`rounded-md px-3 py-1 text-sm ${stage === value ? "font-semibold" : ""}`}
            onClick={() => setStage(value)}
          >
            {value} ({visible.filter((tender) => tender.stage === value).length})
          </button>
        ))}
      </div>
      <SearchField value={search} onChange={setSearch} placeholder="Search tenders" />
      <DateRangeFilter label="Closing date" range={range} onChange={setRange} />
      {!list.length && <EmptyState>No tenders match your selection.</EmptyState>}
      {!!list.length && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                {[
                  "#",
                  "Tender",
                  "Issuer",
                  "Team",
                  "Closing date",
                  "Value",
                  "Status",
                  "Actions",
                ].map((title) => (
                  <th key={title} className={th}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((tender, index) => (
                <tr key={tender.id} className="border-b last:border-0">
                  <td className={`${td} text-muted-foreground`}>{index + 1}</td>
                  <td className={`${td} min-w-56`}>
                    <div className="font-medium">{tender.title}</div>
                    {tender.notes && (
                      <div className="line-clamp-2 text-xs text-muted-foreground">
                        {tender.notes}
                      </div>
                    )}
                  </td>
                  <td className={td}>{tender.issuer}</td>
                  <td className={td}>
                    <div className="flex flex-wrap gap-2">
                      {tender.members.map((member) => (
                        <span key={member} className="flex items-center gap-1.5 text-xs">
                          <Avatar name={person(member).name} size="sm" />
                          {person(member).name}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(tender.due)}</td>
                  <td className={`${td} whitespace-nowrap`}>{fmtKes(tender.value)}</td>
                  <td className={td}>
                    <Pill>{tender.stage}</Pill>
                  </td>
                  <td className={td}>
                    <RecordActions
                      collection="tenders"
                      id={tender.id}
                      label={tender.title}
                      onEdit={() => setEdit(tender)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {edit && (
        <TenderForm record={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />
      )}
    </div>
  );
}
