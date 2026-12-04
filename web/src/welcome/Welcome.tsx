import { lazy, Suspense, useEffect, useState } from "react";
import { Annotate, ScribbleArrow } from "../brand/Annotate";
import { PRODUCT_NAME } from "../brand/name";
import { Pip, type PipState } from "../brand/Pip";
import { accentStyle } from "../grid/accents";
import { BriefInput } from "../ui/BriefInput";
import { buttonClass } from "../ui/buttons";
import { TypedText } from "../motion/Typed";
import { Container } from "../ui/Page";

// The welcome page (UI-REDESIGN-PROMPT A.7): the front door for a first-time visitor and
// always at /welcome. Persuade mode: the notebook world carries the page. Every number on
// it is real or absent; the example map and workbook carry none and say "Example".
const Sections = lazy(() =>
  import("./Sections").then((m) => ({
    default: ({ onLeave }: { onLeave: () => void }) => (
      <>
        <m.Story />
        <m.Finds />
        <m.Trust />
        <m.Close onLeave={onLeave} />
      </>
    ),
  })),
);

export const WELCOMED_KEY = "fieldbook.welcomed";

export function hasBeenWelcomed(): boolean {
  try {
    return localStorage.getItem(WELCOMED_KEY) === "yes";
  } catch {
    return false;
  }
}

export function markWelcomed() {
  try {
    localStorage.setItem(WELCOMED_KEY, "yes");
  } catch {
    // a private window: the tour shows again next time, which is harmless
  }
}

function Hero({ onLeave }: { onLeave: () => void }) {
  const [pose, setPose] = useState<PipState>("idle");
  return (
    <section aria-labelledby="hero-title" className="graph-paper relative overflow-hidden border-b-2 border-rule">
      <Container className="grid items-center gap-x-6 gap-y-8 pt-12 pb-16 lg:grid-cols-12 lg:pt-20 lg:pb-24">
        <div className="relative lg:col-span-7">
          <Pip state={pose} size={92} className="absolute -top-6 right-0 lg:hidden" />
          <h1 id="hero-title" className="font-display text-display font-extrabold tracking-[-0.02em] max-lg:pr-24">
            {/* "customers" types itself in once per session, then Pip's pen circles it. */}
            Find your next{" "}
            <Annotate delay={0.75}>
              <TypedText text="customers" once="welcome:hero" delay={0.2} />
            </Annotate>
          </h1>
          <p className="mt-6 max-w-[46ch] text-xl text-ink-2">
            Tell {PRODUCT_NAME} who you’re looking for. It explores free public maps, directories and registers, then hands you
            a workbook full of businesses to contact.
          </p>
          <div className="mt-8 max-w-2xl">
            <BriefInput
              onActivity={(typing) => setPose(typing ? "thinking" : "idle")}
              onSubmitted={() => {
                setPose("exploring");
                onLeave();
              }}
            />
          </div>
        </div>
        <div className="relative hidden lg:col-span-5 lg:block" aria-hidden="true">
          <div className="relative mx-auto flex w-fit flex-col items-center">
            <span className="absolute top-40 -left-28 rotate-[-8deg] font-display text-2xl font-bold text-tangerine-deep">start here</span>
            <ScribbleArrow className="absolute top-52 -left-36 h-24 w-36" />
            <Pip state={pose} size={270} />
            <div className="-mt-6 flex gap-2">
              {(["tangerine", "mint", "sky"] as const).map((accent, i) => (
                <span
                  key={accent}
                  className="sticker block size-16 rounded-md"
                  style={{ ...accentStyle(accent), background: `var(--fb-${accent})`, transform: `rotate(${[-6, 3, -2][i]}deg) translateY(${[4, 0, 6][i]}px)` }}
                />
              ))}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export function Welcome({ firstVisit = false, onDone }: { firstVisit?: boolean; onDone?: () => void }) {
  // The tour counts as seen once the visitor moves on from it.
  const leave = () => markWelcomed();
  useEffect(() => (firstVisit ? () => markWelcomed() : undefined), [firstVisit]);
  return (
    <div className="flex flex-col">
      {firstVisit ? (
        <div className="border-b-2 border-rule bg-sunflower-soft">
          <Container className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <p className="min-w-0">New here? A short tour of {PRODUCT_NAME}.</p>
            <button
              type="button"
              className={buttonClass("quiet", "md", "min-h-10 shrink-0 text-sm")}
              onClick={() => {
                markWelcomed();
                onDone?.();
              }}
            >
              Skip to Home
            </button>
          </Container>
        </div>
      ) : null}
      <Hero onLeave={leave} />
      <Suspense fallback={<div className="min-h-[100dvh]" />}>
        <Sections onLeave={leave} />
      </Suspense>
    </div>
  );
}
