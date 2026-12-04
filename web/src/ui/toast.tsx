// Toasts (React Aria): short notes after an action, with at most one action of their own
// ("Undo"). They sit bottom right (bottom centre on a phone), above everything, and the
// region is a landmark (F6 reaches it from anywhere). A toast with an action never times
// out on its own: whoever adds it closes it when the moment has passed.
import {
  Button,
  Text,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
} from "react-aria-components";
import { useEffect, useRef } from "react";
import { Pip, type PipState } from "../brand/Pip";
import { burst } from "../motion/burst";
import { DrawnTick } from "../motion/Tick";

export interface ToastNote {
  title: string;
  description?: string;
  tone?: "info" | "success" | "error";
  action?: { label: string; onAction: () => void };
  /** A countdown bar of this many ms (the cancel window); the caller acts when it ends. */
  countdownMs?: number;
}

export const toasts = new ToastQueue<ToastNote>({ maxVisibleToasts: 3 });

/** Adds a toast; notes without an action close themselves after `timeout` (default 6 s). */
export function showToast(note: ToastNote, timeout?: number): string {
  return toasts.add(note, { timeout: note.action || note.countdownMs ? undefined : (timeout ?? 6000) });
}

export function closeToast(key: string | null | undefined) {
  if (key) toasts.close(key);
}

/** A success says so with a tick that draws itself, and a small burst from it (once). */
function SuccessTick() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => burst(ref.current), []);
  return (
    <span ref={ref} className="mr-1.5 inline-flex align-[-0.2em] text-mint-deep">
      <DrawnTick size={18} />
    </span>
  );
}

const POSE: Record<NonNullable<ToastNote["tone"]>, PipState> = { info: "idle", success: "celebrating", error: "oops" };

export function Toasts() {
  return (
    <ToastRegion
      queue={toasts}
      aria-label="Notifications"
      className="fixed inset-x-3 bottom-3 z-40 flex flex-col-reverse items-stretch gap-2 outline-none sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[24rem]"
    >
      {({ toast }) => {
        const note = toast.content;
        const tone = note.tone ?? "info";
        return (
          <Toast
            toast={toast}
            className={[
              "fb-toast relative flex items-center gap-3 overflow-hidden rounded-lg border-2 border-ink bg-surface py-2.5 pr-2.5 pl-2 shadow-lift outline-none",
              tone === "error" ? "bg-tangerine-soft" : "",
            ].join(" ")}
            data-testid="toast"
          >
            <Pip state={POSE[tone]} size={40} />
            <ToastContent className="min-w-0 flex-1">
              <Text slot="title" className="block font-semibold leading-snug">
                {tone === "success" ? <SuccessTick /> : null}
                {note.title}
              </Text>
              {note.description ? (
                <Text slot="description" className="block text-sm text-ink-2">
                  {note.description}
                </Text>
              ) : null}
            </ToastContent>
            {note.action ? (
              <Button
                className="press min-h-10 shrink-0 rounded-pill bg-navy px-4 text-[0.9375rem] font-semibold text-on-navy"
                onPress={() => {
                  note.action!.onAction();
                  toasts.close(toast.key);
                }}
              >
                {note.action.label}
              </Button>
            ) : null}
            <Button slot="close" aria-label="Dismiss" className="press grid size-10 shrink-0 place-items-center rounded-pill text-ink-2 data-[hovered]:bg-paper-2 data-[hovered]:text-ink">
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
                <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </Button>
            {note.countdownMs ? (
              <span
                aria-hidden="true"
                className="fb-countdown absolute inset-x-0 bottom-0 h-1 origin-left bg-tangerine"
                style={{ animationDuration: `${note.countdownMs}ms` }}
              />
            ) : null}
          </Toast>
        );
      }}
    </ToastRegion>
  );
}
