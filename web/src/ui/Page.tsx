import type { ReactNode } from "react";

/** The page's measure: a max-width column with the shell's gutters. Full-bleed sections
 * (the welcome page) skip it and use it inside their own bands. */
export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-[76rem] px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function PageTitle({ children, lead }: { children: ReactNode; lead?: ReactNode }) {
  return (
    <header className="mb-8">
      <h1 className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] tracking-[-0.015em] leading-[1.02] font-extrabold">{children}</h1>
      {lead ? <p className="mt-3 max-w-[60ch] text-lg text-ink-2">{lead}</p> : null}
    </header>
  );
}
