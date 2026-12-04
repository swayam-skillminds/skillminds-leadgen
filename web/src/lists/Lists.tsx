// Lists (UI-5 §4): suppression lists and erasure requests, each with its counts and the saved
// searches that use it. A list opens as a searchable entries table; files import after a
// preview (detected columns and counts); erasure is a dry run, then one "Erase N" button.
// The API matches, counts and erases; the browser only sends what was typed or chosen.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Button, Label, Radio, RadioGroup } from "react-aria-components";
import { type EntryKind, type ListSearch } from "./search";
import { api, unwrap, type Schemas } from "../api/client";
import { accentStyle, type Accent } from "../grid/accents";
import { formatDateTime } from "../lib/format";
import { springs, stagger } from "../motion/tokens";
import { buttonClass } from "../ui/buttons";
import { EmptyState, ModalShell, Panel, Pill, plural, Problem, SegmentButtons, Skeleton, TextInput } from "../ui/kit";
import { Container, PageTitle } from "../ui/Page";
import { closeToast, showToast } from "../ui/toast";

type List = Schemas["SuppressionListOut"];
type EntriesResult = Schemas["EntriesResult"];
type Kind = EntryKind;

const KIND_WORDS: Record<Kind, [string, string]> = {
  name: ["name", "names"],
  domain: ["website", "websites"],
  phone: ["phone", "phones"],
};
const ACCENTS: Accent[] = ["sky", "mint", "sunflower", "tangerine"];
const ENTRY_PAGE = 50;

export const listsQuery = {
  queryKey: ["suppression-lists"],
  queryFn: () =>
    unwrap(
      api.GET("/api/v1/suppression-lists", {
        params: { query: { limit: 500 } },
      }),
    ),
};

const listQuery = (listId: number) => ({
  queryKey: ["suppression-lists", listId],
  queryFn: () =>
    unwrap(
      api.GET("/api/v1/suppression-lists/{list_id}", {
        params: { path: { list_id: listId } },
      }),
    ),
});

function kindsLine(list: List): string {
  const parts = (Object.keys(KIND_WORDS) as Kind[])
    .map((kind) => [kind, list.kinds?.[kind] ?? 0] as const)
    .filter(([, n]) => n > 0)
    .map(([kind, n]) => plural(n, ...KIND_WORDS[kind]));
  return parts.length ? parts.join(", ") : "Empty";
}

const radio =
  "press group flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-rule bg-surface px-3 py-2.5 data-[selected]:border-navy data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy";
const dot =
  "mt-1 grid size-4 shrink-0 place-items-center rounded-pill border-2 border-rule-strong group-data-[selected]:border-navy after:size-2 after:rounded-pill group-data-[selected]:after:bg-navy";

function ModeChoice({ value, onChange }: { value: "exclude" | "flag"; onChange: (mode: "exclude" | "flag") => void }) {
  return (
    <RadioGroup value={value} onChange={(next) => onChange(next as "exclude" | "flag")} className="grid gap-2">
      <Label className="font-semibold">What it does to a match</Label>
      <Radio value="exclude" className={radio}>
        <span className={dot} aria-hidden="true" />
        <span className="grid">
          <span className="font-semibold">Leave it out</span>
          <span className="text-sm text-ink-2">Workbooks, CSVs and Sheets skip matching businesses.</span>
        </span>
      </Radio>
      <Radio value="flag" className={radio}>
        <span className={dot} aria-hidden="true" />
        <span className="grid">
          <span className="font-semibold">Flag it</span>
          <span className="text-sm text-ink-2">They stay, marked with the list’s name in a Suppressed column.</span>
        </span>
      </Radio>
    </RadioGroup>
  );
}

function NewListDialog({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [mode, setMode] = useState<"exclude" | "flag">("exclude");
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/suppression-lists", {
          body: { name: name.trim(), mode, entries: [] },
        }),
      ),
    onSuccess: (list) => {
      void queryClient.invalidateQueries({ queryKey: ["suppression-lists"] });
      onOpenChange(false);
      void navigate({
        to: "/lists/$listId",
        params: { listId: String(list.id) },
      });
    },
  });
  return (
    <ModalShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Start a list"
      lead="Existing customers, competitors, anyone you never want in a workbook."
      testId="new-list-dialog"
    >
      <TextInput label="Name" value={name} onChange={setName} isRequired placeholder="Existing customers" />
      <ModeChoice value={mode} onChange={setMode} />
      {create.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t start it: {create.error.message}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button slot="close" className={buttonClass("secondary")}>
          Cancel
        </Button>
        <Button className={buttonClass("primary")} isDisabled={!name.trim() || create.isPending} onPress={() => create.mutate()}>
          {create.isPending ? "Starting…" : "Start the list"}
        </Button>
      </div>
    </ModalShell>
  );
}

/** Which searches a list reaches, in words. */
function UsedBy({ list }: { list: List }) {
  if (list.applies_everywhere) return <p className="text-sm">Every search’s exports skip these, whatever the search says.</p>;
  if (!list.used_by?.length) return <p className="text-sm text-ink-2">No saved search uses it yet. Add it under a search’s Filters to make it count.</p>;
  return (
    <p className="text-sm">
      Used by {list.used_by.length === 1 ? "" : `${list.used_by.length} searches: `}
      {list.used_by.map((s, i) => (
        <span key={s.id}>
          {i ? ", " : ""}
          <span className="font-semibold">{s.name}</span>
        </span>
      ))}
    </p>
  );
}

function ListCard({ list, index }: { list: List; index: number }) {
  const reduce = useReducedMotion();
  const erasure = list.applies_everywhere;
  return (
    <motion.li
      className="relative flex flex-col gap-3 overflow-hidden rounded-lg border-2 border-rule bg-surface p-5 pt-6 shadow-sm transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
      style={accentStyle(erasure ? "tangerine" : ACCENTS[list.id % ACCENTS.length])}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springs.gentle, delay: index * stagger(6) }}
      data-testid="list-card"
      data-list={list.name}
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-accent" />
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-lg font-bold [overflow-wrap:anywhere]">
          <Link
            to="/lists/$listId"
            params={{ listId: String(list.id) }}
            className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-navy"
          >
            {list.name}
          </Link>
        </h3>
        {erasure ? <Pill tone="bad">Erased</Pill> : list.mode === "flag" ? <Pill tone="info">Flags</Pill> : <Pill tone="warn">Leaves out</Pill>}
      </div>
      <p className="font-display text-3xl font-extrabold tabular">
        {list.entries}
        <span className="ml-2 font-sans text-base font-semibold text-ink-2">{list.entries === 1 ? "entry" : "entries"}</span>
      </p>
      <p className="text-sm text-ink-2">{kindsLine(list)}</p>
      <UsedBy list={list} />
    </motion.li>
  );
}

type EraseTarget = { kind: "domain" | "phone"; value: string };

/** Erasure (UI-5 §4): a dry run first, then one "Erase N organisations" button. */
export function ErasePanel() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"domain" | "phone">("domain");
  const [value, setValue] = useState("");
  const [checked, setChecked] = useState<{
    target: EraseTarget;
    result: Schemas["EraseResult"];
  } | null>(null);
  const body = (target: EraseTarget, dry_run: boolean) => ({
    [target.kind]: target.value,
    dry_run,
    suppress: true,
  });
  const check = useMutation({
    mutationFn: (target: EraseTarget) => unwrap(api.POST("/api/v1/organizations/erase", { body: body(target, true) })).then((result) => ({ target, result })),
    onSuccess: setChecked,
  });
  const erase = useMutation({
    mutationFn: (target: EraseTarget) => unwrap(api.POST("/api/v1/organizations/erase", { body: body(target, false) })),
    onSuccess: (result) => {
      setChecked(null);
      setValue("");
      void queryClient.invalidateQueries();
      showToast({
        title: result.count ? `Erased ${plural(result.count, "organisation", "organisations")}` : "Added to Erasure requests",
        description: result.suppression_list ? `On ${result.suppression_list}: no future export keeps it.` : undefined,
        tone: "success",
      });
    },
  });
  const current = checked && checked.target.kind === kind && checked.target.value === value.trim() ? checked.result : null;
  return (
    <Panel
      id="erase"
      testId="erase-panel"
      title="Erase a business"
      lead="For a data-subject request: removes every organisation holding this website or phone from every project, and keeps it out of future exports."
    >
      <div className="grid gap-4 md:grid-cols-[auto_1fr_auto] md:items-end">
        <SegmentButtons
          label="Erase by"
          selected={kind}
          onSelect={setKind}
          items={[
            { id: "domain", label: "Website" },
            { id: "phone", label: "Phone" },
          ]}
        />
        <TextInput
          label={kind === "domain" ? "Website or email domain" : "Phone, with its country code"}
          value={value}
          onChange={setValue}
          placeholder={kind === "domain" ? "example-business.in" : "+91 98200 00000"}
          inputMode={kind === "phone" ? "text" : "url"}
        />
        <Button className={buttonClass("secondary")} isDisabled={!value.trim() || check.isPending} onPress={() => check.mutate({ kind, value: value.trim() })}>
          {check.isPending ? "Checking…" : "Check first"}
        </Button>
      </div>
      {check.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          {check.error.message}
        </p>
      ) : null}
      <div aria-live="polite">
        {current && checked ? (
          <div className="grid gap-3 rounded-lg border-2 border-ink bg-tangerine-soft p-4 text-ink" data-testid="erase-result">
            <p className="font-semibold">
              {current.count
                ? `${plural(current.count, "organisation holds", "organisations hold")} ${checked.target.value}.`
                : `Nothing in your projects holds ${checked.target.value}.`}
            </p>
            {current.count ? (
              <ul className="grid gap-0.5 text-sm">
                {(current.erased as { id: number; name: string }[]).slice(0, 10).map((org) => (
                  <li key={org.id}>{org.name}</li>
                ))}
                {current.count > 10 ? <li>and {current.count - 10} more</li> : null}
              </ul>
            ) : (
              <p className="text-sm">You can still put it on Erasure requests, so no future search keeps it.</p>
            )}
            <div>
              <Button className={buttonClass("primary")} isDisabled={erase.isPending} onPress={() => erase.mutate(checked.target)}>
                {erase.isPending ? "Erasing…" : current.count ? `Erase ${plural(current.count, "organisation", "organisations")}` : "Add to Erasure requests"}
              </Button>
            </div>
            {erase.isError ? (
              <p role="alert" className="font-semibold">
                Couldn’t erase: {erase.error.message}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

export function ListsPage() {
  const lists = useQuery(listsQuery);
  const [creating, setCreating] = useState(false);
  const items = lists.data?.items ?? [];
  const ordered = [...items.filter((l) => l.applies_everywhere), ...items.filter((l) => !l.applies_everywhere)];
  return (
    <Container className="grid gap-8 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle lead="Businesses to leave out of, or flag in, your workbooks. A list counts for the searches that name it under Filters.">Lists</PageTitle>
        <Button className={buttonClass("primary", "lg", "mb-8")} onPress={() => setCreating(true)}>
          New list
        </Button>
      </div>
      {lists.isPending ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-48" label="Loading your lists" />
          ))}
        </div>
      ) : lists.isError ? (
        <Problem title="Couldn’t load your lists." error={lists.error} onRetry={() => void lists.refetch()} />
      ) : ordered.length ? (
        <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Your lists">
          {ordered.map((list, i) => (
            <ListCard key={list.id} list={list} index={i} />
          ))}
        </ul>
      ) : (
        <EmptyState
          title="No lists yet"
          action={
            <Button className={buttonClass("primary")} onPress={() => setCreating(true)}>
              Start a list
            </Button>
          }
        >
          Keep existing customers or competitors out of every workbook. Import them from a spreadsheet, or add them one at a time.
        </EmptyState>
      )}
      <ErasePanel />
      {creating ? <NewListDialog isOpen onOpenChange={setCreating} /> : null}
    </Container>
  );
}

async function importFile(listId: number, file: File, dryRun: boolean): Promise<EntriesResult> {
  const form = new FormData();
  form.append("file", file);
  return unwrap(
    api.POST("/api/v1/suppression-lists/{list_id}/import", {
      params: { path: { list_id: listId }, query: { dry_run: dryRun } },
      body: form as never,
      bodySerializer: (body: unknown) => body as FormData,
    }),
  );
}

/** Import (UI-5 §4): pick a file, see what it holds, then import it. */
function ImportDialog({ list, isOpen, onOpenChange }: { list: List; isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const preview = useMutation({
    mutationFn: (chosen: File) => importFile(list.id, chosen, true),
  });
  const run = useMutation({
    mutationFn: () => importFile(list.id, file as File, false),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["suppression-lists"] });
      void queryClient.invalidateQueries({ queryKey: ["records"] });
      onOpenChange(false);
      showToast({
        title: `Imported ${plural(result.added, "entry", "entries")}`,
        description: result.skipped ? `${result.skipped} skipped (already on the list, or nothing usable).` : undefined,
        tone: "success",
      });
    },
  });
  const data = preview.data;
  const counts = (data?.counts ?? {}) as Record<Kind, number>;
  return (
    <ModalShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      wide
      title={`Import into ${list.name}`}
      lead="A CSV or XLSX. Columns headed name, domain (or website) and phone are read as such; without a header, each value is sorted on its own."
      testId="import-dialog"
    >
      <label
        className={buttonClass(
          "secondary",
          "md",
          "w-fit cursor-pointer has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy",
        )}
      >
        {file ? "Pick another file" : "Pick a file"}
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          data-testid="import-file"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (!chosen) return;
            setFile(chosen);
            preview.mutate(chosen);
          }}
        />
      </label>
      <div aria-live="polite" className="grid gap-4">
        {preview.isPending ? <Skeleton className="h-32" label="Reading the file" /> : null}
        {preview.isError ? (
          <p role="alert" className="font-semibold text-tangerine-deep">
            Couldn’t read {file?.name}: {preview.error.message}
          </p>
        ) : null}
        {data ? (
          <div className="grid gap-4" data-testid="import-preview">
            <p>
              <span className="font-semibold">{file?.name}</span>: {plural(data.read ?? 0, "row", "rows")}.
            </p>
            {data.by_header ? (
              <div>
                <p className="font-semibold">Columns it found</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {(
                    data.columns as {
                      index: number;
                      header: string;
                      kind: Kind | null;
                    }[]
                  ).map((col) => (
                    <li key={col.index}>
                      <Pill tone={col.kind ? "good" : "neutral"}>
                        {col.header || `Column ${col.index + 1}`}: {col.kind ? `read as ${KIND_WORDS[col.kind][0]}` : "not read"}
                      </Pill>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-ink-2">No header row: each value is sorted into names, websites and phones on its own.</p>
            )}
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(Object.keys(KIND_WORDS) as Kind[]).map((kind) => (
                <div key={kind} className="rounded-md bg-paper-2 p-3">
                  <dt className="text-sm text-ink-2">New {KIND_WORDS[kind][1]}</dt>
                  <dd className="font-display text-2xl font-extrabold tabular">{counts[kind] ?? 0}</dd>
                </div>
              ))}
              <div className="rounded-md bg-paper-2 p-3">
                <dt className="text-sm text-ink-2">Already on it</dt>
                <dd className="font-display text-2xl font-extrabold tabular">{data.duplicates ?? 0}</dd>
              </div>
            </dl>
            {data.unclassified_count ? (
              <details className="rounded-md bg-sunflower-soft p-3 text-ink">
                <summary className="cursor-pointer font-semibold">{plural(data.unclassified_count, "row has", "rows have")} nothing usable</summary>
                <ul className="mt-2 grid gap-1 text-sm">
                  {(
                    data.unclassified as {
                      row: number;
                      values: string[];
                      reason: string;
                    }[]
                  ).map((row) => (
                    <li key={row.row}>
                      Row {row.row}: {row.values.join(", ")} ({row.reason})
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>
      {run.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t import: {run.error.message}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button slot="close" className={buttonClass("secondary")}>
          Cancel
        </Button>
        <Button className={buttonClass("primary")} isDisabled={!data || !data.added || run.isPending} onPress={() => run.mutate()}>
          {run.isPending ? "Importing…" : data ? `Import ${plural(data.added, "entry", "entries")}` : "Import"}
        </Button>
      </div>
    </ModalShell>
  );
}

export function ListPage({ listId, search, onSearch }: { listId: number; search: ListSearch; onSearch: (next: ListSearch) => void }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const list = useQuery(listQuery(listId));
  const page = search.page ?? 0;
  const entries = useQuery({
    queryKey: ["suppression-lists", listId, "entries", search],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/suppression-lists/{list_id}/entries", {
          params: {
            path: { list_id: listId },
            query: {
              q: search.q,
              kind: search.kind,
              limit: ENTRY_PAGE,
              offset: page * ENTRY_PAGE,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });
  const [importing, setImporting] = useState(false);
  const [adding, setAdding] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [newName, setNewName] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["suppression-lists"] });
  const add = useMutation({
    mutationFn: (value: string) =>
      unwrap(
        api.POST("/api/v1/suppression-lists/{list_id}/entries", {
          params: { path: { list_id: listId } },
          body: { entries: [{ value }] },
        }),
      ),
    onSuccess: (result) => {
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ["records"] });
      setAdding("");
      const entry = result.entries?.[0];
      showToast(
        result.added && entry
          ? {
              title: "Added",
              description: `${entry.value}, read as a ${KIND_WORDS[entry.kind as Kind]?.[0] ?? entry.kind}.`,
              tone: "success",
            }
          : { title: "Already on the list" },
      );
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t add it",
        description: error.message,
        tone: "error",
      }),
  });
  const removeEntry = useMutation({
    mutationFn: (entry: Schemas["SuppressionEntryOut"]) =>
      unwrap(
        api.DELETE("/api/v1/suppression-lists/{list_id}/entries/{entry_id}", {
          params: { path: { list_id: listId, entry_id: entry.id } },
        }),
      ).then(() => entry),
    onSuccess: (entry) => {
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ["records"] });
      const key = showToast({
        title: "Removed",
        description: entry.value,
        action: {
          label: "Undo",
          onAction: () => {
            closeToast(key);
            void unwrap(
              api.POST("/api/v1/suppression-lists/{list_id}/entries", {
                params: { path: { list_id: listId } },
                body: { entries: [{ kind: entry.kind as Kind, value: entry.value }] },
              }),
            ).then(refresh);
          },
        },
      });
      window.setTimeout(() => closeToast(key), 10_000);
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t remove it",
        description: error.message,
        tone: "error",
      }),
  });
  const update = useMutation({
    mutationFn: (patch: { name?: string; mode?: "exclude" | "flag" }) =>
      unwrap(
        api.PATCH("/api/v1/suppression-lists/{list_id}", {
          params: { path: { list_id: listId } },
          body: patch,
        }),
      ),
    onSuccess: () => {
      void refresh();
      setRenaming(false);
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t change it",
        description: error.message,
        tone: "error",
      }),
  });
  const drop = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/suppression-lists/{list_id}", {
          params: { path: { list_id: listId } },
        }),
      ),
    onSuccess: () => {
      void refresh();
      showToast({ title: "List deleted" });
      void navigate({ to: "/lists" });
    },
  });

  if (list.isError) {
    return (
      <Container className="grid gap-4 py-12">
        <Problem title="Couldn’t open this list." error={list.error} onRetry={() => void list.refetch()} />
        <Link to="/lists" className={buttonClass("quiet")}>
          Every list
        </Link>
      </Container>
    );
  }
  if (list.isPending) {
    return (
      <Container className="grid gap-6 py-12">
        <Skeleton className="h-16 w-2/3" label="Loading the list" />
        <Skeleton className="h-80" label="Loading the entries" />
      </Container>
    );
  }
  const data = list.data;
  const erasure = data.applies_everywhere;
  const total = entries.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / ENTRY_PAGE));
  return (
    <Container className="grid gap-8 py-10">
      <header className="grid gap-3">
        <nav aria-label="Breadcrumbs" className="text-sm">
          <Link to="/lists" className="inline-flex min-h-6 items-center font-semibold text-ink-2 underline decoration-2 underline-offset-4">
            Lists
          </Link>
        </nav>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] leading-[1.02] font-extrabold tracking-[-0.015em] [overflow-wrap:anywhere]">
              {data.name}
            </h1>
            <p className="mt-2 text-lg text-ink-2">
              {plural(data.entries, "entry", "entries")}
              {data.entries ? `: ${kindsLine(data).toLowerCase()}` : ""}
            </p>
          </div>
          {erasure ? null : (
            <div className="flex flex-wrap gap-2">
              <Button className={buttonClass("primary")} onPress={() => setImporting(true)}>
                Import a file
              </Button>
              <Button
                className={buttonClass("secondary")}
                onPress={() => {
                  setNewName(data.name);
                  setRenaming(true);
                }}
              >
                Rename
              </Button>
              <Button className={buttonClass("quiet")} onPress={() => setDeleting(true)}>
                Delete the list
              </Button>
            </div>
          )}
        </div>
        <UsedBy list={data} />
        {erasure ? (
          <p className="max-w-[64ch] rounded-md bg-tangerine-soft p-3 text-ink">
            Businesses erased on request. Every export skips them, so no future search brings them back. Erase another from the Lists page.
          </p>
        ) : (
          <div className="max-w-xl">
            <ModeChoice value={data.mode} onChange={(mode) => update.mutate({ mode })} />
          </div>
        )}
      </header>

      <Panel title="Entries" id="entries" testId="entries">
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <TextInput
            label="Find an entry"
            value={search.q ?? ""}
            onChange={(q) => onSearch({ ...search, q: q || undefined, page: undefined })}
            placeholder="Part of a name, website or phone"
          />
          <SegmentButtons
            label="Show"
            selected={search.kind ?? "all"}
            onSelect={(kind) =>
              onSearch({
                ...search,
                kind: kind === "all" ? undefined : (kind as Kind),
                page: undefined,
              })
            }
            items={[
              { id: "all", label: "All", count: data.entries },
              { id: "name", label: "Names", count: data.kinds?.name ?? 0 },
              {
                id: "domain",
                label: "Websites",
                count: data.kinds?.domain ?? 0,
              },
              { id: "phone", label: "Phones", count: data.kinds?.phone ?? 0 },
            ]}
          />
        </div>
        {erasure ? null : (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (adding.trim()) add.mutate(adding.trim());
            }}
          >
            <TextInput
              className="min-w-[16rem] flex-1"
              label="Add one"
              description="A name, a website or a phone: the kind is worked out from the value."
              value={adding}
              onChange={setAdding}
            />
            <Button type="submit" className={buttonClass("secondary")} isDisabled={!adding.trim() || add.isPending}>
              {add.isPending ? "Adding…" : "Add"}
            </Button>
          </form>
        )}
        {entries.isPending ? (
          <Skeleton className="h-64" label="Loading the entries" />
        ) : entries.isError ? (
          <Problem title="Couldn’t load the entries." error={entries.error} onRetry={() => void entries.refetch()} />
        ) : entries.data.items.length ? (
          <div className="overflow-x-auto rounded-lg border-2 border-rule" tabIndex={0} role="region" aria-label="Entries table">
            <table className="w-full border-collapse text-[0.9375rem]">
              <caption className="sr-only">
                Entries on {data.name}, {total} {search.q || search.kind ? "matching" : "in all"}
              </caption>
              <thead>
                <tr className="border-b-2 border-rule bg-paper-2 text-left">
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Value
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Kind
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Added
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.data.items.map((entry) => (
                  <tr key={entry.id} className="border-b border-rule last:border-b-0" data-testid="entry">
                    <th scope="row" className="px-4 py-2 text-left font-mono font-normal [overflow-wrap:anywhere]">
                      {entry.value}
                    </th>
                    <td className="px-4 py-2">{KIND_WORDS[entry.kind as Kind]?.[0] ?? entry.kind}</td>
                    <td className="px-4 py-2 text-ink-2">
                      <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
                    </td>
                    <td className="px-4 py-1 text-right">
                      {erasure ? null : (
                        <Button className={buttonClass("quiet")} aria-label={`Remove ${entry.value}`} onPress={() => removeEntry.mutate(entry)}>
                          Remove
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-2">{search.q || search.kind ? "Nothing on this list matches." : "This list is empty. Import a file or add one above."}</p>
        )}
        {pages > 1 ? (
          <nav aria-label="Entry pages" className="flex items-center justify-between gap-3">
            <Button className={buttonClass("secondary")} isDisabled={page === 0} onPress={() => onSearch({ ...search, page: page - 1 || undefined })}>
              Previous
            </Button>
            <span className="text-sm text-ink-2">
              Page {page + 1} of {pages}
            </span>
            <Button className={buttonClass("secondary")} isDisabled={page + 1 >= pages} onPress={() => onSearch({ ...search, page: page + 1 })}>
              Next
            </Button>
          </nav>
        ) : null}
      </Panel>

      {importing ? <ImportDialog list={data} isOpen onOpenChange={setImporting} /> : null}
      <ModalShell
        isOpen={renaming}
        onOpenChange={setRenaming}
        title="Rename the list"
        lead="Searches name lists under Filters: rename it there too, or they stop using it."
      >
        <TextInput label="Name" value={newName} onChange={setNewName} isRequired />
        <div className="flex flex-wrap justify-end gap-3">
          <Button slot="close" className={buttonClass("secondary")}>
            Cancel
          </Button>
          <Button className={buttonClass("primary")} isDisabled={!newName.trim() || update.isPending} onPress={() => update.mutate({ name: newName.trim() })}>
            Rename
          </Button>
        </div>
      </ModalShell>
      <ModalShell
        isOpen={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${data.name}?`}
        lead={`Its ${plural(data.entries, "entry goes", "entries go")} with it, and searches that name it keep businesses it would have left out.`}
      >
        {drop.isError ? (
          <p role="alert" className="font-semibold text-tangerine-deep">
            {drop.error.message}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button slot="close" className={buttonClass("secondary")}>
            Keep it
          </Button>
          <Button className={buttonClass("primary")} isDisabled={drop.isPending} onPress={() => drop.mutate()}>
            Delete the list
          </Button>
        </div>
      </ModalShell>
    </Container>
  );
}
