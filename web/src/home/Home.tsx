import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { recentRunsQuery } from "../api/queries";
import type { Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { accentStyle, type Accent } from "../grid/accents";
import { StateGlyph } from "../grid/StateGlyph";
import type { CellState } from "../grid/states";
import { formatDateTime } from "../lib/format";
import { useFirstLoadStagger } from "../motion/stagger";
import { springs } from "../motion/tokens";
import { TypedText } from "../motion/Typed";
import { buttonClass } from "../ui/buttons";
import { EmptyState } from "../ui/kit";
import { Container } from "../ui/Page";
import { settingsQuery, useSettingsPatch } from "../settings/Frame";
import { setupPending } from "../setup/steps";
import { PRODUCT_NAME } from "../brand/name";
import { showToast } from "../ui/toast";
import { StatusBoard } from "./StatusBoard";

type RunSummary = Schemas["RunSummary"];

// Home for a returning visitor (UI-REDESIGN-PROMPT A.7): a greeting, one big New search,
// the status board (UI-5: running now, finished since you last looked, needs attention,
// coming up) and the workspace's real recent searches as little maps.
function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 5 ? "Burning the midnight oil" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const RUN_STATE: Record<RunSummary["status"], { glyph: CellState; label: string }> = {
  queued: { glyph: "queued", label: "waiting to start" },
  running: { glyph: "running", label: "exploring now" },
  pausing: { glyph: "running", label: "pausing" },
  paused: { glyph: "partial", label: "paused" },
  stopping: { glyph: "running", label: "stopping" },
  completed: { glyph: "done", label: "finished" },
  failed: { glyph: "failed", label: "failed" },
  cancelled: { glyph: "skipped", label: "cancelled" },
};

const ACCENTS: Accent[] = ["tangerine", "mint", "sky", "sunflower"];
const TILES = 24;

/** The run's progress as a strip of map tiles: done / total units, both from the API. */
function MiniMap({ run }: { run: RunSummary }) {
  const total = run.units_total ?? 0;
  const filled = total > 0 ? Math.round(((run.units_done ?? 0) / total) * TILES) : 0;
  const live = run.status === "running";
  return (
    <div className="grid grid-cols-12 gap-1" aria-hidden="true">
      {Array.from({ length: TILES }, (_, i) => (
        <span
          key={i}
          className={[
            "relative h-3.5 rounded-[3px]",
            i < filled ? "bg-accent" : "border border-rule bg-paper",
            live && i === filled ? "fb-pulse border-accent" : "",
          ].join(" ")}
        />
      ))}
    </div>
  );
}

function RunCard({ run }: { run: RunSummary }) {
  const state = RUN_STATE[run.status];
  const name = run.config_name || run.project || `Search ${run.id}`;
  return (
    // Lifts and tilts toward a fine pointer (`lift`); the list staggers in on first load only.
    <li
      className="lift relative flex flex-col gap-3 rounded-lg border-2 border-rule bg-surface p-5 shadow-sm"
      style={accentStyle(ACCENTS[run.id % ACCENTS.length])}
      data-run={run.id}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-display text-lg leading-snug font-bold [overflow-wrap:anywhere]">
          {/* The whole card is the link's hit area (::after): one tab stop per search. */}
          <Link
            to="/runs/$runId"
            params={{ runId: String(run.id) }}
            className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-navy"
          >
            {name}
          </Link>
        </h3>
        <span className="flex shrink-0 items-center gap-1.5 rounded-pill bg-paper-2 px-2.5 py-1 text-[0.8125rem] font-semibold">
          <StateGlyph state={state.glyph} />
          {state.label}
        </span>
      </div>
      <MiniMap run={run} />
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-[0.875rem] text-ink-2">
        {run.units_total ? (
          <span>
            {run.units_done ?? 0} of {run.units_total} parts explored
          </span>
        ) : null}
        <span>
          <span className="font-semibold text-ink">{run.new ?? 0}</span> new finds
        </span>
        <time dateTime={run.created_at}>{formatDateTime(run.created_at)}</time>
      </p>
    </li>
  );
}

function Recent() {
  const runs = useQuery(recentRunsQuery);
  const staggerClass = useFirstLoadStagger("home:recent", Boolean(runs.data?.items.length));
  if (runs.isPending) {
    // Skeletons shaped like the cards, not a spinner.
    return (
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading your recent searches">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex h-40 flex-col gap-3 rounded-lg border-2 border-rule bg-surface p-5">
            <span className="h-5 w-2/3 animate-pulse rounded-pill bg-paper-2" />
            <span className="h-3.5 w-full animate-pulse rounded-pill bg-paper-2" />
            <span className="h-3.5 w-full animate-pulse rounded-pill bg-paper-2" />
            <span className="mt-auto h-4 w-1/2 animate-pulse rounded-pill bg-paper-2" />
          </li>
        ))}
      </ul>
    );
  }
  if (runs.isError) {
    return (
      <div role="alert" className="flex items-center gap-4 rounded-lg border-2 border-rule bg-surface p-5">
        <Pip state="oops" size={72} />
        <div>
          <p className="font-semibold">Couldn’t load your recent searches.</p>
          <p className="text-ink-2">{runs.error.message}</p>
          <button type="button" onClick={() => runs.refetch()} className={buttonClass("quiet")}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (runs.data.items.length === 0) {
    return (
      <EmptyState
        title="No searches yet"
        action={
          <>
            <Link to="/new" className={buttonClass("primary")}>
              Start your first search
            </Link>
            <Link to="/new" hash="ready-made" className={buttonClass("secondary")}>
              Try a ready-made search
            </Link>
          </>
        }
      >
        Your first expedition starts with one sentence about who you’re looking for.
      </EmptyState>
    );
  }
  return (
    <ul className={`grid gap-5 md:grid-cols-2 xl:grid-cols-3 ${staggerClass}`}>
      {runs.data.items.map((run) => (
        <RunCard key={run.id} run={run} />
      ))}
    </ul>
  );
}

/** UI-6: until this installation's first-run setup is finished or skipped, Home offers it. */
function SetupInvite() {
  const settings = useQuery(settingsQuery);
  const skip = useSettingsPatch();
  const reduce = useReducedMotion();
  if (!setupPending(settings.data?.setup as { finished_at?: string | null; skipped_at?: string | null } | undefined)) return null;
  return (
    <Container className="pt-8">
      {/* A slim note under the greeting, not a second hero: New search stays the one primary action. */}
      <motion.section
        aria-labelledby="setup-invite-title"
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border-2 border-rule bg-sunflower-soft px-4 py-3"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={springs.gentle}
        data-testid="setup-invite"
      >
        <Pip state="idle" size={48} className="shrink-0" />
        <div className="min-w-[min(18rem,100%)] flex-1">
          <h2 id="setup-invite-title" className="font-display text-lg font-bold">
            New here? Let’s get {PRODUCT_NAME} ready
          </h2>
          <p className="text-sm text-ink-2">A quick system check, your keys, a two-minute sample search, and how you’d like to hear when a search ends. Skip any step.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/setup" className={buttonClass("secondary")}>
            Start setup
          </Link>
          <button
            type="button"
            className={buttonClass("quiet")}
            disabled={skip.isPending}
            onClick={() =>
              skip.mutate(
                { setup: { skipped_at: new Date().toISOString() } },
                { onSuccess: () => showToast({ title: "Setup skipped", description: "Open it again any time from Settings.", tone: "info" }) },
              )
            }
          >
            Not now
          </button>
        </div>
      </motion.section>
    </Container>
  );
}

export function Home() {
  // Pip greets from the header only when the empty state below isn't already showing Pip.
  const runs = useQuery(recentRunsQuery);
  const showPip = Boolean(runs.data && runs.data.items.length > 0);
  return (
    <>
      <section className="graph-paper border-b-2 border-rule">
        <Container className="flex flex-wrap items-end justify-between gap-6 py-10 lg:py-12">
          <div>
            {/* The greeting is the heading itself, never a label above it. */}
            <h1 className="font-display text-[clamp(2.5rem,4vw+1.25rem,4.5rem)] leading-[1] font-extrabold tracking-[-0.015em]">
              {greeting()}, {/* Types itself in once per session. */}
              <span className="text-tangerine-deep">
                <TypedText text="where to next?" once="home:greeting" delay={0.25} />
              </span>
            </h1>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/new" className={buttonClass("primary", "lg")}>
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                  <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
                New search
              </Link>
              <Link to="/new" hash="ready-made" className={buttonClass("secondary", "lg")}>
                Try a ready-made search
              </Link>
            </div>
          </div>
          {showPip ? <Pip state="idle" size={150} className="max-sm:hidden" /> : null}
        </Container>
      </section>
      <SetupInvite />
      {/* min-height: loading, empty and loaded states take about the same room (no shift). */}
      <Container className="pt-10">
        <h2 className="mb-5 font-display text-3xl font-extrabold tracking-[-0.01em]">How things stand</h2>
        <StatusBoard />
      </Container>
      <Container className="min-h-[30rem] py-12">
        <h2 className="mb-6 font-display text-3xl tracking-[-0.01em] font-extrabold">Recent searches</h2>
        <Recent />
      </Container>
    </>
  );
}
