import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/production/components/app-shell";
import { LoadError } from "@/production/components/load-error";
import { Input } from "@/production/components/ui/input";
import { Button } from "@/production/components/ui/button";
import { apiJson } from "@/production/lib/api-client";
import { useAccount } from "@/lib/account";
import { useModuleAccess } from "@/lib/modules";
import { Download, Lock, Search } from "@/components/icons";

type Schema = {
  $ref?: string;
  type?: string | string[];
  format?: string;
  enum?: unknown[];
  description?: string;
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
  additionalProperties?: Schema | boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  nullable?: boolean;
  default?: unknown;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
};
type Parameter = {
  name: string;
  in: string;
  required?: boolean;
  description?: string;
  schema?: Schema;
};
type Media = { content?: Record<string, { schema?: Schema }> };
type Operation = {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  security?: Record<string, string[]>[];
  parameters?: Parameter[];
  requestBody?: Media & { required?: boolean };
  responses?: Record<string, Media & { description?: string }>;
};
type OpenApi = {
  info: { title: string; version: string; description?: string };
  servers?: { url: string; description?: string }[];
  tags?: { name: string; description?: string }[];
  paths: Record<string, Record<string, Operation>>;
  webhooks?: Record<string, Record<string, Operation>>;
  components?: {
    schemas?: Record<string, Schema>;
    securitySchemes?: Record<string, { description?: string }>;
  };
};
type Entry = { id: string; method: string; path: string; operation: Operation };
type Row = { name: string; depth: number; schema: Schema; required: boolean };

const METHODS = ["get", "post", "put", "patch", "delete"];
const methodStyle: Record<string, string> = {
  get: "border-sky-300 text-sky-800",
  post: "border-emerald-400 text-emerald-800 dark:text-emerald-300",
  put: "border-amber-400 text-amber-800 dark:text-amber-300",
  patch: "border-amber-400 text-amber-800 dark:text-amber-300",
  delete: "border-red-300 text-red-700 dark:text-red-300",
};
const schemeLabels: Record<string, string> = {
  ApiKey: "System API key",
  AimsKey: "Amsol Ops bridge key",
};

function refName(ref: string) {
  return ref.split("/").pop() ?? ref;
}

function resolve(schema: Schema | undefined, spec: OpenApi): Schema {
  if (!schema) return {};
  if (schema.$ref) return resolve(spec.components?.schemas?.[refName(schema.$ref)], spec);
  if (schema.allOf?.length) {
    const { allOf, ...rest } = schema;
    const parts = allOf.map((part) => resolve(part, spec));
    return {
      ...(Object.assign({}, ...parts) as Schema),
      ...rest,
      properties: Object.assign({}, ...parts.map((part) => part.properties ?? {})),
      required: parts.flatMap((part) => part.required ?? []),
    };
  }
  const variants = (schema.oneOf ?? schema.anyOf ?? []).filter((part) => part.type !== "null");
  if (variants.length === 1) {
    const inner = resolve(variants[0], spec);
    const description = schema.description ?? inner.description;
    return { ...inner, nullable: true, ...(description !== undefined && { description }) };
  }
  return schema;
}

function isNullable(schema: Schema) {
  return (
    schema.nullable === true ||
    (Array.isArray(schema.type) && schema.type.includes("null")) ||
    !!(schema.oneOf ?? schema.anyOf)?.some((part) => part.type === "null")
  );
}

function typeLabel(schema: Schema, spec: OpenApi): string {
  if (schema.$ref) return refName(schema.$ref);
  const variants = (schema.oneOf ?? schema.anyOf ?? []).filter((part) => part.type !== "null");
  if (variants.length === 1 && variants[0]) return typeLabel(variants[0], spec);
  if (schema.allOf?.[0]) return typeLabel(schema.allOf[0], spec);
  const types = (Array.isArray(schema.type) ? schema.type : [schema.type]).filter(
    (value): value is string => !!value && value !== "null",
  );
  const base = types[0] ?? (schema.properties ? "object" : "any");
  if (base === "array") return `${schema.items ? typeLabel(schema.items, spec) : "any"}[]`;
  return schema.format ? `${base} (${schema.format})` : base;
}

function flatten(schema: Schema | undefined, spec: OpenApi, depth = 0, seen: string[] = []): Row[] {
  if (!schema || depth > 5) return [];
  const ref = schema.$ref ?? schema.items?.$ref;
  if (ref && seen.includes(ref)) return [];
  const next = ref ? [...seen, ref] : seen;
  const resolved = resolve(schema, spec);
  const target =
    resolved.type === "array" || resolved.items ? resolve(resolved.items, spec) : resolved;
  return Object.entries(target.properties ?? {}).flatMap(([name, child]) => [
    { name, depth, schema: child, required: target.required?.includes(name) ?? false },
    ...flatten(child, spec, depth + 1, next),
  ]);
}

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let index = 0;
  const collect = (test: (line: string) => boolean) => {
    const found: string[] = [];
    while (index < lines.length && test(lines[index] ?? "")) found.push(lines[index++] ?? "");
    return found;
  };
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const key = blocks.length;
    if (!line.trim()) {
      index++;
    } else if (line.startsWith("```")) {
      index++;
      const code = collect((value) => !value.startsWith("```"));
      index++;
      blocks.push(
        <pre
          key={key}
          className="overflow-x-auto rounded-md border bg-muted p-3 font-mono text-xs leading-relaxed"
        >
          {code.join("\n")}
        </pre>,
      );
    } else if (/^#{1,3} /.test(line)) {
      index++;
      blocks.push(
        <h3 key={key} className="pt-2 text-base font-semibold">
          {line.replace(/^#+ /, "")}
        </h3>,
      );
    } else if (line.startsWith("|")) {
      const rows = collect((value) => value.startsWith("|"))
        .filter((value) => !/^\|[\s|:-]+\|$/.test(value))
        .map((value) =>
          value
            .split("|")
            .slice(1, -1)
            .map((cell) => cell.trim()),
        );
      const [head = [], ...body] = rows;
      blocks.push(
        <div key={key} className="overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted">
              <tr>
                {head.map((cell) => (
                  <th key={cell} className="p-2 font-medium">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-t">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="p-2 align-top">
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^(- |\d+\. )/.test(line)) {
      const ordered = /^\d+\. /.test(line);
      const items = collect((value) => /^(- |\d+\. )/.test(value)).map((value) =>
        value.replace(/^(- |\d+\. )/, ""),
      );
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={key} className={`space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{inline(item)}</li>
          ))}
        </List>,
      );
    } else {
      const paragraph = collect(
        (value) => !!value.trim() && !/^(```|#{1,3} |\||- |\d+\. )/.test(value),
      );
      blocks.push(<p key={key}>{inline(paragraph.join(" "))}</p>);
    }
  }
  return <div className="space-y-3 text-sm leading-relaxed">{blocks}</div>;
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span
      className={`inline-block w-16 shrink-0 rounded border bg-background py-0.5 text-center font-mono text-xs font-semibold uppercase ${methodStyle[method] ?? ""}`}
    >
      {method}
    </span>
  );
}

function rules(schema: Schema) {
  return [
    schema.enum && `One of: ${schema.enum.map(String).join(", ")}`,
    schema.minLength !== undefined && `Min length ${schema.minLength}`,
    schema.maxLength !== undefined && `Max length ${schema.maxLength}`,
    schema.minimum !== undefined && `Min ${schema.minimum}`,
    schema.maximum !== undefined && `Max ${schema.maximum}`,
    schema.pattern && `Pattern ${schema.pattern}`,
    schema.default !== undefined && `Default ${JSON.stringify(schema.default)}`,
    schema.readOnly && "Read only",
  ].filter(Boolean) as string[];
}

function SchemaTable({ schema, spec }: { schema: Schema | undefined; spec: OpenApi }) {
  const rows = flatten(schema, spec);
  const resolved = resolve(schema, spec);
  if (!rows.length)
    return (
      <p className="text-sm text-muted-foreground">
        {typeLabel(schema ?? {}, spec) === "any"
          ? "Free-form JSON object."
          : `${typeLabel(schema ?? {}, spec)}${resolved.description ? `. ${resolved.description}` : ""}`}
      </p>
    );
  return (
    <div className="overflow-x-auto rounded-md border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted">
          <tr>
            <th className="p-2 font-medium">Field</th>
            <th className="p-2 font-medium">Type</th>
            <th className="p-2 font-medium">Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const field = resolve(row.schema, spec);
            const notes = rules(field);
            return (
              <tr key={index} className="border-t align-top">
                <td
                  className="p-2 font-mono text-xs"
                  style={{ paddingLeft: `${0.5 + row.depth * 1.25}rem` }}
                >
                  {row.depth > 0 && <span className="text-muted-foreground">└ </span>}
                  {row.name}
                  {row.required && <span className="ml-1 text-red-600">*</span>}
                </td>
                <td className="p-2 font-mono text-xs whitespace-nowrap">
                  {typeLabel(row.schema, spec)}
                  {isNullable(row.schema) && <span className="text-muted-foreground"> | null</span>}
                </td>
                <td className="p-2 text-xs">
                  {(row.schema.description ?? field.description) && (
                    <p>{inline(row.schema.description ?? field.description ?? "")}</p>
                  )}
                  {notes.length > 0 && <p className="text-muted-foreground">{notes.join(". ")}</p>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function bodySchema(media: Media | undefined) {
  const content = media?.content ?? {};
  return content["application/json"]?.schema ?? Object.values(content)[0]?.schema;
}

function OperationCard({
  entry,
  spec,
  webhook,
}: {
  entry: Entry;
  spec: OpenApi;
  webhook?: boolean;
}) {
  const { operation, method, path } = entry;
  const security = operation.security?.flatMap((item) => Object.keys(item)) ?? [];
  const request = bodySchema(operation.requestBody);
  return (
    <article id={entry.id} className="scroll-mt-24 space-y-4 rounded-lg border bg-card p-4">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <MethodBadge method={method} />
          <code className="break-all font-mono text-sm font-medium">{path}</code>
        </div>
        {operation.summary && <h3 className="font-semibold">{operation.summary}</h3>}
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock sx={{ fontSize: 14 }} />
          {webhook
            ? "Sent by Amsol Pay, signed with the system's signing secret"
            : security.length
              ? security.map((name) => schemeLabels[name] ?? name).join(" or ")
              : "No API key. Checked by signature and source address"}
        </p>
      </header>
      {operation.description && <Markdown text={operation.description} />}
      {!!operation.parameters?.length && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">Parameters</h4>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Name", "In", "Type", "Details"].map((label) => (
                    <th key={label} className="p-2 font-medium">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {operation.parameters.map((parameter) => (
                  <tr key={`${parameter.in}-${parameter.name}`} className="border-t align-top">
                    <td className="p-2 font-mono text-xs">
                      {parameter.name}
                      {parameter.required && <span className="ml-1 text-red-600">*</span>}
                    </td>
                    <td className="p-2 text-xs">{parameter.in}</td>
                    <td className="p-2 font-mono text-xs">
                      {typeLabel(parameter.schema ?? {}, spec)}
                    </td>
                    <td className="p-2 text-xs">
                      {parameter.description && <p>{inline(parameter.description)}</p>}
                      {parameter.schema && rules(parameter.schema).length > 0 && (
                        <p className="text-muted-foreground">
                          {rules(parameter.schema).join(". ")}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {request && (
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">
            {webhook ? "Body sent to the system" : "Request body"}
            <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">
              {typeLabel(request, spec)}
            </span>
          </h4>
          <SchemaTable schema={request} spec={spec} />
        </section>
      )}
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">{webhook ? "Expected reply" : "Responses"}</h4>
        <div className="divide-y rounded-md border">
          {Object.entries(operation.responses ?? {}).map(([status, response]) => {
            const schema = bodySchema(response);
            return (
              <details key={status} className="group p-3">
                <summary className="flex cursor-pointer list-none items-start gap-3 text-sm">
                  <span
                    className={`w-10 shrink-0 font-mono font-semibold ${status.startsWith("2") ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}
                  >
                    {status}
                  </span>
                  <span className="flex-1">
                    {response.description ? inline(response.description) : "No description"}
                    {schema && (
                      <span className="ml-2 font-mono text-xs text-muted-foreground">
                        {typeLabel(schema, spec)}
                      </span>
                    )}
                  </span>
                  {schema && (
                    <span className="text-xs text-primary group-open:hidden">Show fields</span>
                  )}
                </summary>
                {schema && (
                  <div className="mt-3">
                    <SchemaTable schema={schema} spec={spec} />
                  </div>
                )}
              </details>
            );
          })}
        </div>
      </section>
    </article>
  );
}

function entriesOf(source: Record<string, Record<string, Operation>> | undefined, prefix: string) {
  return Object.entries(source ?? {}).flatMap(([path, operations]) =>
    METHODS.filter((method) => operations[method]).map((method) => ({
      id: `${prefix}-${method}-${path}`.replace(/[^a-zA-Z0-9-]/g, "-"),
      method,
      path,
      operation: operations[method] as Operation,
    })),
  );
}

export function PaymentLedgerDocs() {
  const { account } = useAccount();
  const access = useModuleAccess("ledger");
  const [search, setSearch] = useState("");
  const docs = useQuery({
    queryKey: ["payment-ledger", account?.id, access, "docs"],
    enabled: !!account && !!access,
    queryFn: () => apiJson<OpenApi>("/payment-ledger/docs"),
    staleTime: 10 * 60 * 1000,
  });
  const spec = docs.data;
  const groups = useMemo(() => {
    if (!spec) return [];
    const term = search.trim().toLowerCase();
    const entries = entriesOf(spec.paths, "op").filter(
      (entry) =>
        !term ||
        `${entry.method} ${entry.path} ${entry.operation.summary ?? ""} ${entry.operation.description ?? ""}`
          .toLowerCase()
          .includes(term),
    );
    const names = [
      ...(spec.tags ?? []).map((tag) => tag.name),
      ...entries.flatMap((entry) => entry.operation.tags ?? []),
    ].filter((name, index, all) => all.indexOf(name) === index);
    return names
      .map((name) => ({
        name,
        description: spec.tags?.find((tag) => tag.name === name)?.description,
        entries: entries.filter((entry) => (entry.operation.tags ?? []).includes(name)),
      }))
      .filter((group) => group.entries.length);
  }, [spec, search]);
  const webhooks = useMemo(() => (spec ? entriesOf(spec.webhooks, "hook") : []), [spec]);
  const download = () => {
    if (!spec) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(spec, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "amsol-pay-openapi.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  if (!access) return <p role="alert">Ask the CEO to assign Amsol Pay to your account.</p>;
  return (
    <div className="space-y-5">
      <PageHeader
        title="API docs"
        description="How connected systems take card payments through Amsol Pay, and how Amsol Ops talks to it. Generated from the running service, so it always matches what is deployed."
        actions={
          <Button variant="outline" disabled={!spec} onClick={download}>
            <Download sx={{ fontSize: 18 }} />
            OpenAPI JSON
          </Button>
        }
      />
      {docs.isError && (
        <LoadError what="Amsol Pay API docs" error={docs.error} onRetry={() => docs.refetch()} />
      )}
      {docs.isPending && <p className="text-sm text-muted-foreground">Loading the API docs...</p>}
      {spec && (
        <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
            <label className="relative mb-3 block">
              <Search
                sx={{ fontSize: 18 }}
                className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                aria-label="Search endpoints"
                placeholder="Search endpoints"
                className="pl-8"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <nav aria-label="API sections" className="space-y-4 text-sm">
              <a href="#overview" className="block font-medium hover:text-primary">
                Overview
              </a>
              {groups.map((group) => (
                <div key={group.name} className="space-y-1">
                  <a
                    href={`#tag-${group.name.replace(/\W/g, "-")}`}
                    className="block font-medium hover:text-primary"
                  >
                    {group.name}
                  </a>
                  {group.entries.map((entry) => (
                    <a
                      key={entry.id}
                      href={`#${entry.id}`}
                      className="flex items-center gap-2 rounded px-1 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <span className="w-10 font-mono font-semibold uppercase">{entry.method}</span>
                      <span className="truncate">{entry.operation.summary ?? entry.path}</span>
                    </a>
                  ))}
                </div>
              ))}
              {webhooks.length > 0 && (
                <a href="#webhooks" className="block font-medium hover:text-primary">
                  Webhooks to systems
                </a>
              )}
            </nav>
          </aside>
          <div className="min-w-0 space-y-8">
            <section id="overview" className="scroll-mt-24 space-y-4 rounded-lg border bg-card p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{spec.info.title}</h2>
                <span className="text-xs text-muted-foreground">Version {spec.info.version}</span>
              </div>
              {spec.servers?.map((server) => (
                <p key={server.url} className="text-sm">
                  Base URL{" "}
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{server.url}</code>
                </p>
              ))}
              {spec.info.description && <Markdown text={spec.info.description} />}
              {spec.components?.securitySchemes && (
                <div className="space-y-2">
                  <h3 className="pt-2 text-base font-semibold">Credentials</h3>
                  {Object.entries(spec.components.securitySchemes).map(([name, scheme]) => (
                    <p key={name} className="text-sm">
                      <strong>{schemeLabels[name] ?? name}.</strong>{" "}
                      {scheme.description && inline(scheme.description)}
                    </p>
                  ))}
                </div>
              )}
            </section>
            {groups.map((group) => (
              <section
                key={group.name}
                id={`tag-${group.name.replace(/\W/g, "-")}`}
                className="scroll-mt-24 space-y-3"
              >
                <div className="border-b pb-2">
                  <h2 className="text-lg font-semibold">{group.name}</h2>
                  {group.description && (
                    <p className="text-sm text-muted-foreground">{group.description}</p>
                  )}
                </div>
                {group.entries.map((entry) => (
                  <OperationCard key={entry.id} entry={entry} spec={spec} />
                ))}
              </section>
            ))}
            {!groups.length && (
              <p className="text-sm text-muted-foreground">No endpoints match "{search}".</p>
            )}
            {webhooks.length > 0 && (
              <section id="webhooks" className="scroll-mt-24 space-y-3">
                <div className="border-b pb-2">
                  <h2 className="text-lg font-semibold">Webhooks to systems</h2>
                  <p className="text-sm text-muted-foreground">
                    What Amsol Pay sends to each system's callback URL. See the overview for how to
                    verify the signature.
                  </p>
                </div>
                {webhooks.map((entry) => (
                  <OperationCard
                    key={entry.id}
                    entry={{ ...entry, path: "POST to the system's callback_url" }}
                    spec={spec}
                    webhook
                  />
                ))}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
