import { useQuery } from "@tanstack/react-query";
import { healthQuery } from "../api/queries";
import { Pip, type PipState } from "../brand/Pip";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { Container, PageTitle } from "../ui/Page";

const STATUS_POSE: Record<string, PipState> = { ok: "idle", degraded: "thinking", down: "oops" };

// What to do about a check that isn't ok, in plain words (the detail column keeps the API's text).
const FIX: Record<string, string> = {
  worker: "Searches wait in the queue until a worker runs. Start one with: python -m leadscraper worker",
  browser: "Some sources need Chromium. Install it with: playwright install chromium",
  disk: "Free some disk space, or set a shorter retention in Settings.",
  database: "The engine can’t open its database. Check the data folder and restart the API.",
  keys: "Some sources need a key. Add it in Settings, Keys.",
};

/** Settings → System: the target of the status indicator, straight from /health. */
export function SystemPage() {
  const health = useQuery(healthQuery);
  return (
    <Container className="py-12">
      <div className="flex items-center gap-5">
        <Pip state={health.isError ? "oops" : health.data ? (STATUS_POSE[health.data.status] ?? "idle") : "thinking"} size={96} />
        <PageTitle>System</PageTitle>
      </div>
      {health.isPending ? <p className="text-ink-2">Checking the system…</p> : null}
      {health.isError ? (
        <div role="alert" className="max-w-prose">
          <p>{health.error.message}</p>
          <button type="button" onClick={() => health.refetch()} className={buttonClass("quiet")}>
            Check again
          </button>
        </div>
      ) : null}
      {health.data ? (
        <>
          <p className="mb-6 text-ink-2">
            Version {health.data.version}, {health.data.mode === "server" ? "server" : "local"} mode. Checked{" "}
            <time dateTime={health.data.time}>{formatDateTime(health.data.time)}</time>.
          </p>
          <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-rule bg-paper-2 text-left">
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Check
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    What to do
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(health.data.checks).map(([name, check]) => (
                  <tr key={name} className="border-b border-rule align-top last:border-b-0">
                    <th scope="row" className="px-4 py-2.5 font-normal capitalize">
                      {name}
                    </th>
                    <td className="px-4 py-2.5">{check.status === "ok" ? "all good" : check.status === "warn" ? "needs a look" : check.status}</td>
                    <td className="px-4 py-2.5 [overflow-wrap:anywhere]">{check.status === "ok" ? "Nothing" : (FIX[name] ?? "See the details")}</td>
                    <td className="px-4 py-2.5 text-ink-2 [overflow-wrap:anywhere]">
                      {/* The engine's own wording (paths, versions) stays one click away. */}
                      <details>
                        <summary className="cursor-pointer font-semibold text-ink">Show</summary>
                        <span className="mt-1 block font-mono text-[0.8125rem]">{check.detail}</span>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Container>
  );
}
