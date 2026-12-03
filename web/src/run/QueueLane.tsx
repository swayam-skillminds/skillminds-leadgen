// The queue as one lane (UI-3 §4): the worker runs one search at a time, so what runs now
// and what waits form a single line, in the order the worker takes them (GET /queue:
// previews first, then oldest first). A queued preview behind an active run is cutting in.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Schemas } from "../api/client";
import { StateGlyph } from "../grid/StateGlyph";
import { queueQuery } from "./queries";
import { RUN_STATUS } from "./words";

type RunSummary = Schemas["RunSummary"];

const ordinal = (n: number) => (n === 1 ? "Next" : `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} in line`);

function Stop({ run, place, current }: { run: RunSummary; place: string; current: boolean }) {
  const name = run.config_name || run.project || `Search ${run.id}`;
  const preview = run.kind === "preview";
  return (
    <li className="flex min-w-[12rem] flex-1 basis-0" data-run={run.id}>
      <Link
        to="/runs/$runId"
        params={{ runId: String(run.id) }}
        aria-current={current ? "page" : undefined}
        className={[
          "press flex w-full flex-col gap-1 rounded-lg border-2 p-3 text-left",
          current ? "border-navy bg-surface shadow-md" : "border-rule bg-surface hover:border-ink",
        ].join(" ")}
      >
        <span className="text-[0.8125rem] font-semibold text-ink-2">{place}</span>
        <span className="font-semibold leading-snug [overflow-wrap:anywhere]">{current ? `${name} (this search)` : name}</span>
        <span className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-ink-2">
          <StateGlyph state={RUN_STATUS[run.status].glyph} />
          {RUN_STATUS[run.status].label}
          {preview ? <span className="rounded-pill bg-sunflower px-2 font-semibold text-on-accent">preview, cuts in</span> : null}
        </span>
      </Link>
    </li>
  );
}

export function QueueLane({ runId }: { runId: number }) {
  const queue = useQuery(queueQuery);
  if (!queue.data) return null;
  const { active, queued } = queue.data;
  const mine = queued.findIndex((run) => run.id === runId);
  const othersWaiting = queued.filter((run) => run.id !== runId).length;
  const previewCuttingIn = active.some((run) => run.id === runId) && queued.some((run) => run.kind === "preview");
  if (mine < 0 && !previewCuttingIn && othersWaiting === 0) return null;

  let lead: string;
  if (previewCuttingIn) lead = "A preview is cutting in. This search makes way at its next step, then carries on by itself.";
  else if (mine >= 0)
    lead = active.length
      ? `This search is ${mine === 0 ? "next" : `number ${mine + 1}`} in line. One search runs at a time, so every site gets a polite visitor.`
      : "This search is first in line. The worker picks it up in a moment.";
  else lead = `${othersWaiting === 1 ? "One more search waits" : `${othersWaiting} more searches wait`} after this one.`;

  return (
    <section aria-labelledby="queue-title" className="grid gap-3 rounded-lg border-2 border-dashed border-rule-strong bg-paper-2 p-4" data-testid="queue">
      <div>
        <h2 id="queue-title" className="font-display text-xl font-extrabold">
          The line
        </h2>
        <p className="text-ink-2">{lead}</p>
      </div>
      <ol className="flex flex-wrap gap-3" aria-label="Searches in the order they run">
        {active.map((run) => (
          <Stop key={run.id} run={run} place="Now" current={run.id === runId} />
        ))}
        {queued.slice(0, 6).map((run, index) => (
          <Stop key={run.id} run={run} place={ordinal(index + 1)} current={run.id === runId} />
        ))}
      </ol>
      {queued.length > 6 ? <p className="text-sm text-ink-2">and {queued.length - 6} more after these.</p> : null}
    </section>
  );
}
