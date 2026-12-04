import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { healthQuery } from "../api/queries";
import { PipFace, type Mood } from "../brand/PipFace";

// Quiet unless something needs you: a plain pill when all is well or a check only warns,
// a stronger fill when the engine is down.
const HALO: Record<Mood, string> = {
  ok: "bg-surface ring-2 ring-rule ring-inset",
  attention: "bg-surface ring-2 ring-sunflower ring-inset",
  down: "bg-tangerine-soft ring-2 ring-tangerine ring-inset",
  checking: "bg-surface ring-2 ring-rule ring-inset",
};

// What each check is called in plain words, for the pill.
const CHECK_NAMES: Record<string, string> = {
  worker: "Worker is off",
  browser: "Browser missing",
  database: "Database problem",
  disk: "Disk nearly full",
  keys: "A key is missing",
};

/** The system status, present everywhere (A.7): worker, mode and problems from /health.
 * Pip's face mirrors it: happy, worried, knocked out, or still checking. */
export function StatusIndicator({ showLabel = false }: { showLabel?: boolean }) {
  const health = useQuery(healthQuery);
  let mood: Mood = "checking";
  let label = "Checking…";
  let detail = "Asking the engine how it is";
  if (health.isError) {
    mood = "down";
    label = "API unreachable";
    detail = health.error.message;
  } else if (health.data) {
    const problems = Object.entries(health.data.checks).filter(([, check]) => check.status !== "ok");
    // Where it runs goes in the tooltip; the pill says how things are, in plain words.
    const where = health.data.mode === "server" ? "Running on a server." : "Running on this computer.";
    if (health.data.status === "ok") {
      mood = "ok";
      label = "All good";
    } else if (health.data.status === "degraded") {
      mood = "attention";
      // One problem is named; several are counted. The System page says what to do.
      label =
        problems.length === 1
          ? (CHECK_NAMES[problems[0][0]] ?? `${problems[0][0]} needs a look`)
          : `${problems.length} things need a look`;
    } else {
      mood = "down";
      label = "Not working";
    }
    detail = `${where} ${
      problems.length ? problems.map(([name, check]) => `${name}: ${check.detail}`).join("; ") : "Database, browser, disk, keys and worker are all ok"
    }`;
  }
  return (
    <Link
      to="/settings/system"
      className={`press flex min-h-10 items-center gap-2 rounded-pill py-1 pr-3 pl-1 text-[0.8125rem] font-semibold hover:shadow-sm ${showLabel ? "" : "max-sm:pr-1"} ${HALO[mood]}`}
      title={detail}
      aria-label={`System status: ${label}. ${detail}`}
      data-status={mood}
    >
      <PipFace mood={mood} size={28} />
      <span className={`sm:min-w-[9.5rem] ${showLabel ? "" : "max-sm:sr-only"}`}>{label}</span>
    </Link>
  );
}
