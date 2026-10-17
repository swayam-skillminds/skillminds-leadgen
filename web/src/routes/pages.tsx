import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { healthQuery } from "../api/queries";
import { formatDateTime } from "../lib/format";

export function PageTitle({ children }: { children: React.ReactNode }) {
  return <h1 className="mb-4 text-2xl font-semibold">{children}</h1>;
}

/** Home (A.7). The Start strip and the status board come in UI-2 and UI-5. */
export function Home() {
  return (
    <>
      <PageTitle>Home</PageTitle>
      <p className="max-w-prose text-ink-2">
        The start strip and the status board are built in later phases. Until then, searches run from the command line
        or the API.
      </p>
    </>
  );
}

/** A section of the navigation whose screen is a later phase. */
export function NotBuilt({ title, phase }: { title: string; phase: string }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      <p className="max-w-prose text-ink-2">This screen is built in {phase}.</p>
    </>
  );
}

export function NotFound() {
  return (
    <>
      <PageTitle>Page not found</PageTitle>
      <p className="max-w-prose text-ink-2">
        Nothing lives at this address. <Link to="/" className="text-ink underline underline-offset-2">Go to Home</Link>.
      </p>
    </>
  );
}

/** Settings → System: the target of the status indicator, straight from /health. */
export function SystemPage() {
  const health = useQuery(healthQuery);
  return (
    <>
      <PageTitle>System</PageTitle>
      {health.isPending ? <p className="text-ink-2">Checking the system</p> : null}
      {health.isError ? (
        <div role="alert" className="max-w-prose">
          <p>{health.error.message}</p>
          <button type="button" onClick={() => health.refetch()} className="mt-2 underline underline-offset-2">
            Check again
          </button>
        </div>
      ) : null}
      {health.data ? (
        <>
          <p className="mb-4 text-ink-2">
            Version {health.data.version}, {health.data.mode === "server" ? "server" : "local"} mode. Checked{" "}
            <time dateTime={health.data.time}>{formatDateTime(health.data.time)}</time>.
          </p>
          <div className="max-w-3xl overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-rule-strong text-left">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Check
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Status
                </th>
                <th scope="col" className="py-2 font-semibold">
                  Detail
                </th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(health.data.checks).map(([name, check]) => (
                <tr key={name} className="border-b border-rule align-top">
                  <th scope="row" className="py-2 pr-4 font-normal capitalize">
                    {name}
                  </th>
                  <td className="py-2 pr-4">{check.status}</td>
                  <td className="py-2 [overflow-wrap:anywhere]">{check.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      ) : null}
    </>
  );
}
