import { useQuery } from "@tanstack/react-query";
import { healthQuery } from "../api/queries";
import { Pip, type PipState } from "../brand/Pip";
import { formatDateTime } from "../lib/format";
import { SettingsFrame } from "../settings/Frame";
import { Panel, Pill, Problem, Skeleton, type Tone } from "../ui/kit";

const STATUS_POSE: Record<string, PipState> = {
  ok: "idle",
  degraded: "thinking",
  down: "oops",
};
export const CHECK_TONE: Record<string, Tone> = {
  ok: "good",
  warn: "warn",
  fail: "bad",
};

// What to do about a check that isn't ok, in plain words (the detail column keeps the API's text).
export const FIX: Record<string, string> = {
  worker: "Searches wait in the queue until a worker runs. Start one with: python -m leadscraper worker",
  browser: "Some sources need Chromium. Install it with: playwright install chromium",
  disk: "Free some disk space, or set a shorter retention in Settings.",
  database: "The engine can’t open its database. Check the data folder and restart the API.",
  keys: "Some sources need a key. Add it in Settings, Keys.",
};

export type Check = {
  status: string;
  detail: string;
  workers?: {
    name: string;
    status: string;
    run_id: number | null;
    heartbeat_at: string;
  }[];
};

/** The workers /health saw alive in the last minutes: what each is doing. */
function Workers({ check }: { check: Check | undefined }) {
  const workers = check?.workers ?? [];
  return (
    <Panel title="Worker" lead="The worker runs the searches you start; the app itself never scrapes." headingLevel={2} testId="workers">
      {workers.length ? (
        <ul className="grid gap-2">
          {workers.map((w) => (
            <li key={w.name} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Pill tone="good">Running</Pill>
              <span className="font-mono text-sm [overflow-wrap:anywhere]">{w.name}</span>
              <span className="text-sm text-ink-2">
                {w.run_id ? `working on search ${w.run_id}` : "waiting for a search"}, last heard from{" "}
                <time dateTime={w.heartbeat_at}>{formatDateTime(w.heartbeat_at)}</time>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex flex-wrap items-center gap-3">
          <Pill tone="warn">No worker</Pill>
          <span>{FIX.worker}</span>
        </p>
      )}
    </Panel>
  );
}

/** Settings → System: the target of the status indicator, straight from /health. */
export function SystemPage() {
  const health = useQuery(healthQuery);
  const checks = (health.data?.checks ?? {}) as Record<string, Check>;
  return (
    <SettingsFrame section="/settings/system" title="System" lead="Health, version and mode, checked by the API every few seconds.">
      {health.isPending ? <Skeleton className="h-64" label="Checking the system" /> : null}
      {health.isError ? <Problem title="Couldn’t reach the API." error={health.error} onRetry={() => void health.refetch()} /> : null}
      {health.data ? (
        <>
          <div className="flex flex-wrap items-center gap-5">
            <Pip state={STATUS_POSE[health.data.status] ?? "idle"} size={88} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="font-semibold">Version</dt>
              <dd className="font-mono">{health.data.version}</dd>
              <dt className="font-semibold">Mode</dt>
              <dd>{health.data.mode === "server" ? "Server (keys come from the server’s environment)" : "Local (this computer)"}</dd>
              <dt className="font-semibold">Checked</dt>
              <dd>
                <time dateTime={health.data.time}>{formatDateTime(health.data.time)}</time>
              </dd>
            </dl>
          </div>
          <Workers check={checks.worker} />
          <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Health checks</caption>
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
                {Object.entries(checks).map(([name, check]) => (
                  <tr key={name} className="border-b border-rule align-top last:border-b-0">
                    <th scope="row" className="px-4 py-2.5 font-normal capitalize">
                      {name}
                    </th>
                    <td className="px-4 py-2.5">
                      <Pill tone={CHECK_TONE[check.status] ?? "neutral"}>
                        {check.status === "ok" ? "all good" : check.status === "warn" ? "needs a look" : check.status}
                      </Pill>
                    </td>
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
    </SettingsFrame>
  );
}
