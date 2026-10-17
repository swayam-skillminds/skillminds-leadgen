import { Link, Outlet } from "@tanstack/react-router";
import { Button, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { Wordmark } from "../brand/Mark";
import { PRODUCT_NAME } from "../brand/name";
import { ThemeSwitch } from "../theme/ThemeSwitch";
import { InboxBell } from "./InboxBell";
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

const navLink =
  "flex min-h-8 items-center rounded-fb px-2.5 text-sm text-ink-2 hover:bg-paper-2 hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-navy aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-[0.4rem]";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      {NAV.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className={navLink}
          activeOptions={{ exact: item.to === "/" }}
          onClick={onNavigate}
        >
          {item.label}
        </Link>
      ))}
    </>
  );
}

export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-fb focus:bg-paper focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <header className="border-b border-rule">
        <div className="mx-auto flex max-w-[90rem] items-center gap-4 px-4 py-2 sm:px-6">
          <Link to="/" className="flex min-h-8 items-center rounded-fb" aria-label={`${PRODUCT_NAME} home`}>
            <Wordmark size={20} />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-0.5 md:flex">
            <NavLinks />
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <StatusIndicator />
            <InboxBell />
            <div className="hidden lg:block">
              <ThemeSwitch />
            </div>
            <DialogTrigger>
              <Button
                className="flex min-h-8 items-center rounded-fb border border-rule-strong px-2.5 text-sm outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy lg:hidden"
                aria-label="Menu"
              >
                Menu
              </Button>
              <Popover placement="bottom end" className="w-56 rounded-fb border border-rule-strong bg-paper p-2">
                <Dialog aria-label="Menu" className="outline-none">
                  {({ close }) => (
                    <div className="flex flex-col gap-2">
                      <nav aria-label="Main" className="flex flex-col md:hidden">
                        <NavLinks onNavigate={close} />
                      </nav>
                      <ThemeSwitch />
                    </div>
                  )}
                </Dialog>
              </Popover>
            </DialogTrigger>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 outline-none sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
