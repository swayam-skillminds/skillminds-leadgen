// Steering a run without confirmations (UI-BUILD-PROMPT UI-3 §3, decided in round 4b):
// pause at once with an Undo toast; cancel after a 5-second window in which Undo means the
// request is never sent; resume; run again. Every state change is the API's (409s say why).
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { buttonClass } from "../ui/buttons";
import { closeToast, showToast } from "../ui/toast";
import type { RunStatus } from "./words";

type Run = Schemas["Run"];

/** How long a cancel waits for an Undo before the request is sent. */
export const CANCEL_WINDOW_MS = 5000;

// Cancel windows live outside the page, so leaving the page inside the window still sends
// the cancel (the window is the only grace there is). runId -> {timer, toast}.
const windows = new Map<number, { timer: ReturnType<typeof setTimeout>; toast: string }>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

function useCancelPending(runId: number) {
  return useSyncExternalStore(subscribe, () => windows.has(runId));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getRun = (runId: number) => unwrap(api.GET("/api/v1/runs/{run_id}", { params: { path: { run_id: runId } } }));

function control(runId: number, action: "pause" | "resume" | "cancel") {
  const params = { params: { path: { run_id: runId } } };
  if (action === "pause") return unwrap(api.POST("/api/v1/runs/{run_id}/pause", params));
  if (action === "resume") return unwrap(api.POST("/api/v1/runs/{run_id}/resume", params));
  return unwrap(api.POST("/api/v1/runs/{run_id}/cancel", params));
}

function failed(what: string, caught: unknown) {
  showToast({ title: `Couldn’t ${what}`, description: caught instanceof Error ? caught.message : String(caught), tone: "error" }, 8000);
}

/** Starts the cancel window; the request goes when it ends, unless undone. */
export function startCancel(runId: number, queryClient: QueryClient) {
  if (windows.has(runId)) return;
  const toast = showToast({
    title: "Cancelling in 5 seconds",
    description: "What it found so far is kept. Changed your mind? Undo.",
    countdownMs: CANCEL_WINDOW_MS,
    action: { label: "Undo", onAction: () => undoCancel(runId) },
  });
  const timer = setTimeout(async () => {
    windows.delete(runId);
    notify();
    closeToast(toast);
    try {
      queryClient.setQueryData(["runs", runId], await control(runId, "cancel"));
      void queryClient.invalidateQueries({ queryKey: ["queue"] });
    } catch (caught) {
      failed("cancel", caught);
    }
  }, CANCEL_WINDOW_MS);
  windows.set(runId, { timer, toast });
  notify();
}

/** Undo inside the cancel window: the cancel request is never sent. */
export function undoCancel(runId: number) {
  const pending = windows.get(runId);
  if (!pending) return;
  clearTimeout(pending.timer);
  windows.delete(runId);
  notify();
  closeToast(pending.toast);
  showToast({ title: "Not cancelled", description: "The search carries on." });
}

export function RunControls({ run }: { run: Run }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const cancelPending = useCancelPending(run.id);
  const [busy, setBusy] = useState<null | "pause" | "resume" | "rerun" | "undo">(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const pauseToast = useRef<string | null>(null);
  const status: RunStatus = run.status;

  const store = (next: Run) => {
    queryClient.setQueryData(["runs", run.id], next);
    void queryClient.invalidateQueries({ queryKey: ["queue"] });
  };

  // The pause's Undo toast belongs to the pause: once the run moves on, it goes.
  useEffect(() => {
    if (status !== "pausing" && status !== "paused") {
      closeToast(pauseToast.current);
      pauseToast.current = null;
    }
  }, [status]);

  // Keyboard users get the Undo where their focus already is (the toast is F6 away).
  useEffect(() => {
    if (cancelPending) undoButton.current?.focus();
  }, [cancelPending]);

  /** Undo a pause: a pausing run first finishes its parts in flight, then it resumes. */
  async function undoPause() {
    setBusy("undo");
    try {
      for (let tries = 0; tries < 240; tries += 1) {
        const current = await getRun(run.id);
        if (current.status === "paused") {
          store(await control(run.id, "resume"));
          showToast({ title: "Carrying on", description: "The search picks up where it paused." });
          return;
        }
        if (current.status !== "pausing") {
          store(current);
          showToast({ title: "Nothing to undo", description: `The search is ${current.status} now.` });
          return;
        }
        await sleep(500);
      }
    } catch (caught) {
      failed("undo the pause", caught);
    } finally {
      setBusy(null);
    }
  }

  async function pause() {
    setBusy("pause");
    try {
      store(await control(run.id, "pause"));
      closeToast(pauseToast.current);
      pauseToast.current = showToast({
        title: "Pausing your search",
        description: "The parts in progress finish first. Nothing found is lost.",
        action: { label: "Undo", onAction: () => void undoPause() },
      });
    } catch (caught) {
      failed("pause", caught);
    } finally {
      setBusy(null);
    }
  }

  async function resume() {
    setBusy("resume");
    try {
      store(await control(run.id, "resume"));
      showToast({ title: "Carrying on", description: "It picks up from where it stopped as soon as the worker is free." });
    } catch (caught) {
      failed("resume", caught);
    } finally {
      setBusy(null);
    }
  }

  async function rerun() {
    setBusy("rerun");
    try {
      const next = await unwrap(api.POST("/api/v1/runs/{run_id}/rerun", { params: { path: { run_id: run.id } }, body: { options: {} } }));
      showToast({ title: "A fresh run is queued", description: "Same search, same settings." });
      void queryClient.invalidateQueries({ queryKey: ["runs"] });
      void navigate({ to: "/runs/$runId", params: { runId: String(next.id) } });
    } catch (caught) {
      failed("run it again", caught);
    } finally {
      setBusy(null);
    }
  }

  const canPause = status === "queued" || status === "running";
  const canCancel = status === "queued" || status === "running" || status === "pausing" || status === "paused" || status === "failed";
  const canResume = status === "paused" || status === "failed";
  const canRerun = run.kind === "run" && (status === "completed" || status === "cancelled" || status === "failed");

  if (cancelPending) {
    return (
      <div className="flex flex-wrap items-center gap-3" data-testid="run-controls">
        <Button ref={undoButton} className={buttonClass("primary")} onPress={() => undoCancel(run.id)}>
          Undo cancel
        </Button>
        <p className="text-sm font-semibold text-tangerine-deep">Cancelling in 5 seconds unless you undo.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="run-controls">
      {canResume ? (
        <Button className={buttonClass("primary")} isDisabled={busy !== null} onPress={() => void resume()}>
          {busy === "resume" ? "Resuming…" : status === "failed" ? "Try again from here" : "Resume"}
        </Button>
      ) : null}
      {canPause ? (
        <Button className={buttonClass("secondary")} isDisabled={busy !== null} onPress={() => void pause()}>
          {busy === "pause" ? "Pausing…" : "Pause"}
        </Button>
      ) : null}
      {status === "pausing" ? (
        <Button className={buttonClass("secondary")} isDisabled={busy !== null} onPress={() => void undoPause()}>
          {busy === "undo" ? "Carrying on once it pauses…" : "Keep going instead"}
        </Button>
      ) : null}
      {canCancel ? (
        <Button className={buttonClass("quiet")} isDisabled={busy !== null} onPress={() => startCancel(run.id, queryClient)}>
          Cancel search
        </Button>
      ) : null}
      {canRerun ? (
        <Button className={buttonClass(status === "completed" ? "secondary" : "primary")} isDisabled={busy !== null} onPress={() => void rerun()}>
          {busy === "rerun" ? "Queueing…" : "Run it again"}
        </Button>
      ) : null}
    </div>
  );
}
