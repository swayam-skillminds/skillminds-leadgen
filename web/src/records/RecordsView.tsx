// Every find in a search (or a project), as the workbook has them (UI-4 §3, §4, §5): the
// comparison bar (counts that filter), the filters, the table, its pages and the find drawer.
// Every filter, the sort, the page, the comparison and the open find live in the URL.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Input, Label, ListBox, ListBoxItem, Popover, SearchField, Select, SelectValue } from "react-aria-components";
import { leadTypesQuery } from "../api/queries";
import type { Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { formatDate, MIDPOINT, numberFormatter } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { OrgDrawer, type Stepper } from "./OrgDrawer";
import { diffQuery, organizationQuery, PAGE_SIZE, projectRunsQuery, recordsQuery, type RecordsFilter, type RecordsSource } from "./queries";
import { RecordsTable } from "./RecordsTable";
import { LargeScreenNote } from "../ui/kit";
import type { ChangeFilter, HasFilter, RecordsSearch } from "./search";
import { CHANGE_FILL, CHANGE_WORDS } from "./words";

type RecordsPage = Schemas["RecordsPage"];
type DiffItem = Schemas["DiffItem"];

/** Lead-type and signal titles from the catalog (falls back to the key in words). */
function useCatalogWords() {
  const leadTypes = useQuery(leadTypesQuery);
  return useMemo(() => {
    const titles = new Map<string, string>();
    const signals = new Map<string, string>();
    for (const leadType of leadTypes.data ?? []) {
      titles.set(leadType.key, leadType.title);
      for (const spec of leadType.signals as { type: string; title: string }[]) signals.set(`${leadType.key}:${spec.type}`, spec.title);
    }
    const words = (key: string) => key.replaceAll("_", " ");
    return {
      leadTypeTitle: (key: string) => titles.get(key) ?? words(key),
      signalTitle: (leadType: string, type: string) => signals.get(`${leadType}:${type}`) ?? words(type),
    };
  }, [leadTypes.data]);
}

const chip = (active: boolean) =>
  `press inline-flex min-h-11 items-center gap-2 rounded-pill border-2 px-4 text-[0.9375rem] font-semibold ${active ? "border-navy bg-navy text-on-navy" : "border-rule bg-surface hover:border-ink"}`;

/** A page in the URL is 1-based and absent for the first. */
const urlPage = (index: number) => (index > 0 ? index + 1 : undefined);

function Pager({ offset, total, onPage, label }: { offset: number; total: number; onPage: (index: number) => void; label: string }) {
  if (total <= PAGE_SIZE) return null;
  const index = Math.floor(offset / PAGE_SIZE);
  return (
    <nav aria-label={`${label}: pages`} className="flex flex-wrap items-center gap-3">
      <Button className={buttonClass("secondary")} isDisabled={index === 0} onPress={() => onPage(index - 1)}>
        Previous
      </Button>
      <p className="text-sm text-ink-2 tabular">
        {offset + 1} to {Math.min(total, offset + PAGE_SIZE)} of {total}
      </p>
      <Button className={buttonClass("secondary")} isDisabled={offset + PAGE_SIZE >= total} onPress={() => onPage(index + 1)}>
        Next
      </Button>
    </nav>
  );
}

function Problem({ title, error, onRetry }: { title: string; error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-ink bg-tangerine-soft p-5">
      <Pip state="oops" size={64} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="[overflow-wrap:anywhere]">{error.message}</p>
      </div>
      <Button className={buttonClass("secondary")} onPress={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function Skeleton() {
  return (
    <div role="status" className="grid gap-2 rounded-lg border-2 border-rule bg-surface p-3" aria-busy="true" aria-label="Loading the finds">
      <span className="h-9 rounded-md bg-paper-2" />
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="h-11 animate-pulse rounded-md bg-paper-2" style={{ opacity: 1 - i * 0.09 }} />
      ))}
    </div>
  );
}

function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-rule-strong bg-surface px-6 py-12 text-center" data-testid="records-empty">
      <Pip state="idle" size={110} />
      {children}
      {action}
    </div>
  );
}

/** The comparison (UI-4 §4): against which search, and the counts that filter the table. */
function Compare({
  runId,
  projectId,
  against,
  defaultAgainst,
  counts,
  gone,
  change,
  onAgainst,
  onChange,
  format,
}: {
  runId: number;
  projectId: number;
  against: number | undefined;
  defaultAgainst: number | null | undefined;
  counts: { [change: string]: number } | undefined;
  gone: number | undefined;
  change: ChangeFilter | undefined;
  onAgainst: (against: number | undefined) => void;
  onChange: (change: ChangeFilter | undefined) => void;
  format: (n: number) => string;
}) {
  const runs = useQuery(projectRunsQuery(projectId, "completed"));
  const earlier = (runs.data?.items ?? []).filter((run) => run.id < runId);
  const current = against ?? defaultAgainst ?? undefined;
  const all = counts ? (counts.new ?? 0) + (counts.updated ?? 0) + (counts.unchanged ?? 0) : undefined;
  const count = (value: number | undefined) => (value === undefined ? "" : format(value));
  return (
    <section aria-labelledby="compare-title" className="grid gap-4 rounded-xl border-2 border-ink bg-surface p-5 shadow-sm" data-testid="compare">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h2 id="compare-title" className="font-display text-xl font-extrabold">
            {current ? "What changed" : "What this search found"}
          </h2>
          <p className="max-w-[60ch] text-ink-2">
            {current
              ? "Each find counts as new, updated (it gained something, such as a new signal) or found again, since the search you compare with ended."
              : earlier.length
                ? "Pick an earlier search to compare with."
                : "This is the project’s first finished search, so there’s nothing to compare with yet. Counts say what this search did."}
          </p>
        </div>
        {earlier.length ? (
          <Select
            selectedKey={current ? String(current) : null}
            onSelectionChange={(key) => onAgainst(key == null || Number(key) === defaultAgainst ? undefined : Number(key))}
            className="grid gap-1"
          >
            <Label className="text-sm font-semibold">Compared with</Label>
            <Button className="press inline-flex min-h-11 min-w-[16rem] items-center justify-between gap-3 rounded-pill border-2 border-ink bg-surface px-4 font-semibold" data-testid="against-picker">
              <SelectValue>{({ selectedText }) => selectedText || "Choose a search"}</SelectValue>
              <span aria-hidden="true">▾</span>
            </Button>
            <Popover className="fb-popover min-w-[--trigger-width] rounded-lg border-2 border-ink bg-surface p-1 shadow-lift">
              <ListBox className="max-h-72 overflow-y-auto outline-none">
                {earlier.map((run) => (
                  <ListBoxItem
                    key={run.id}
                    id={String(run.id)}
                    textValue={`Search ${run.id}, ${formatDate(run.finished_at ?? run.created_at)}`}
                    className="cursor-pointer rounded-md px-3 py-2 outline-none data-[focused]:bg-paper-2 data-[selected]:font-semibold"
                  >
                    Search {run.id}, {formatDate(run.finished_at ?? run.created_at)}
                    {run.id === defaultAgainst ? <span className="text-ink-2"> (the one before)</span> : null}
                  </ListBoxItem>
                ))}
              </ListBox>
            </Popover>
          </Select>
        ) : null}
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        <button type="button" className={chip(change === undefined)} aria-pressed={change === undefined} onClick={() => onChange(undefined)}>
          Everything <span className="tabular font-normal">{count(all)}</span>
        </button>
        {(["new", "updated", "unchanged"] as const).map((key) => (
          <button key={key} type="button" className={chip(change === key)} aria-pressed={change === key} onClick={() => onChange(change === key ? undefined : key)} title={`Precise term: ${CHANGE_WORDS[key].term}`}>
            <span className={`size-2.5 rounded-pill border border-ink ${CHANGE_FILL[key]}`} aria-hidden="true" />
            {CHANGE_WORDS[key].label} <span className="tabular font-normal">{count(counts?.[key])}</span>
          </button>
        ))}
        {current ? (
          <button type="button" className={chip(change === "gone")} aria-pressed={change === "gone"} onClick={() => onChange(change === "gone" ? undefined : "gone")} title="In the search you compare with, not found by this one">
            <span className={`size-2.5 rounded-pill border border-ink ${CHANGE_FILL.gone}`} aria-hidden="true" />
            Gone <span className="tabular font-normal">{count(gone)}</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}

/** Gone since the other search: the diff's only_in_against. No score: they aren't in this
 * search's workbook. */
function GoneList({
  items,
  total,
  offset,
  onOpen,
  selected,
  onPage,
  against,
}: {
  items: DiffItem[];
  total: number;
  offset: number;
  onOpen: (id: number) => void;
  selected: number | undefined;
  onPage: (index: number) => void;
  against: number | undefined;
}) {
  if (!total) {
    return (
      <Empty>
        <h3 className="font-display text-2xl font-bold">Nothing went missing</h3>
        <p className="max-w-[48ch] text-ink-2">Every find of search {against} turned up again in this one.</p>
      </Empty>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="text-ink-2">These were in search {against} but this search didn’t find them. They stay in the project; they just aren’t in this search’s workbook.</p>
      <ul className="grid gap-2 sm:grid-cols-2" data-testid="gone-list">
        {items.map((item) => (
          <li key={item.organization_id}>
            <button
              type="button"
              onClick={() => onOpen(item.organization_id)}
              className={`press grid w-full gap-0.5 rounded-md border-2 p-3 text-left hover:border-ink ${selected === item.organization_id ? "border-navy bg-sky-soft" : "border-rule bg-surface"}`}
            >
              <span className="font-semibold [overflow-wrap:anywhere]">{item.name}</span>
              <span className="text-sm text-ink-2">{[item.category, item.locality].filter(Boolean).join(MIDPOINT) || "–"}</span>
            </button>
          </li>
        ))}
      </ul>
      <Pager offset={offset} total={total} onPage={onPage} label="Gone finds" />
    </div>
  );
}

function Filters({ search, leadTypes, leadTypeTitle, onSearch }: { search: RecordsSearch; leadTypes: string[]; leadTypeTitle: (key: string) => string; onSearch: (patch: Partial<RecordsSearch>) => void }) {
  const [q, setQ] = useState(search.q ?? "");
  const [synced, setSynced] = useState(search.q);
  if (synced !== search.q) {
    // The URL changed from outside (back button, "Clear filters"): follow it.
    setSynced(search.q);
    setQ(search.q ?? "");
  }
  useEffect(() => {
    if ((q.trim() || undefined) === search.q) return;
    const timer = window.setTimeout(() => onSearch({ q: q.trim() || undefined, page: undefined, org: undefined }), 300);
    return () => window.clearTimeout(timer);
  }, [q, search.q, onSearch]);
  const has = new Set(search.has ?? []);
  const toggle = (value: HasFilter) => {
    const next = new Set(has);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onSearch({ has: next.size ? (["phone", "email", "website"] as const).filter((v) => next.has(v)) : undefined, page: undefined, org: undefined });
  };
  const filtered = Boolean(search.q || search.has?.length || search.type);
  return (
    <div className="flex flex-wrap items-end gap-3" data-testid="records-filters">
      <SearchField value={q} onChange={setQ} className="grid min-w-[16rem] flex-1 gap-1 sm:max-w-[22rem]">
        <Label className="text-sm font-semibold">Find by name</Label>
        <Input placeholder="Type a name…" className="min-h-11 rounded-pill border-2 border-rule-strong bg-surface px-4 data-[focused]:border-navy [&::-webkit-search-cancel-button]:hidden" />
      </SearchField>
      <div role="group" aria-labelledby="has-label" className="grid gap-1">
        <span id="has-label" className="text-sm font-semibold">
          Only with
        </span>
        <div className="flex flex-wrap gap-2">
          {(["phone", "email", "website"] as const).map((value) => (
            <button key={value} type="button" className={chip(has.has(value))} aria-pressed={has.has(value)} onClick={() => toggle(value)}>
              {value === "phone" ? "a phone" : value === "email" ? "an email" : "a website"}
            </button>
          ))}
        </div>
      </div>
      {leadTypes.length > 1 ? (
        <div role="group" aria-labelledby="type-label" className="grid gap-1">
          <span id="type-label" className="text-sm font-semibold">
            Found by
          </span>
          <div className="flex flex-wrap gap-2">
            {leadTypes.map((key) => (
              <button key={key} type="button" className={chip(search.type === key)} aria-pressed={search.type === key} onClick={() => onSearch({ type: search.type === key ? undefined : key, page: undefined, org: undefined })}>
                {leadTypeTitle(key)}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {filtered ? (
        <Button className={buttonClass("quiet")} onPress={() => onSearch({ q: undefined, has: undefined, type: undefined, page: undefined, org: undefined })}>
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}

export function RecordsView({
  source,
  search,
  onSearch,
  projectId,
  leadTypes = [],
  usedBySearch,
  country,
  label,
}: {
  source: RecordsSource;
  search: RecordsSearch;
  onSearch: (patch: Partial<RecordsSearch>) => void;
  projectId: number;
  leadTypes?: string[];
  usedBySearch?: string[];
  country?: string | null;
  label: string;
}) {
  const queryClient = useQueryClient();
  const words = useCatalogWords();
  const format = useMemo(() => numberFormatter(country), [country]);
  const isRun = source.kind === "run";
  const pageIndex = (search.page ?? 1) - 1;
  const gone = search.change === "gone";

  // The comparison's default "against" (the project's previous finished search) comes from
  // the diff, so records and counts always describe the same comparison.
  const diff = useQuery({ ...diffQuery(source.id, search.against), enabled: isRun });
  const against = isRun ? (search.against ?? diff.data?.against ?? undefined) : undefined;
  const filter: RecordsFilter = {
    q: search.q,
    change: gone ? undefined : (search.change as RecordsFilter["change"]),
    has: search.has,
    type: search.type,
    sort: search.sort,
    page: gone ? 0 : pageIndex,
    against,
  };
  const records = useQuery({ ...recordsQuery(source, filter), enabled: !isRun || diff.isSuccess || diff.isError });
  const goneList = useQuery({ ...diffQuery(source.id, against, "only_in_against", pageIndex), enabled: isRun && gone && against !== undefined });

  const page: RecordsPage | undefined = records.data;
  const goneItems = goneList.data?.items ?? [];
  const ids = gone ? goneItems.map((item) => item.organization_id) : (page?.items ?? []).map((item) => item.id);
  const offset = gone ? (goneList.data?.offset ?? 0) : (page?.offset ?? 0);
  const total = gone ? (goneList.data?.total ?? 0) : (page?.total ?? 0);
  const index = search.org === undefined ? -1 : ids.indexOf(search.org);
  const record = !gone && index >= 0 ? page?.items[index] : undefined;
  const before = index > 0 ? ids[index - 1] : undefined;
  const after = index >= 0 ? ids[index + 1] : undefined;

  // Prefetch the finds either side of the open one, so stepping shows them at once.
  useEffect(() => {
    for (const id of [before, after]) if (id !== undefined) void queryClient.prefetchQuery(organizationQuery(id));
  }, [before, after, queryClient]);

  const step = async (delta: 1 | -1) => {
    const next = index + delta;
    if (next >= 0 && next < ids.length) {
      onSearch({ org: ids[next] });
      return;
    }
    // Over a page edge: fetch the neighbouring page, then open its first (or last) find.
    const nextIndex = pageIndex + delta;
    if (gone) {
      const data = await queryClient.fetchQuery(diffQuery(source.id, against, "only_in_against", nextIndex));
      const item = delta === 1 ? data.items[0] : data.items[data.items.length - 1];
      if (item) onSearch({ page: urlPage(nextIndex), org: item.organization_id });
      return;
    }
    const data = await queryClient.fetchQuery(recordsQuery(source, { ...filter, page: nextIndex }));
    const item = delta === 1 ? data.items[0] : data.items[data.items.length - 1];
    if (item) onSearch({ page: urlPage(nextIndex), org: item.id });
  };
  const position = offset + index + 1;
  const stepper: Stepper | undefined = index >= 0 ? { position, total, canPrev: position > 1, canNext: position < total, onStep: (delta) => void step(delta) } : undefined;

  const filtered = Boolean(search.q || search.has?.length || search.type || (search.change && !gone));
  const exportBase = source.kind === "run" ? `/api/v1/runs/${source.id}/export` : `/api/v1/projects/${source.id}/export`;
  const exportQuery = page ? new URLSearchParams({ as_of: page.generated_at, ...(against ? { against: String(against) } : {}) }).toString() : "";

  let body: ReactNode;
  if (gone) {
    body = goneList.isError ? (
      <Problem title="Couldn’t load what went missing." error={goneList.error} onRetry={() => void goneList.refetch()} />
    ) : goneList.data ? (
      <GoneList items={goneItems} total={total} offset={offset} onOpen={(id) => onSearch({ org: id })} selected={search.org} onPage={(i) => onSearch({ page: urlPage(i), org: undefined })} against={against} />
    ) : (
      <Skeleton />
    );
  } else if (records.isError) {
    body = <Problem title="Couldn’t load the finds." error={records.error} onRetry={() => void records.refetch()} />;
  } else if (!page) {
    body = <Skeleton />;
  } else if (page.total === 0) {
    body = filtered ? (
      <Empty
        action={
          <Button className={buttonClass("primary")} onPress={() => onSearch({ q: undefined, has: undefined, type: undefined, change: undefined, page: undefined })}>
            Show everything
          </Button>
        }
      >
        <h3 className="font-display text-2xl font-bold">Nothing matches these filters</h3>
        <p className="max-w-[48ch] text-ink-2">Try fewer filters, or a shorter part of the name.</p>
      </Empty>
    ) : (
      <Empty>
        <h3 className="font-display text-2xl font-bold">No finds here yet</h3>
        <p className="max-w-[48ch] text-ink-2">
          {page.excluded
            ? `${format(page.excluded)} ${page.excluded === 1 ? "find is" : "finds are"} left out by your suppression lists.`
            : isRun
              ? "This search didn’t keep any businesses. Its report says why."
              : "Run a search in this project and its finds land here."}
        </p>
      </Empty>
    );
  } else {
    body = (
      <div className={`grid gap-4 transition-opacity ${records.isPlaceholderData ? "opacity-60" : ""}`}>
        <RecordsTable
          page={page}
          label={label}
          showChange={isRun}
          sort={search.sort}
          onSort={(sort) => onSearch({ sort, page: undefined })}
          selected={search.org}
          onOpen={(id) => onSearch({ org: id })}
          leadTypeTitle={words.leadTypeTitle}
        />
        <Pager offset={page.offset} total={page.total} onPage={(i) => onSearch({ page: urlPage(i), org: undefined })} label={label} />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <LargeScreenNote what="The table of finds" />
      {isRun ? (
        diff.isError ? (
          <Problem title="Couldn’t work out what changed." error={diff.error} onRetry={() => void diff.refetch()} />
        ) : (
          <Compare
            runId={source.id}
            projectId={projectId}
            against={search.against}
            defaultAgainst={diff.data?.against}
            counts={page?.counts}
            gone={diff.data?.counts.only_in_against}
            change={search.change}
            onAgainst={(value) => onSearch({ against: value, page: undefined, org: undefined })}
            onChange={(value) => onSearch({ change: value, page: undefined, org: undefined })}
            format={format}
          />
        )
      ) : null}
      {gone ? null : <Filters search={search} leadTypes={leadTypes} leadTypeTitle={words.leadTypeTitle} onSearch={onSearch} />}
      {!gone && page && page.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink-2" aria-live="polite" data-testid="records-count">
            <span className="font-semibold text-ink tabular">{format(page.total)}</span> {page.total === 1 ? "find" : "finds"}
            {search.sort ? `${MIDPOINT}your sort` : `${MIDPOINT}in the workbook’s order (${page.sorted_by})`}
            {page.excluded ? `${MIDPOINT}${format(page.excluded)} left out by suppression lists` : ""}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {search.sort ? (
              <Button className={buttonClass("quiet")} onPress={() => onSearch({ sort: undefined, page: undefined })}>
                Back to the workbook’s order
              </Button>
            ) : null}
            <a href={`${exportBase}.xlsx?${exportQuery}`} download className={buttonClass("secondary")} data-testid="records-workbook" title="The whole workbook, scored at the same moment as this table">
              Download the workbook
            </a>
          </div>
        </div>
      ) : null}
      {body}
      <OrgDrawer
        orgId={search.org}
        record={record}
        now={page?.generated_at}
        stepper={stepper}
        usedBySearch={usedBySearch}
        leadTypeTitle={words.leadTypeTitle}
        signalTitle={words.signalTitle}
        onClose={() => onSearch({ org: undefined })}
      />
    </div>
  );
}
