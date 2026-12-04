import { useQuery } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { motion } from "motion/react";
import { Button, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { Wordmark } from "../brand/Mark";
import { PRODUCT_NAME } from "../brand/name";
import { springs } from "../motion/tokens";
import { queueQuery } from "../run/queries";
import { ThemeSwitch } from "../theme/ThemeSwitch";
import { Toasts } from "../ui/toast";
import { InboxBell } from "./InboxBell";
import { SoundSwitch } from "./SoundSwitch";
import { StatusIndicator } from "./StatusIndicator";

// Global navigation (A.7).
export const NAV = [
  { to: "/", label: "Home" },
  { to: "/projects", label: "Projects" },
  { to: "/new", label: "New search" },
  { to: "/lists", label: "Lists" },
  { to: "/sources", label: "Sources" },
  { to: "/settings", label: "Settings" },
] as const;

function NavLinks({ onNavigate, stacked = false, pill }: { onNavigate?: () => void; stacked?: boolean; pill: string }) {
  return (
    <>
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          activeOptions={{ exact: item.to === "/" }}
          onClick={onNavigate}
          className={[
            "press relative flex min-h-10 items-center rounded-pill px-3.5 text-[0.9375rem] font-semibold text-ink-2 hover:bg-paper-2 hover:text-ink aria-[current=page]:text-on-navy aria-[current=page]:hover:bg-transparent",
            stacked ? "w-full" : "",
          ].join(" ")}
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                // The pill springs from link to link (shared layout).
                <motion.span layoutId={pill} className="absolute inset-0 rounded-pill bg-navy" transition={springs.snappy} aria-hidden="true" />
              ) : null}
              <span className="relative">{item.label}</span>
            </>
          )}
        </Link>
      ))}
    </>
  );
}

/** The header's mark: it draws itself in once per session, and hunts for the next tile while
 * a search runs (GET /queue, polled gently; the run page and Home poll it faster). */
function HeaderMark() {
  const queue = useQuery({ ...queueQuery, refetchInterval: 10_000 });
  const running = (queue.data?.active.length ?? 0) > 0;
  return (
    // Named by its content (the wordmark's spoken name), not aria-label: the binocular "oo"
    // splits the visible letters, and a label must contain the visible text (axe).
    <Link to="/" className="fb-mark-link press mr-2 flex min-h-10 items-center rounded-md">
      <Wordmark size={30} compact motion={running ? "working" : "entrance"} spoken={`${PRODUCT_NAME} home${running ? " (a search is running)" : ""}`} />
    </Link>
  );
}

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-30 focus:rounded-pill focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold"
      >
        Skip to content
      </a>
      <header data-shell className="sticky top-0 z-20 border-b-2 border-rule sunlit">
        <div className="mx-auto flex max-w-[76rem] items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6">
          <HeaderMark />
          <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
            <NavLinks pill="nav-pill" />
          </nav>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <StatusIndicator />
            <InboxBell />
            <div className="hidden items-center gap-2 lg:flex">
              <SoundSwitch />
              <ThemeSwitch />
            </div>
            <DialogTrigger>
              <Button
                className="press flex min-h-10 items-center gap-2 rounded-pill border-2 border-ink bg-surface px-3.5 text-[0.9375rem] font-semibold data-[hovered]:bg-paper-2 lg:hidden"
                aria-label="Menu"
              >
                <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
                  <path d="M3 6h14M3 10h14M3 14h9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <span className="max-sm:sr-only">Menu</span>
              </Button>
              <Popover placement="bottom end" offset={10} className="fb-popover w-64 rounded-lg border-2 border-ink bg-surface p-3 shadow-lift">
                <Dialog aria-label="Menu" className="outline-none">
                  {({ close }) => (
                    <div className="flex flex-col gap-3">
                      <nav aria-label="Main" className="flex flex-col gap-0.5 md:hidden">
                        <NavLinks onNavigate={close} stacked pill="menu-pill" />
                      </nav>
                      <div className="sm:hidden">
                        <StatusIndicator showLabel />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 border-t-2 border-rule pt-3 md:border-t-0 md:pt-0">
                        <ThemeSwitch showLabels />
                        <SoundSwitch showLabel />
                      </div>
                    </div>
                  )}
                </Dialog>
              </Popover>
            </DialogTrigger>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex w-full flex-1 flex-col outline-none">
        <Outlet />
      </main>
      <Toasts />
      <footer className="border-t-2 border-rule bg-paper-2">
        <div className="mx-auto flex max-w-[76rem] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 text-sm text-ink-2 sm:px-6">
          <Wordmark size={22} />
          <p>Free public sources only. No logins scraped. Your keys never leave your machine.</p>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-4 gap-y-1 sm:ml-auto">
            <Link to="/welcome" className="link-draw inline-flex min-h-6 items-center font-semibold text-ink">
              Take the tour
            </Link>
            <Link to="/specimen" className="link-draw inline-flex min-h-6 items-center font-semibold text-ink">
              Style guide
            </Link>
            <a href="/api/v1/docs" className="link-draw inline-flex min-h-6 items-center font-semibold text-ink">
              API docs
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
