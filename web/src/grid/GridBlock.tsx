import { Fragment, memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { MIDPOINT } from "../lib/format";
import { Odometer } from "../motion/Odometer";
import { duration, ease } from "../motion/tokens";
import { accentOf, accentStyle } from "./accents";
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
  /** false hides every count (the welcome page's example map carries no numbers). */
  counts?: boolean;
}

const plain = (value: number) => String(value);
const identity = (value: string) => value;

function cellSummaryText(where: string, summary: CellSummary, excluded: boolean, fmt: (n: number) => string, counts: boolean) {
  if (summary.state === null) return `${where}: nothing planned`;
  const parts = [`${where}: ${STATE_META[summary.state].label}`];
  if (summary.state === "partial") parts.push(STATE_META.partial.detail);
  if (summary.state === "skipped") parts.push(STATE_META.skipped.detail);
  if (summary.state === "not_run") parts.push(STATE_META.not_run.detail);
  if (counts && summary.newCount !== null) parts.push(`${fmt(summary.newCount)} new`);
  if (summary.failed > 0 && summary.state !== "failed") {
    parts.push(`${summary.failed} ${summary.failed === 1 ? "source" : "sources"} failed`);
  }
  if (excluded) parts.push("excluded");
  return parts.join(", ");
}

// The tile for each state: the fill adds to the glyph and label, never replaces them.
const TILE: Record<CellState | "empty", string> = {
  empty: "border border-dashed border-rule bg-transparent",
  queued: "border border-rule bg-surface",
  running: "fb-pulse border-2 border-accent bg-accent-soft",
  done: "border-2 border-transparent bg-accent text-on-accent",
  partial: "border-2 border-accent bg-[linear-gradient(to_top,var(--fb-accent)_50%,var(--fb-accent-soft)_50%)] text-on-accent",
  failed: "border-2 border-rule-strong bg-paper-2",
  skipped: "hatch border border-rule bg-surface",
  not_run: "border-2 border-dashed border-sunflower-deep bg-sunflower-soft",
};

// A motion budget: at most this many tiles pop or shake per frame. A real run finishes a
// part every few seconds, so this never bites; a replay or a reconnect that lands hundreds
// of events at once still updates every tile, with the extra ones changing without a pop.
const POPS_PER_FRAME = 6;
let popFrame = -1;
let popsThisFrame = 0;
function takePop(): boolean {
  const frame = Math.floor(performance.now() / 16.7);
  if (frame !== popFrame) {
    popFrame = frame;
    popsThisFrame = 0;
  }
  popsThisFrame += 1;
  return popsThisFrame <= POPS_PER_FRAME;
}

const reducedMotion = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface CellProps {
  pos: string;
  wave: number;
  focused: boolean;
  summary: CellSummary;
  label: string;
  excluded: boolean;
  href?: string;
  onNavigate?: (href: string) => void;
  onFocusCell: (pos: string) => void;
  fmt: (n: number) => string;
  counts: boolean;
}

/** One tile: glyph + new count (+ corner mark). Memoised: a live event re-renders only
 * the tiles whose summary changed. A tile pops when its part finishes and shakes once
 * when it fails (Web Animations on transform, so 648 tiles stay on the compositor);
 * never on load. */
const Cell = memo(function Cell({ pos, wave, focused, summary, label, excluded, href, onNavigate, onFocusCell, fmt, counts }: CellProps) {
  const ref = useRef<HTMLTableCellElement>(null);
  const previous = useRef<CellState | null>(summary.state);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = summary.state;
    const el = ref.current;
    if (before === summary.state || !el || typeof el.animate !== "function") return;
    if ((summary.state === "failed" || summary.state === "done" || summary.state === "partial") && !takePop()) return;
    const reduce = reducedMotion();
    if (summary.state === "failed" && !reduce) {
      el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-3px)" }, { transform: "translateX(3px)" }, { transform: "translateX(-2px)" }, { transform: "translateX(0)" }], { duration: duration.slow * 1000, easing: `cubic-bezier(${ease.move.join(", ")})` });
    } else if (summary.state === "done" || summary.state === "partial") {
      el.animate(
        reduce ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ transform: "scale(0.55)", opacity: 0.5 }, { transform: "scale(1.08)", opacity: 1, offset: 0.6 }, { transform: "scale(1)", opacity: 1 }],
        { duration: reduce ? 120 : duration.normal * 1000, easing: `cubic-bezier(${ease.enter.join(", ")})` },
      );
    }
  }, [summary.state]);

  const text = cellSummaryText(label, summary, excluded, fmt, counts);
  const body = (
    <>
      <span aria-hidden="true" className="flex items-center justify-between gap-2">
        {summary.state ? <StateGlyph state={summary.state} /> : <span>&nbsp;</span>}
        {counts && summary.newCount !== null && summary.state !== null ? (
          <span className="font-mono text-[0.8125rem] font-semibold tabular">{fmt(summary.newCount)}</span>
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
  const state = summary.state ?? "empty";
  return (
    <td
      ref={ref}
      role="gridcell"
      className={[
        // No colour transition: at 648 tiles a background fade repaints every changed tile for
        // 280 ms on the main thread; the transform pop (compositor) carries the change instead.
        "relative h-10 min-w-[4.5rem] rounded-tile px-2 align-middle",
        TILE[state],
        excluded ? "opacity-40" : "",
      ].join(" ")}
      style={state === "running" ? ({ "--wave": wave } as React.CSSProperties) : undefined}
      data-state={state}
      {...(href ? {} : common)}
      title={summary.state ? `${text} (${STATE_META[summary.state].term})` : text}
    >
      {href ? (
        <a
          href={href}
          {...common}
          className="-mx-2 block rounded-tile px-2 py-2.5 underline-offset-2 hover:underline"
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

/** Pauses the running tiles' pulse while the block is off-screen. */
function useOffscreen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) el.removeAttribute("data-offscreen");
      else el.setAttribute("data-offscreen", "");
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}

const FINISHED: CellState[] = ["done", "partial", "failed", "skipped", "not_run"];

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
  counts: showCounts = true,
}: GridBlockProps) {
  const headingId = useId();
  const sectionRef = useOffscreen<HTMLElement>();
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
          "rounded-tile bg-paper-2 px-2 py-1.5 text-left align-bottom text-[0.8125rem] font-semibold",
          scope === "col" ? "max-w-[8rem] min-w-[4.5rem]" : "max-w-[14rem] min-w-[9rem]",
          value.margin ? "font-normal text-ink-2 italic" : "",
          canSelect ? "cursor-pointer select-none hover:bg-rule" : "",
        ].join(" ")}
        title={value.label}
      >
        <span className="flex items-start gap-1.5">
          {canSelect ? (
            // A checkbox, not a square: a filled square already means "done".
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false" className="mt-[0.15rem] shrink-0 text-navy">
              <rect x="0.75" y="0.75" width="12.5" height="12.5" rx="3.5" fill={included ? "currentColor" : "none"} stroke={included ? "currentColor" : "var(--fb-rule-strong)"} strokeWidth="1.5" />
              {included ? <path d="M3.6 7.2 6 9.5l4.4-4.9" fill="none" stroke="var(--fb-on-navy)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /> : null}
            </svg>
          ) : null}
          <span className={["line-clamp-2 break-words", included ? "" : "text-ink-2 line-through"].join(" ")}>{value.label}</span>
        </span>
        {!included ? <span className="block text-xs font-normal text-ink-2">excluded</span> : null}
      </th>
    );
  };

  const cornerLabel = descriptor.rows ? `${descriptor.rows.label} / ${descriptor.columns.label}` : descriptor.columns.label;
  const summaryParts = (["done", "running", "queued", "partial", "failed", "skipped", "not_run"] as CellState[])
    .filter((state) => counts.get(state))
    .map((state) => `${formatNumber(counts.get(state)!)} ${STATE_META[state].label}`);
  const finished = FINISHED.reduce((sum, state) => sum + (counts.get(state) ?? 0), 0);
  const newFinds = units.some((unit) => unit.new !== null) ? units.reduce((sum, unit) => sum + (unit.new ?? 0), 0) : null;
  const accent = accentOf(block.leadType);

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      className="min-w-0 rounded-lg border-2 border-rule bg-surface p-4 shadow-sm sm:p-5"
      style={accentStyle(accent)}
      data-lead-type={block.leadType}
      data-accent={accent}
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 id={headingId} className="flex items-center gap-2.5 font-display text-xl font-bold">
            <span aria-hidden="true" className="sticker inline-block size-4 rotate-[-6deg] rounded-[5px] bg-accent" />
            {block.title}
          </h3>
          {showCounts ? (
            <p className="mt-1 font-mono text-[0.8125rem] text-ink-2 tabular">
              {[`${formatNumber(units.length)} ${units.length === 1 ? "part" : "parts"}`, ...summaryParts].map((part, i) => (
                <Fragment key={part}>
                  {i > 0 ? MIDPOINT : ""}
                  <span className="whitespace-nowrap">{part}</span>
                </Fragment>
              ))}
            </p>
          ) : null}
        </div>
        {showCounts && newFinds !== null ? (
          <p className="flex items-baseline gap-2" data-testid="new-finds">
            <Odometer value={newFinds} format={formatNumber} className="font-display text-3xl tracking-[-0.025em] leading-none font-extrabold" />
            <span className="text-sm font-semibold text-ink-2">new finds</span>
          </p>
        ) : null}
      </div>

      {showCounts && units.length > 0 ? (
        // The racing bar (Metadrop): how much of this lead type's map is finished.
        <div className="mb-3 h-2.5 overflow-hidden rounded-pill bg-paper-2" aria-hidden="true" data-testid="race-bar">
          <div
            className="h-full origin-left rounded-pill bg-accent transition-transform duration-[var(--fb-dur-slow)] ease-[var(--fb-ease-move)]"
            style={{ transform: `scaleX(${finished / units.length})` }}
          />
        </div>
      ) : null}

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
          className="mb-3 flex flex-wrap gap-1.5"
        >
          {[ALL_SOURCES, ...(order?.source?.filter((s) => layout.sources.includes(s)) ?? []), ...layout.sources.filter((s) => !order?.source?.includes(s))].map((value) => (
            <ToggleButton
              key={value}
              id={value}
              className="press min-h-8 rounded-pill border-2 border-rule-strong bg-surface px-3 text-[0.8125rem] font-semibold data-[hovered]:border-ink data-[selected]:border-navy data-[selected]:bg-navy data-[selected]:text-on-navy"
            >
              {value === ALL_SOURCES ? "All" : sourceLabel(value)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      ) : null}

      <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-1">
        <table
          role="grid"
          aria-labelledby={headingId}
          aria-multiselectable={selectable && (rowOption || columnOption) ? true : undefined}
          className="border-separate border-spacing-1 text-ink"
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
                className="rounded-tile px-2 py-1.5 text-left align-bottom text-xs font-normal text-ink-2"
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
                      className="rounded-tile bg-paper-2 px-2 py-1.5 text-left text-[0.8125rem] font-semibold"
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
                        wave={r + c}
                        focused={focusPos === pos}
                        summary={summary}
                        label={label}
                        excluded={excluded}
                        href={keySource ? keyHref?.(keySource) : undefined}
                        onNavigate={onNavigate}
                        onFocusCell={onFocusCell}
                        fmt={formatNumber}
                        counts={showCounts}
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
          {layout.unplaced.length} {layout.unplaced.length === 1 ? "part has" : "parts have"} no place on this map.
        </p>
      ) : null}

      {descriptor.post_band ? <PostBand label={descriptor.post_band} progress={post} formatNumber={formatNumber} /> : null}
    </section>
  );
}
