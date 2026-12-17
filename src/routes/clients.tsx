import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Card, PageHeader, Pill, StatusBadge, fmtDate } from "@/components/kit";
import { ClientForm } from "@/components/WorkspaceForms";
import { EmptyState, RecordActions, SearchField } from "@/components/RecordDialog";
import { useWorkspace } from "@/lib/workspace";
import { useRole } from "@/lib/role";
import type { Client } from "@/lib/data";
import { meta } from "@/lib/meta";
import { isDemo } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ClientDocuments } from "@/components/drive/LinkedDocuments";
import { useBusinessAccess } from "@/lib/access";
import {
  DateRangeFilter,
  inDateRange,
  tableCell as td,
  tableHead as th,
} from "@/components/DateRangeFilter";

export const Route = createFileRoute("/clients")({
  head: () => ({ meta: meta("Clients", "Amsol clients, services and linked projects.") }),
  component: Clients,
});
function Clients() {
  const { clients, projects, businesses, deptName, clientRequests } = useWorkspace();
  const { mode, me } = useRole();
  const [edit, setEdit] = useState<Client | "new" | null>(null);
  const [files, setFiles] = useState<Client | null>(null);
  const [search, setSearch] = useState("");
  const [business, setBusiness] = useState("");
  const [department, setDepartment] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [dateField, setDateField] = useState<"added" | "request">("added");
  const access = useBusinessAccess();
  const managed =
    access.permissions?.filter((grant) => grant.manage).map((grant) => grant.business) ?? [];
  const canCreate = mode !== "ceo" && (me.dept === "operations" || me.dept === "hr");
  const lastRequest = (id: string) =>
    clientRequests
      .filter((request) => request.client === id)
      .map((request) => request.received)
      .sort()
      .at(-1);
  const list = clients.filter(
    (client) =>
      (!business || (client.business ?? "b0") === business) &&
      inDateRange(dateField === "added" ? client.createdAt : lastRequest(client.id), range) &&
      (!department || client.assignedDept === department) &&
      `${client.name} ${client.contact} ${client.services.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div>
      <PageHeader
        title="Clients"
        subtitle="Who we serve and what we do for them"
        action={
          canCreate && (
            <button className="action-button" onClick={() => setEdit("new")}>
              Add client
            </button>
          )
        }
      />
      <SearchField value={search} onChange={setSearch} placeholder="Search clients" />
      <div className="mb-5 flex flex-wrap gap-3">
        <label className="field-label">
          Business
          <select
            className="field-input"
            value={business}
            onChange={(event) => setBusiness(event.target.value)}
          >
            <option value="">All assigned businesses</option>
            {businesses.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Assigned department
          <select
            className="field-input"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
          >
            <option value="">All assignments</option>
            {[
              ...new Set(
                clients.flatMap((client) => (client.assignedDept ? [client.assignedDept] : [])),
              ),
            ].map((id) => (
              <option key={id} value={id}>
                {deptName(id)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <DateRangeFilter
        range={range}
        onChange={setRange}
        field={dateField}
        onField={setDateField}
        fields={[
          { value: "added", label: "Date added" },
          { value: "request", label: "Latest request" },
        ]}
      />
      {!list.length ? (
        <EmptyState>No clients found.</EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                {[
                  "#",
                  "Client",
                  "Contact",
                  "Services",
                  "Department",
                  "Business",
                  "Projects",
                  "Date added",
                  "Latest request",
                  ...(isDemo ? [] : ["Documents"]),
                  "Actions",
                ].map((title) => (
                  <th key={title} className={th}>
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((client, index) => {
                const linked = projects.filter((project) => project.client === client.id);
                const latest = lastRequest(client.id);
                return (
                  <tr key={client.id} className="border-b last:border-0">
                    <td className={`${td} text-muted-foreground`}>{index + 1}</td>
                    <td className={`${td} min-w-48 font-medium`}>{client.name}</td>
                    <td className={td}>{client.contact}</td>
                    <td className={`${td} min-w-48`}>
                      <div className="flex flex-wrap gap-1.5">
                        {client.services.map((service) => (
                          <Pill key={service} tone="primary">
                            {service}
                          </Pill>
                        ))}
                      </div>
                    </td>
                    <td className={td}>
                      {client.assignedDept ? deptName(client.assignedDept) : "Not assigned"}
                    </td>
                    <td className={td}>
                      {businesses.find((row) => row.id === (client.business ?? "b0"))?.name ??
                        "Amsol"}
                    </td>
                    <td className={`${td} min-w-48`}>
                      {linked.length ? (
                        <div className="space-y-1.5">
                          {linked.map((project) => (
                            <Link
                              key={project.id}
                              to="/projects/$id"
                              params={{ id: project.id }}
                              className="flex items-center justify-between gap-2 hover:text-primary"
                            >
                              <span>{project.name}</span>
                              <StatusBadge status={project.status} />
                            </Link>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">None</span>
                      )}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {client.createdAt ? fmtDate(client.createdAt) : "Not recorded"}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      {latest ? fmtDate(latest) : "None"}
                    </td>
                    {!isDemo && (
                      <td className={td}>
                        <Button size="sm" variant="ghost" onClick={() => setFiles(client)}>
                          Client documents
                        </Button>
                      </td>
                    )}
                    <td className={td}>
                      {(mode === "ceo" ||
                        client.assignees?.includes(me.id) ||
                        (!!me.dept && client.assignedDept === me.dept) ||
                        managed.includes(client.business ?? "b0")) && (
                        <RecordActions
                          collection="clients"
                          id={client.id}
                          label={client.name}
                          canDelete={mode === "ceo"}
                          onEdit={() => setEdit(client)}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      {edit && (
        <ClientForm record={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />
      )}
      {files && (
        <Dialog open onOpenChange={(open) => !open && setFiles(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{files.name} documents</DialogTitle>
              <DialogDescription>
                Contracts and files in folders linked to this client.
              </DialogDescription>
            </DialogHeader>
            <ClientDocuments clientId={files.id} clientName={files.name} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
