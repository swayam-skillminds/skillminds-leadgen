import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { healthQuery } from "../api/queries";

type Level = "ok" | "attention" | "down" | "checking";

// Told apart by shape (A.4): a filled dot, a triangle, a crossed circle, a ring.
function StatusGlyph({ level }: { level: Level }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" className="shrink-0">
      {level === "ok" ? <circle cx="6" cy="6" r="4.5" fill="currentColor" /> : null}
      {level === "attention" ? (
        <>
          <path d="M6 1.2 11 10.5H1z" fill="none" stroke="currentColor" />
          <path d="M6 4.5v3M6 8.6v.9" stroke="currentColor" strokeWidth="1.2" />
        </>
      ) : null}
      {level === "down" ? (
        <>
          <circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" />
          <path d="M3.5 3.5l5 5" stroke="currentColor" strokeWidth="1.2" />
        </>
      ) : null}
      {level === "checking" ? <circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" strokeDasharray="2 2" /> : null}
    </svg>
  );
}

/** The system status indicator, present everywhere (A.7): worker, mode, problems, from /health. */
export function StatusIndicator() {
  const health = useQuery(healthQuery);
  let level: Level = "checking";
  let label = "Checking";
  let detail = "Asking the API for its health";
  if (health.isError) {
    level = "down";
    label = "API unreachable";
    detail = health.error.message;
  } else if (health.data) {
    const problems = Object.entries(health.data.checks).filter(([, check]) => check.status !== "ok");
    const mode = health.data.mode === "server" ? "Server" : "Local";
    if (health.data.status === "ok") {
      level = "ok";
      label = `${mode}: all ok`;
    } else if (health.data.status === "degraded") {
      level = "attention";
      label = `${mode}: ${problems.length} ${problems.length === 1 ? "problem" : "problems"}`;
    } else {
      level = "down";
      label = `${mode}: down`;
    }
    detail = problems.length
      ? problems.map(([name, check]) => `${name}: ${check.detail}`).join("; ")
      : "Database, browser, disk, keys and worker are all ok";
  }
  return (
    <Link
      to="/settings/system"
      className="flex min-h-8 items-center gap-1.5 rounded-fb px-2 text-[0.8125rem] hover:bg-paper-2"
      title={detail}
      aria-label={`System status: ${label}. ${detail}`}
      data-status={level}
    >
      <StatusGlyph level={level} />
      <span className="max-sm:sr-only">{label}</span>
    </Link>
  );
}
