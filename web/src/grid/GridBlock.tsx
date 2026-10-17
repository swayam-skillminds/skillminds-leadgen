import { Fragment, memo, useCallback, useId, useMemo, useState, type KeyboardEvent } from "react";
import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { layoutBlock, cellId, summarize, type AxisValue, type CellSummary } from "./model";
import { PostBand } from "./PostBand";
import { STATE_META, type CellState } from "./states";
import { FailedCorner, StateGlyph } from "./StateGlyph";
import type { GridBlockData, GridSelection, GridUnit, PostProgress } from "./types";

export const ALL_SOURCES = "__all__";

export interface GridBlockProps {
  block: GridBlockData;
  /** The run's first place, for the "Whole {place}" margin. */
  place?: string | null;
  post?: PostProgress;
  /** Axis value order (e.g. the config's areas and categories); else plan order. */
  order?: { area?: string[]; category?: string[]; source?: string[] };
  /** Present = rows/columns can be selected where the descriptor maps them to an option. */
  selection?: GridSelection;
  onSelectionChange?: (selection: GridSelection) => void;
  /** The chosen source chip (controlled); otherwise the block keeps its own. */
  source?: string;
  onSourceChange?: (source: string) => void;
  sourceLabel?: (source: string) => string;
  /** Where "not run (key missing)" leads: the key's field in Settings. */
  keyHref?: (source: string) => string | undefined;
  onNavigate?: (href: string) => void;
  formatNumber?: (value: number) => string;
}

const plain = (value: number) => String(value);
const identity = (value: string) => value;

function cellSummaryText(where: string, summary: CellSummary, excluded: boolean, fmt: (n: number) => string) {
  if (summary.state === null) return `${where}: no work planned`;
  const parts = [`${where}: ${STATE_META[summary.state].label}`];
  if (summary.state === "partial") parts.push("re-runs on resume");
  if (summary.state === "skipped") parts.push("didn't fit the time budget");
  if (summary.state === "not_run") parts.push("key missing");
  if (summary.newCount !== null) parts.push(`${fmt(summary.newCount)} new`);
  if (summary.failed > 0 && summary.state !== "failed") {
    parts.push(`${summary.failed} ${summary.failed === 1 ? "source" : "sources"} failed`);
  }
  if (excluded) parts.push("excluded");
  return parts.join(", ");
}

interface CellProps {
  pos: string;
  focused: boolean;
  summary: CellSummary;
  label: string;
  excluded: boolean;
  href?: string;
  onNavigate?: (href: string) => void;
  onFocusCell: (pos: string) => void;
  fmt: (n: number) => string;
}

/** One cell: glyph + new count (+ corner mark). Memoised: a live event re-renders only
 * the cells whose summary changed. */
const Cell = memo(function Cell({
  pos,
  focused,
  summary,
  label,
  excluded,
  href,
  onNavigate,
  onFocusCell,
  fmt,
}: CellProps) {
  // A cell "fills" when its state changes (A.3: motion for state changes only, never on load).
  const [shown, setShown] = useState<CellState | null>(summary.state);
  const [changes, setChanges] = useState(0);
  if (shown !== summary.state) {
    setShown(summary.state);
    setChanges((n) => n + 1);
  }
  const text = cellSummaryText(label, summary, excluded, fmt);
  const body = (
    <>
      <span aria-hidden="true" className="flex items-center justify-between gap-2">
        {summary.state ? (
          <span key={changes} className={changes > 0 ? "fb-fill inline-flex" : "inline-flex"}>
            <StateGlyph state={summary.state} />
          </span>
        ) : (
          <span className="text-ink-2">&nbsp;</span>
        )}
        {summary.newCount !== null && summary.state !== null ? (
          <span className="font-mono text-[0.8125rem] tabular">{fmt(summary.newCount)}</span>
        ) : null}
      </span>
      {summary.failed > 0 && summary.state !== "failed" ? <FailedCorner /> : null}
      <span className="sr-only">{text}</span>
    </>
  );
  const common = {
    "data-pos": pos,
    tabIndex: focused ? 0 : -1,
    onFocus: () => onFocusCell(pos),
  };
  return (
    <td
      role="gridcell"
      className={[
        "relative h-9 min-w-[4.5rem] border border-rule px-2 align-middle",
        summary.state === "skipped" ? "hatch" : "",
        excluded ? "opacity-40" : "",
      ].join(" ")}
      data-state={summary.state ?? "empty"}
      {...(href ? {} : common)}
      title={text}
    >
      {href ? (
        <a
          href={href}
          {...common}
          className="block -mx-2 px-2 py-2 underline-offset-2 hover:underline"
          onClick={(event) => {
            if (onNavigate) {
              event.preventDefault();
              onNavigate(href);
            }
          }}
          aria-label={`${text}. Set the key`}
        >
          {body}
        </a>
      ) : (
        body
      )}
    </td>
  );
});

function stateCounts(units: GridUnit[]) {
  const counts = new Map<CellState, number>();
  for (const unit of units) counts.set(unit.state, (counts.get(unit.state) ?? 0) + 1);
  return counts;
}

export function GridBlock({
  block,
  place,
  post,
  order,
  selection,
  onSelectionChange,
  source: controlledSource,
  onSourceChange,
  sourceLabel = identity,
  keyHref,
  onNavigate,
  formatNumber = plain,
}: GridBlockProps) {
  const headingId = useId();
  const { descriptor, units } = block;
  const [ownSource, setOwnSource] = useState(ALL_SOURCES);
  const source = controlledSource ?? ownSource;
  const setSource = (value: string) => {
    setOwnSource(value);
    onSourceChange?.(value);
  };

  const layout = useMemo(() => layoutBlock(units, descriptor, { place, order }), [units, descriptor, place, order]);
  const byKey = useMemo(() => new Map(units.map((unit) => [unit.key, unit])), [units]);
  const switcher = descriptor.switcher !== null && layout.sources.length > 1;
  const activeSource = switcher ? source : ALL_SOURCES;

  const rows: (AxisValue | null)[] = layout.rows ?? [null];
  const columns = layout.columns;
  const rowOption = descriptor.rows?.option ?? null;
  const columnOption = descriptor.columns.option ?? null;
  const selectable = Boolean(selection && onSelectionChange);

  const isIncluded = (option: "areas" | "categories" | null, value: AxisValue | null) => {
    if (!option || !value || value.margin) return true;
    const chosen = selection?.[option];
    return chosen == null || chosen.includes(value.id);
  };

  const toggle = (option: "areas" | "categories", value: AxisValue, all: AxisValue[]) => {
    if (!onSelectionChange || value.margin) return;
    const values = all.filter((item) => !item.margin).map((item) => item.id);
    const current = selection?.[option] ?? values;
    const next = current.includes(value.id)
      ? current.filter((item) => item !== value.id)
      : values.filter((item) => item === value.id || current.includes(item));
    onSelectionChange({ ...selection, [option]: next.length === values.length ? null : next });
  };

  // Roving focus (A.5): one tab stop; arrow keys move between header and data cells.
  const [focusPos, setFocusPos] = useState("1-1");
  const height = rows.length + 1;
  const width = columns.length + 1;
  const onFocusCell = useCallback((pos: string) => setFocusPos(pos), []);
  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const [r, c] = focusPos.split("-").map(Number);
    let next: [number, number];
    switch (event.key) {
      case "ArrowUp":
        next = [Math.max(0, r - 1), c];
        break;
      case "ArrowDown":
        next = [Math.min(height - 1, r + 1), c];
        break;
      case "ArrowLeft":
        next = [r, Math.max(0, c - 1)];
        break;
      case "ArrowRight":
        next = [r, Math.min(width - 1, c + 1)];
        break;
      case "Home":
        next = event.ctrlKey ? [0, 0] : [r, 0];
        break;
      case "End":
        next = event.ctrlKey ? [height - 1, width - 1] : [r, width - 1];
        break;
      case "PageUp":
        next = [0, c];
        break;
      case "PageDown":
        next = [height - 1, c];
        break;
      default:
        return;
    }
    event.preventDefault();
    const pos = `${next[0]}-${next[1]}`;
    setFocusPos(pos);
    event.currentTarget.querySelector<HTMLElement>(`[data-pos="${pos}"]`)?.focus();
  };

  const onHeaderKey = (event: KeyboardEvent, action: (() => void) | null) => {
    if (action && (event.key === " " || event.key === "Enter")) {
      event.preventDefault();
      action();
    }
  };

  const counts = stateCounts(units);
  const visibleUnits = (keys: string[] | undefined) =>
    (keys ?? []).map((key) => byKey.get(key)).filter(
      (unit): unit is GridUnit => unit !== undefined && (activeSource === ALL_SOURCES || unit.source === activeSource),
    );

  const header = (value: AxisValue, option: "areas" | "categories" | null, all: AxisValue[], pos: string, scope: "col" | "row") => {
    const canSelect = selectable && option !== null && !value.margin;
    const included = isIncluded(option, value);
    const action = canSelect ? () => toggle(option!, value, all) : null;
    return (
      <th
        key={value.id}
        scope={scope}
        role={scope === "col" ? "columnheader" : "rowheader"}
        data-pos={pos}
        tabIndex={focusPos === pos ? 0 : -1}
        onFocus={() => setFocusPos(pos)}
        onClick={action ?? undefined}
        onKeyDown={(event) => onHeaderKey(event, action)}
        aria-selected={canSelect ? included : undefined}
        className={[
          "border border-rule bg-paper-2 px-2 py-1.5 text-left align-bottom text-[0.8125rem] font-semibold",
          scope === "col" ? "max-w-[8rem] min-w-[4.5rem]" : "min-w-[9rem] max-w-[14rem]",
          value.margin ? "italic font-normal text-ink-2" : "",
          canSelect ? "cursor-pointer select-none" : "",
        ].join(" ")}
        title={value.label}
      >
        <span className="flex items-start gap-1.5">
          {canSelect ? (
            // A checkbox, not a square: a filled square already means "done".
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false" className="mt-[0.15rem] shrink-0 text-navy">
              <rect x="0.75" y="0.75" width="12.5" height="12.5" rx="3" fill={included ? "currentColor" : "none"} stroke={included ? "currentColor" : "var(--fb-rule-strong)"} strokeWidth="1.5" />
              {included ? <path d="M3.6 7.2 6 9.5l4.4-4.9" fill="none" stroke="var(--fb-on-navy)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /> : null}
            </svg>
          ) : null}
          <span className={["line-clamp-2 break-words", included ? "" : "line-through text-ink-2"].join(" ")}>
            {value.label}
          </span>
        </span>
        {!included ? <span className="block text-xs font-normal text-ink-2">excluded</span> : null}
      </th>
    );
  };

  const cornerLabel = descriptor.rows ? `${descriptor.rows.label} / ${descriptor.columns.label}` : descriptor.columns.label;
  const summaryParts = (["done", "running", "queued", "partial", "failed", "skipped", "not_run"] as CellState[])
    .filter((state) => counts.get(state))
    .map((state) => `${formatNumber(counts.get(state)!)} ${STATE_META[state].label}`);

  return (
    <section aria-labelledby={headingId} className="min-w-0 border-t border-rule pt-3" data-lead-type={block.leadType}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={headingId} className="text-base font-semibold">
          {block.title}
        </h3>
        <p className="font-mono text-[0.8125rem] text-ink-2 tabular">
          {[`${formatNumber(units.length)} ${units.length === 1 ? "unit" : "units"}`, ...summaryParts].map((part, i) => (
            <Fragment key={part}>
              {i > 0 ? " · " : ""}
              <span className="whitespace-nowrap">{part}</span>
            </Fragment>
          ))}
        </p>
      </div>

      {switcher ? (
        <ToggleButtonGroup
          aria-label={`${block.title}: show sources`}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[activeSource]}
          onSelectionChange={(keys: Set<Key>) => {
            const [key] = [...keys];
            if (key !== undefined) setSource(String(key));
          }}
          className="mb-2 flex flex-wrap gap-1.5"
        >
          {[ALL_SOURCES, ...(order?.source?.filter((s) => layout.sources.includes(s)) ?? []), ...layout.sources.filter((s) => !order?.source?.includes(s))].map((value) => (
            <ToggleButton
              key={value}
              id={value}
              className="rounded-fb border border-rule-strong px-2.5 py-1 text-[0.8125rem] outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy data-[hovered]:bg-paper-2 data-[selected]:border-navy data-[selected]:bg-navy data-[selected]:text-on-navy"
            >
              {value === ALL_SOURCES ? "All" : sourceLabel(value)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      ) : null}

      <div className="max-w-full overflow-x-auto">
        <table
          role="grid"
          aria-labelledby={headingId}
          aria-multiselectable={selectable && (rowOption || columnOption) ? true : undefined}
          className="border-collapse text-ink"
          onKeyDown={onKeyDown}
        >
          <thead>
            <tr>
              <th
                scope="col"
                role="columnheader"
                data-pos="0-0"
                tabIndex={focusPos === "0-0" ? 0 : -1}
                onFocus={() => setFocusPos("0-0")}
                className="border border-rule bg-paper-2 px-2 py-1.5 text-left align-bottom text-xs font-normal text-ink-2"
              >
                {cornerLabel}
              </th>
              {columns.map((column, c) => header(column, columnOption, columns, `0-${c + 1}`, "col"))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => {
              const rowIncluded = isIncluded(rowOption, row);
              return (
                <tr key={row?.id ?? "single"}>
                  {row ? (
                    header(row, rowOption, rows as AxisValue[], `${r + 1}-0`, "row")
                  ) : (
                    <th
                      scope="row"
                      role="rowheader"
                      data-pos={`${r + 1}-0`}
                      tabIndex={focusPos === `${r + 1}-0` ? 0 : -1}
                      onFocus={() => setFocusPos(`${r + 1}-0`)}
                      className="border border-rule bg-paper-2 px-2 py-1.5 text-left text-[0.8125rem] font-semibold"
                    >
                      Status
                    </th>
                  )}
                  {columns.map((column, c) => {
                    const pos = `${r + 1}-${c + 1}`;
                    const cellUnits = visibleUnits(layout.cells.get(cellId(row?.id ?? null, column.id)));
                    const summary = summarize(cellUnits);
                    const excluded = !rowIncluded || !isIncluded(columnOption, column);
                    const label = row ? `${row.label}, ${column.label}` : column.label;
                    const keySource =
                      summary.state === "not_run" ? cellUnits.find((unit) => unit.state === "not_run")?.source : undefined;
                    return (
                      <Cell
                        key={column.id}
                        pos={pos}
                        focused={focusPos === pos}
                        summary={summary}
                        label={label}
                        excluded={excluded}
                        href={keySource ? keyHref?.(keySource) : undefined}
                        onNavigate={onNavigate}
                        onFocusCell={onFocusCell}
                        fmt={formatNumber}
                      />
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {layout.unplaced.length ? (
        <p className="mt-1 text-xs text-ink-2">
          {layout.unplaced.length} {layout.unplaced.length === 1 ? "unit has" : "units have"} no place on this grid.
        </p>
      ) : null}

      {descriptor.post_band ? <PostBand label={descriptor.post_band} progress={post} formatNumber={formatNumber} /> : null}
    </section>
  );
}

