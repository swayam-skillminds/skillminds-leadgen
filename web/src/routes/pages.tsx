import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Pip } from "../brand/Pip";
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
      <h1 className="mt-8 font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] tracking-[-0.015em] leading-[1.02] font-extrabold">Page not found</h1>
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

