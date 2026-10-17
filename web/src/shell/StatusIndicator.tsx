import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { healthQuery } from "../api/queries";
import { PipFace, type Mood } from "../brand/PipFace";

const HALO: Record<Mood, string> = {
  ok: "bg-mint-soft",
  attention: "bg-sunflower-soft",
  down: "bg-tangerine-soft",
  checking: "bg-paper-2",
};

/** The system status, present everywhere (A.7): worker, mode and problems from /health.
 * Pip's face mirrors it: happy, worried, knocked out, or still checking. */
export function StatusIndicator() {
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
      label = `${mode}: ${problems.length} ${problems.length === 1 ? "problem" : "problems"}`;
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
      className={`press flex min-h-10 items-center gap-2 rounded-pill py-1 pr-3 pl-1 text-[0.8125rem] font-semibold hover:shadow-sm max-sm:pr-1 ${HALO[mood]}`}
      title={detail}
      aria-label={`System status: ${label}. ${detail}`}
      data-status={mood}
    >
      <PipFace mood={mood} size={28} />
      <span className="max-sm:sr-only">{label}</span>
    </Link>
  );
}
