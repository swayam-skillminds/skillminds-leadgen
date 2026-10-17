import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { healthQuery } from "../api/queries";
import { PipFace, type Mood } from "../brand/PipFace";

// Quiet unless something needs you: a plain pill when all is well or a check only warns,
// a stronger fill when the engine is down.
const HALO: Record<Mood, string> = {
  ok: "bg-paper-2",
  attention: "bg-paper-2 ring-2 ring-sunflower ring-inset",
  down: "bg-tangerine-soft ring-2 ring-tangerine ring-inset",
  checking: "bg-paper-2",
};

// What each check is called in plain words, for the pill.
const CHECK_NAMES: Record<string, string> = {
  worker: "worker is off",
  browser: "browser missing",
  database: "database problem",
  disk: "disk nearly full",
  keys: "a key is missing",
};

/** The system status, present everywhere (A.7): worker, mode and problems from /health.
 * Pip's face mirrors it: happy, worried, knocked out, or still checking. */
export function StatusIndicator({ showLabel = false }: { showLabel?: boolean }) {
  const health = useQuery(healthQuery);
  let mood: Mood = "checking";
  let label = "Checking";
  let detail = "Asking the engine how it is";
  if (health.isError) {
    mood = "down";
    label = "API unreachable";
    detail = health.error.message;
  } else if (health.data) {
    const problems = Object.entries(health.data.checks).filter(([, check]) => check.status !== "ok");
    const mode = health.data.mode === "server" ? "Server" : "Local";
    if (health.data.status === "ok") {
      mood = "ok";
      label = `${mode}: all ok`;
    } else if (health.data.status === "degraded") {
      mood = "attention";
      // One problem is named; several are counted. The System page says what to do.
      label =
        problems.length === 1
          ? `${mode}: ${CHECK_NAMES[problems[0][0]] ?? `${problems[0][0]} needs a look`}`
          : `${mode}: ${problems.length} things need a look`;
    } else {
      mood = "down";
      label = `${mode}: down`;
    }
    detail = problems.length
      ? problems.map(([name, check]) => `${name}: ${check.detail}`).join("; ")
      : "Database, browser, disk, keys and worker are all ok";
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
