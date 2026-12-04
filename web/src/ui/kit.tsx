// Shared pieces for the operations screens (UI-5): an error panel, skeletons, empty states,
// section panels, a modal, a switch, text and select fields, and status pills. Styled from
// the tokens only; every state is said in words, never by colour alone.
import { motion } from "motion/react";
import { useId, type ReactNode } from "react";
import { Button, Dialog, FieldError, Heading, Input, Label, Modal, ModalOverlay, Switch, Text, TextField, type Key } from "react-aria-components";
import { Pip, type PipState } from "../brand/Pip";
import { PipSays } from "../motion/Typed";
import { springs } from "../motion/tokens";
import { buttonClass } from "./buttons";

export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** What failed, in the API's words, with a way to try again. */
export function Problem({ title, error, onRetry }: { title: string; error: Error | string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-ink bg-tangerine-soft p-5 text-ink">
      <Pip state="oops" size={64} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="[overflow-wrap:anywhere]">{typeof error === "string" ? error : error.message}</p>
      </div>
      {onRetry ? (
        <Button className={buttonClass("secondary")} onPress={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/** A loading block shaped like what will be there (never a spinner). */
export function Skeleton({ className = "h-24", label }: { className?: string; label: string }) {
  return <div className={`animate-pulse rounded-lg bg-paper-2 ${className}`} aria-busy="true" aria-label={label} role="status" />;
}

/** An empty state: Pip says the title in a speech bubble (typed in once per session), with
 * what to do next beneath it. Left-aligned on a ruled page, not a centred card. */
export function EmptyState({
  pose = "idle",
  title,
  children,
  action,
  heading = "h3",
  testId,
}: {
  pose?: PipState;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  /** The title's level in the page outline (h2 straight under a page title). */
  heading?: "h2" | "h3";
  testId?: string;
}) {
  return (
    <div className="ruled grid gap-4 rounded-lg border-2 border-dashed border-rule-strong px-5 py-7 sm:px-8" data-testid={testId}>
      <PipSays text={title} once={`empty:${title}`} pose={pose} size={88} heading={heading} />
      {children ? <div className="max-w-[56ch] text-ink-2 sm:pl-[6.25rem]">{children}</div> : null}
      {action ? <div className="flex flex-wrap gap-3 sm:pl-[6.25rem]">{action}</div> : null}
    </div>
  );
}

/** A titled section of a page: a soft card with a heading and optional actions. */
export function Panel({
  title,
  lead,
  actions,
  children,
  className = "",
  headingLevel = 2,
  id,
  testId,
}: {
  title: ReactNode;
  lead?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
  id?: string;
  testId?: string;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section
      className={`grid gap-4 rounded-xl border-2 border-rule bg-surface p-5 shadow-sm sm:p-6 ${className}`}
      aria-labelledby={id ? `${id}-title` : undefined}
      data-testid={testId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <H
            id={id ? `${id}-title` : undefined}
            className={headingLevel === 2 ? "font-display text-2xl font-extrabold tracking-[-0.01em]" : "font-display text-lg font-bold"}
          >
            {title}
          </H>
          {lead ? <div className="mt-1 max-w-[64ch] text-ink-2">{lead}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** A modal dialog with the app's pop and a title. Closing is Escape, the backdrop or a close slot. */
export function ModalShell({
  isOpen,
  onOpenChange,
  title,
  lead,
  children,
  testId,
  wide = false,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  testId?: string;
  wide?: boolean;
}) {
  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="fb-overlay fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
      <Modal className={`fb-pop w-full ${wide ? "max-w-[44rem]" : "max-w-[32rem]"} rounded-xl border-2 border-ink bg-surface text-ink shadow-lift`}>
        <Dialog className="grid max-h-[88dvh] gap-5 overflow-y-auto p-6 outline-none" data-testid={testId}>
          <div>
            <Heading slot="title" className="font-display text-2xl font-extrabold">
              {title}
            </Heading>
            {lead ? <p className="mt-1 text-ink-2">{lead}</p> : null}
          </div>
          {children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** A physical-feeling switch: the knob slides across; on/off is its checked state. */
export function Toggle({
  isSelected,
  onChange,
  children,
  description,
  isDisabled,
}: {
  isSelected: boolean;
  onChange: (next: boolean) => void;
  children: ReactNode;
  description?: ReactNode;
  isDisabled?: boolean;
}) {
  return (
    <Switch
      isSelected={isSelected}
      onChange={onChange}
      isDisabled={isDisabled}
      className="group flex cursor-pointer items-start gap-3 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-55"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-7 w-12 shrink-0 items-center rounded-pill border-2 border-ink bg-paper-2 px-0.5 transition-colors duration-200 group-data-[selected]:bg-navy group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-navy"
      >
        <span className="knob-spring size-5 rounded-pill border-2 border-ink bg-surface shadow-sm group-data-[selected]:translate-x-5" />
      </span>
      <span className="grid gap-0.5">
        <span className="font-semibold">{children}</span>
        {description ? <span className="text-sm text-ink-2">{description}</span> : null}
      </span>
    </Switch>
  );
}

export const fieldInput =
  "shake-invalid min-h-11 w-full rounded-md border-2 border-rule-strong bg-paper px-3 text-[0.9375rem] text-ink placeholder:text-ink-2 outline-none data-[focused]:border-navy focus-visible:border-navy data-[invalid]:border-tangerine-deep";

export function TextInput({
  label,
  description,
  value,
  onChange,
  type = "text",
  isRequired,
  isInvalid,
  errorMessage,
  placeholder,
  autoComplete,
  inputMode,
  className = "",
  name,
  mono = false,
}: {
  label: ReactNode;
  description?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "password" | "url" | "email" | "number" | "time";
  isRequired?: boolean;
  isInvalid?: boolean;
  errorMessage?: string;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "numeric" | "decimal" | "text" | "url" | "email";
  className?: string;
  name?: string;
  mono?: boolean;
}) {
  return (
    <TextField
      value={value}
      onChange={onChange}
      type={type}
      isRequired={isRequired}
      isInvalid={isInvalid}
      name={name}
      className={`grid content-start gap-1.5 ${className}`}
    >
      <Label className="font-semibold">{label}</Label>
      {description ? (
        <Text slot="description" className="max-w-[60ch] text-sm text-ink-2">
          {description}
        </Text>
      ) : null}
      <Input className={`${fieldInput} ${mono ? "font-mono" : ""}`} placeholder={placeholder} autoComplete={autoComplete} inputMode={inputMode} spellCheck={false} />
      <FieldError className="text-sm font-semibold text-tangerine-deep">{errorMessage}</FieldError>
    </TextField>
  );
}

/** A native select (keyboard and screen readers know it), styled to the tokens. */
export function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  description,
  className = "",
}: {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  description?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {description ? (
        <p id={`${id}-help`} className="max-w-[60ch] text-sm text-ink-2">
          {description}
        </p>
      ) : null}
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={description ? `${id}-help` : undefined} className={fieldInput}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export type Tone = "neutral" | "good" | "warn" | "bad" | "info";
const TONES: Record<Tone, string> = {
  neutral: "bg-paper-2 text-ink",
  good: "bg-mint-soft text-ink",
  warn: "bg-sunflower-soft text-ink",
  bad: "bg-tangerine-soft text-ink",
  info: "bg-sky-soft text-ink",
};
const DOTS: Record<Tone, string> = {
  neutral: "border-ink-2",
  good: "bg-mint border-outline",
  warn: "bg-sunflower border-outline",
  bad: "bg-tangerine border-outline",
  info: "bg-sky border-outline",
};

/** A status pill: a word first, with a small dot that only adds colour. */
export function Pill({ tone = "neutral", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-0.5 text-[0.8125rem] font-semibold whitespace-nowrap ${TONES[tone]}`}>
      <span aria-hidden="true" className={`size-2 rounded-pill border ${DOTS[tone]}`} />
      {children}
    </span>
  );
}

/** A row of pressable filters (one chosen), for a page's own sections. */
export function SegmentButtons<T extends Key>({
  items,
  selected,
  onSelect,
  label,
}: {
  items: { id: T; label: string; count?: number }[];
  selected: T;
  onSelect: (id: T) => void;
  label: string;
}) {
  // One indicator per group slides to the chosen button (a shared layout id per mount).
  const indicator = useId();
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Button
          key={String(item.id)}
          aria-pressed={item.id === selected}
          onPress={() => onSelect(item.id)}
          className="press relative inline-flex min-h-10 items-center gap-2 rounded-pill border-2 border-ink bg-surface px-3.5 text-[0.9375rem] font-semibold not-aria-pressed:data-[hovered]:bg-paper-2 aria-pressed:text-on-navy"
        >
          {item.id === selected ? (
            <motion.span layoutId={indicator} className="absolute -inset-[2px] rounded-pill bg-navy" transition={springs.snappy} aria-hidden="true" />
          ) : null}
          <span className="relative">{item.label}</span>
          {item.count !== undefined ? <span className="relative rounded-pill bg-paper-2 px-1.5 font-mono text-[0.75rem] text-ink tabular">{item.count}</span> : null}
        </Button>
      ))}
    </div>
  );
}

/** A byte count the way a file manager says it (1.2 MB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

/** Saves a blob the browser already holds as a file (a bundle made in the page). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** UI-6 (A.10): on a phone, a desktop-first screen says so once, near its top. It still
 * works; the note only sets expectations. Hidden from md (768 px) up. */
export function LargeScreenNote({ what = "This screen" }: { what?: string }) {
  return (
    <p className="flex items-center gap-2 rounded-md border-2 border-rule bg-sky-soft px-3 py-2 text-sm text-ink md:hidden" data-testid="large-screen-note">
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false" className="shrink-0">
        <rect x="2" y="4" width="16" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M7 17h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>{what} is best on a larger screen. Everything still works here.</span>
    </p>
  );
}
