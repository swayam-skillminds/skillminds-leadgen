// The records table (UI-4 §3): the short set, one row per find, exactly as the workbook has
// it (GET /runs/{id}/records or the project's). Sorting is the server's: a header press asks
// for a new page; with no sort chosen, rows are in the workbook's own order.
import { Cell, Column, Row, Table, TableBody, TableHeader, type SortDescriptor } from "react-aria-components";
import type { Schemas } from "../api/client";
import { accentOf, accentStyle } from "../grid/accents";
import { MIDPOINT } from "../lib/format";
import { ScoreChip } from "../ui/ScoreChip";
import { CHANGE_FILL, CHANGE_WORDS, deadline, safeHref, sentence, shortUrl, type Change } from "./words";

type Record = Schemas["RecordOut"];

/** Column id -> the API's sort field (blank = not sortable). */
const SORT_FIELD: { [id: string]: string | undefined } = {
  score: "score",
  name: "name",
  category: "category",
  area: "area",
  fit: "fit",
  intent: "intent",
  reach: "reach",
  signal: "top_signal_expires",
  change: "change",
};

export function toDescriptor(sort: string | undefined): SortDescriptor | undefined {
  if (!sort) return undefined;
  const descending = sort.startsWith("-");
  const field = sort.replace(/^[-+]/, "");
  const column = Object.keys(SORT_FIELD).find((id) => SORT_FIELD[id] === field);
  return column ? { column, direction: descending ? "descending" : "ascending" } : undefined;
}

export function fromDescriptor(descriptor: SortDescriptor): string | undefined {
  const field = SORT_FIELD[String(descriptor.column)];
  if (!field) return undefined;
  return descriptor.direction === "descending" ? `-${field}` : field;
}

function SortArrow({ direction }: { direction: "ascending" | "descending" | undefined }) {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true" focusable="false" className={direction ? "" : "opacity-30"}>
      <path d="M5 1.5 8.5 5h-7z" fill="currentColor" opacity={direction === "descending" ? 0.25 : 1} />
      <path d="M5 10.5 1.5 7h7z" fill="currentColor" opacity={direction === "ascending" ? 0.25 : 1} />
    </svg>
  );
}

function Header({ id, children, title }: { id: string; children: string; title?: string }) {
  return (
    <Column
      id={id}
      isRowHeader={id === "name"}
      allowsSorting={Boolean(SORT_FIELD[id])}
      className="sticky top-0 z-10 border-b-2 border-ink bg-paper-2 px-2.5 py-2.5 text-left text-[0.8125rem] font-bold whitespace-nowrap data-[focus-visible]:-outline-offset-3 data-[allows-sorting]:cursor-pointer data-[hovered]:underline"
    >
      {({ allowsSorting, sortDirection }) => (
        <span className="inline-flex items-center gap-1.5" title={title}>
          {children}
          {allowsSorting ? <SortArrow direction={sortDirection} /> : null}
        </span>
      )}
    </Column>
  );
}

export function ChangeBadge({ change, reason }: { change: Change; reason?: string | null }) {
  const words = CHANGE_WORDS[change];
  return (
    <span className="grid justify-items-start gap-0.5">
      <span className={`inline-flex items-center rounded-pill px-2.5 py-0.5 text-[0.8125rem] font-semibold text-ink ${CHANGE_FILL[change]}`} title={`Precise term: ${words.term}`}>
        {words.label}
      </span>
      {reason ? <span className="max-w-[22ch] text-[0.8125rem] leading-snug text-ink-2">{sentence(reason)}</span> : null}
    </span>
  );
}

export function LeadTypeChips({ keys, title }: { keys: string[]; title: (key: string) => string }) {
  return (
    <span className="flex flex-wrap gap-1">
      {keys.map((key) => (
        <span key={key} style={accentStyle(accentOf(key))} className="inline-flex items-center gap-1 rounded-pill border border-rule bg-surface px-2 py-0.5 text-[0.8125rem] whitespace-nowrap">
          <span className="size-2 rounded-pill bg-accent" aria-hidden="true" />
          {title(key)}
        </span>
      ))}
    </span>
  );
}

type TopSignal = { title?: string; type_title?: string | null; type?: string; expires_at?: string | null };

function Signal({ record, now }: { record: Record; now: string }) {
  const signal = record.top_signal as TopSignal | null;
  if (!signal) return <span className="text-ink-2">{"–"}</span>;
  const due = deadline(signal.expires_at, now);
  return (
    <span className="grid gap-0.5">
      <span className="max-w-[26ch] leading-snug [overflow-wrap:anywhere]">{signal.title || signal.type_title || signal.type}</span>
      <span className="text-[0.8125rem] text-ink-2">
        {[signal.type_title, due?.text].filter(Boolean).join(MIDPOINT)}
        {record.signals > 1 ? `${MIDPOINT}+${record.signals - 1} more` : ""}
      </span>
    </span>
  );
}

const cell = "border-b border-rule px-2.5 py-2.5 align-top";

export function RecordsTable({
  page,
  showChange,
  sort,
  onSort,
  selected,
  onOpen,
  leadTypeTitle,
  label,
}: {
  page: Schemas["RecordsPage"];
  showChange: boolean;
  sort: string | undefined;
  onSort: (sort: string | undefined) => void;
  selected: number | undefined;
  onOpen: (id: number) => void;
  leadTypeTitle: (key: string) => string;
  label: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface shadow-sm" data-testid="records-table">
      <Table
        aria-label={label}
        sortDescriptor={toDescriptor(sort)}
        onSortChange={(descriptor) => onSort(fromDescriptor(descriptor))}
        onRowAction={(key) => onOpen(Number(key))}
        className="w-full min-w-[84rem] border-separate border-spacing-0 text-[0.9375rem]"
      >
        <TableHeader>
          <Header id="score" title="Overall score, as the workbook’s Score column">Score</Header>
          <Header id="name">Name</Header>
          {showChange ? <Header id="change">Change</Header> : null}
          <Header id="category" title="Precise term: category">Kind of business</Header>
          <Header id="area" title="Precise term: locality">Area</Header>
          <Header id="phone">Phone</Header>
          <Header id="email">Email</Header>
          <Header id="website">Website</Header>
          <Header id="fit" title="How well it matches who you’re looking for (0 to 100)">Fit</Header>
          <Header id="intent" title="Signs it’s ready to buy now (0 to 100)">Intent</Header>
          <Header id="reach" title="How easy it is to contact (0 to 100)">Reach</Header>
          <Header id="signal" title="Its strongest current signal; sorts by deadline">Top signal</Header>
          <Header id="lead_types" title="Precise term: lead types">Found by</Header>
        </TableHeader>
        <TableBody items={page.items}>
          {(record) => {
            const website = safeHref(record.website);
            return (
              <Row
                id={record.id}
                data-org={record.id}
                className={`cursor-pointer data-[hovered]:bg-paper-2 data-[focus-visible]:bg-paper-2 data-[focus-visible]:-outline-offset-3 ${selected === record.id ? "bg-sky-soft" : ""}`}
              >
                <Cell className={cell}>
                  <ScoreChip score={record.score} />
                </Cell>
                <Cell className={`${cell} min-w-[12rem] font-semibold [overflow-wrap:anywhere]`}>
                  <span className="underline decoration-rule-strong decoration-2 underline-offset-4">{record.name}</span>
                  {record.suppressed.length ? <span className="mt-0.5 block text-[0.8125rem] font-normal text-tangerine-deep">Flagged: {record.suppressed.join(", ")}</span> : null}
                </Cell>
                {showChange ? <Cell className={`${cell} min-w-[8.5rem]`}>{record.change ? <ChangeBadge change={record.change as Change} reason={record.change_reason} /> : null}</Cell> : null}
                <Cell className={cell}>{record.category ?? ""}</Cell>
                <Cell className={cell}>{record.area ?? record.place ?? ""}</Cell>
                <Cell className={`${cell} whitespace-nowrap tabular`}>{record.phone ?? ""}</Cell>
                <Cell className={`${cell} min-w-[13rem] [overflow-wrap:anywhere]`}>{record.email ?? ""}</Cell>
                <Cell className={`${cell} min-w-[13rem] [overflow-wrap:anywhere]`}>
                  {website ? (
                    <a href={website} target="_blank" rel="noreferrer noopener" className="font-semibold underline decoration-2 underline-offset-4">
                      {shortUrl(website)}
                    </a>
                  ) : (
                    ""
                  )}
                </Cell>
                <Cell className={cell}>
                  <ScoreChip score={record.fit} scale="part" />
                </Cell>
                <Cell className={cell}>
                  <ScoreChip score={record.intent} scale="part" />
                </Cell>
                <Cell className={cell}>
                  <ScoreChip score={record.reach} scale="part" />
                </Cell>
                <Cell className={cell}>
                  <Signal record={record} now={page.generated_at} />
                </Cell>
                <Cell className={cell}>
                  <LeadTypeChips keys={record.lead_types} title={leadTypeTitle} />
                </Cell>
              </Row>
            );
          }}
        </TableBody>
      </Table>
    </div>
  );
}
