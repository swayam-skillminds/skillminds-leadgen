import { useQuery } from "@tanstack/react-query";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { healthQuery, presetsQuery } from "../api/queries";
import { Pip, type PipState } from "../brand/Pip";
import { LeadTypeIcon } from "../brand/Illustrations";
import { accentStyle, type Accent } from "../grid/accents";
import { formatDateTime } from "../lib/format";
import { BriefInput } from "../ui/BriefInput";
import { buttonClass } from "../ui/buttons";
import { Container, PageTitle } from "../ui/Page";

/** A part of the app whose screen arrives in a later phase: say so kindly, with a way on. */
export function NotBuilt({ title, phase, what }: { title: string; phase: string; what: string }) {
  return (
    <Container className="py-12">
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <Pip state="thinking" size={140} />
        <div>
          <PageTitle lead={`This part of the map is still being drawn. ${what} arrive in a coming update.`}>{title}</PageTitle>
          <div className="-mt-4 flex flex-wrap items-center gap-4">
            <Link to="/" className={buttonClass("primary")}>
              Back to Home
            </Link>
            <span className="text-sm text-ink-2" title="The build phase that adds this screen">
              Planned for {phase}
            </span>
          </div>
        </div>
      </div>
    </Container>
  );
}

/** A playful 404: Pip lost on the map, with the way home. */
export function NotFound() {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center py-16 text-center">
      <div className="relative">
        <div aria-hidden="true" className="absolute inset-x-[-3rem] bottom-2 grid grid-cols-5 gap-1.5 opacity-80">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i} className={`h-8 rounded-tile ${i === 7 ? "border-2 border-dashed border-tangerine-deep" : "border border-rule bg-surface"}`} />
          ))}
        </div>
        <Pip state="oops" size={180} className="relative" />
      </div>
      <h1 className="mt-8 font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] leading-[1.02] font-extrabold">Page not found</h1>
      <p className="mt-3 max-w-[44ch] text-lg text-ink-2">We looked everywhere on the map. This page isn’t on it.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className={buttonClass("primary")}>
          Go to Home
        </Link>
        <Link to="/new" className={buttonClass("secondary")}>
          Start a new search
        </Link>
      </div>
    </Container>
  );
}

/** When a screen throws while rendering: what failed and a way back, never a blank page. */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <Container className="flex flex-1 flex-col items-start gap-6 py-12 sm:flex-row sm:items-center">
      <Pip state="oops" size={140} />
      <div role="alert">
        <PageTitle lead="Something broke while drawing this page. Your searches and data are safe.">This page hit a snag</PageTitle>
        <p className="-mt-4 mb-6 max-w-[60ch] font-mono text-sm text-ink-2 [overflow-wrap:anywhere]">{error instanceof Error ? error.message : String(error)}</p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className={buttonClass("primary")}
            onClick={() => {
              reset();
              void router.invalidate();
            }}
          >
            Try again
          </button>
          <Link to="/" className={buttonClass("secondary")}>
            Go to Home
          </Link>
        </div>
      </div>
    </Container>
  );
}

const PRESET_ACCENTS: Accent[] = ["tangerine", "sky", "mint", "sunflower"];

/** New search. The guided builder is UI-2; until then the brief is kept and the real
 * ready-made searches (GET /presets) are shown. */
export function NewSearch({ brief }: { brief?: string }) {
  const presets = useQuery(presetsQuery);
  return (
    <Container className="py-12">
      <PageTitle lead="Tell Pip who you’re looking for, or start from a ready-made search.">New search</PageTitle>
      <div className="max-w-3xl">
        <BriefInput key={brief ?? ""} defaultValue={brief ?? ""} tail="none" />
      </div>
      {brief ? (
        <div className="mt-6 flex max-w-3xl items-start gap-4 rounded-lg border-2 border-rule bg-paper-2 p-5" role="status">
          <Pip state="thinking" size={64} />
          <p className="text-ink-2">
            Got it: <span className="font-semibold text-ink">“{brief}”</span>. The step-by-step search builder that turns this into a
            plan lands in the next update. Until then, ready-made searches below run from the command line.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="ready-made-title" className="mt-14 scroll-mt-24" id="ready-made">
        <h2 id="ready-made-title" className="font-display text-3xl font-extrabold">
          Ready-made searches
        </h2>
        <p className="mt-2 max-w-[60ch] text-ink-2">Each one is a complete search someone already set up: places, kinds of business and sources.</p>
        {presets.isPending ? <p className="mt-6 text-ink-2">Fetching the ready-made searches</p> : null}
        {presets.isError ? (
          <div role="alert" className="mt-6 flex items-center gap-4">
            <Pip state="oops" size={64} />
            <p>
              Couldn’t load the ready-made searches: {presets.error.message}{" "}
              <button type="button" className={buttonClass("quiet")} onClick={() => presets.refetch()}>
                Try again
              </button>
            </p>
          </div>
        ) : null}
        {presets.data && presets.data.length === 0 ? <p className="mt-6 text-ink-2">No ready-made searches are installed.</p> : null}
        {presets.data && presets.data.length > 0 ? (
          <ul className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {presets.data.map((preset, i) => (
              <li
                key={preset.file}
                className="sticker flex flex-col gap-3 rounded-lg bg-surface p-5"
                style={{ ...accentStyle(PRESET_ACCENTS[i % PRESET_ACCENTS.length]), rotate: `${[-1.2, 0.8, -0.6][i % 3]}deg` }}
              >
                <span className="flex size-14 items-center justify-center rounded-md bg-accent-soft">
                  <LeadTypeIcon kind="local_business" size={40} />
                </span>
                <h3 className="font-display text-xl font-bold">{preset.name ?? preset.file}</h3>
                <p className="text-ink-2">
                  {[preset.places?.join(", "), preset.country].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-auto font-mono text-[0.8125rem] text-ink-2 [overflow-wrap:anywhere]">
                  python run.py --config presets/{preset.file}
                </p>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </Container>
  );
}

const STATUS_POSE: Record<string, PipState> = { ok: "idle", degraded: "thinking", down: "oops" };

/** Settings → System: the target of the status indicator, straight from /health. */
export function SystemPage() {
  const health = useQuery(healthQuery);
  return (
    <Container className="py-12">
      <div className="flex items-center gap-5">
        <Pip state={health.isError ? "oops" : health.data ? (STATUS_POSE[health.data.status] ?? "idle") : "thinking"} size={96} />
        <PageTitle>System</PageTitle>
      </div>
      {health.isPending ? <p className="text-ink-2">Checking the system</p> : null}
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
          <div className="max-w-3xl overflow-x-auto rounded-lg border-2 border-rule bg-surface">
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
                    Detail
                  </th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(health.data.checks).map(([name, check]) => (
                  <tr key={name} className="border-b border-rule align-top last:border-b-0">
                    <th scope="row" className="px-4 py-2.5 font-normal capitalize">
                      {name}
                    </th>
                    <td className="px-4 py-2.5">{check.status}</td>
                    <td className="px-4 py-2.5 [overflow-wrap:anywhere]">{check.detail}</td>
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
