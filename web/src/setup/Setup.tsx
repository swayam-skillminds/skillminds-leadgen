// First-run setup (UI-6 §2; UI-REDESIGN-PROMPT A.7: "a short, skippable, mascot-guided tour"):
// system check → keys (local mode only) → try a ready-made search's preview → notifications →
// done. Each step can be skipped, and so can the whole setup. Finishing or skipping is recorded
// once per installation (PATCH /settings `setup`), so Home stops offering it; Settings opens it
// again. Every check, key and sample is the API's.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Button, Radio, RadioGroup } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { healthQuery, presetsQuery } from "../api/queries";
import { PRODUCT_NAME } from "../brand/name";
import { Pip, type PipState } from "../brand/Pip";
import { countryName } from "../lib/format";
import { springs } from "../motion/tokens";
import { PreviewOutcome, PreviewProgress, usePreviewRun } from "../new/preview";
import { CHECK_TONE, FIX, type Check } from "../routes/SystemPage";
import { secretsQuery, settingsQuery, useSettingsPatch } from "../settings/Frame";
import { KeyCard } from "../settings/Keys";
import { EVENTS, NewTargetDialog, targetsQuery } from "../settings/Notifications";
import { buttonClass } from "../ui/buttons";
import { Pill, plural, Problem, Skeleton } from "../ui/kit";
import { Container } from "../ui/Page";
import { showToast } from "../ui/toast";
import { SETUP_STEPS, type SetupStep } from "./steps";

type Preset = Schemas["Preset"];

const TITLES: Record<SetupStep, string> = {
  check: "System check",
  keys: "Keys",
  preview: "Try a search",
  notify: "Notifications",
  done: "All set",
};

/** What Pip says on each step: the one thing to know, in plain words. */
const SAYS: Record<SetupStep, { pose: PipState; line: string }> = {
  check: { pose: "thinking", line: "First, a quick look under the hood. Anything that needs you says what to do." },
  keys: { pose: "idle", line: "Keys are optional. Most sources need none; the few marked Needed only run with theirs. Add one now or any time later." },
  preview: { pose: "exploring", line: "Let’s take a short walk. Pick a ready-made search and I’ll sample it for about two minutes." },
  notify: { pose: "idle", line: "Searches can take hours. Want me to tell you when one is done?" },
  done: { pose: "celebrating", line: "You’re ready. Tell me who you’re looking for and I’ll go and find them." },
};

// The health checks in plain words (the System page keeps the engine's own names).
const CHECK_WORDS: Record<string, string> = {
  database: "Your data",
  worker: "The worker that runs searches",
  browser: "The browser some sources use",
  disk: "Disk space",
  keys: "Keys",
};

/** The steps as a path with checkpoints (the same look as New search's). */
function SetupPath({ steps, step }: { steps: SetupStep[]; step: SetupStep }) {
  const here = steps.indexOf(step);
  return (
    <nav aria-label="Setup steps">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-3">
        {steps.map((s, i) => {
          const current = s === step;
          const passed = i < here;
          return (
            <li key={s} className="flex items-center gap-1">
              {i > 0 ? (
                <svg aria-hidden="true" width="22" height="6" viewBox="0 0 22 6" className="text-rule-strong max-sm:hidden">
                  <path d="M1 3h20" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 5" />
                </svg>
              ) : null}
              <Link
                to="/setup"
                search={{ step: s === "check" ? undefined : s }}
                aria-current={current ? "step" : undefined}
                className={[
                  "press inline-flex min-h-10 items-center gap-2 rounded-pill border-2 px-3 text-sm font-semibold",
                  current ? "border-ink bg-navy text-on-navy shadow-md" : "border-rule-strong bg-surface hover:bg-paper-2",
                ].join(" ")}
              >
                <span
                  aria-hidden="true"
                  className={[
                    "inline-flex size-5 items-center justify-center rounded-pill border-2 text-[0.6875rem] font-bold",
                    current ? "border-on-navy" : passed ? "border-ink bg-mint text-ink" : "border-rule-strong",
                  ].join(" ")}
                >
                  {passed ? "✓" : i + 1}
                </span>
                {TITLES[s]}
                {passed ? <span className="sr-only">, passed</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Pip and a speech bubble: the step's one line. */
function Guide({ step }: { step: SetupStep }) {
  const reduce = useReducedMotion();
  const { pose, line } = SAYS[step];
  return (
    <div className="flex items-end gap-3 sm:gap-4">
      <Pip state={pose} size={96} className="shrink-0 max-sm:w-[72px]" />
      <motion.p
        key={step}
        initial={reduce ? false : { opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={springs.gentle}
        className="relative mb-6 max-w-[52ch] rounded-xl border-2 border-ink bg-surface px-4 py-3 text-lg font-semibold shadow-md before:absolute before:bottom-3 before:-left-[9px] before:size-4 before:rotate-45 before:border-b-2 before:border-l-2 before:border-ink before:bg-surface"
        data-testid="pip-says"
      >
        {line}
      </motion.p>
    </div>
  );
}

function SystemCheck() {
  const health = useQuery(healthQuery);
  const checks = Object.entries((health.data?.checks ?? {}) as Record<string, Check>).filter(([name]) => name !== "keys");
  const problems = checks.filter(([, check]) => check.status !== "ok").length;
  return (
    <div className="grid gap-4">
      {health.isPending ? <Skeleton className="h-56" label="Checking the system" /> : null}
      {health.isError ? <Problem title="Couldn’t reach the API." error={health.error} onRetry={() => void health.refetch()} /> : null}
      {health.data ? (
        <>
          <p className="text-lg" data-testid="check-summary">
            {problems === 0 ? "Everything checks out." : `${plural(problems, "thing needs", "things need")} a look. The rest can wait: searches still start.`}
          </p>
          <ul className="grid gap-2" aria-label="Checks">
            {checks.map(([name, check]) => (
              <li key={name} className="flex flex-wrap items-start gap-x-4 gap-y-1 rounded-lg border-2 border-rule bg-surface px-4 py-3" data-check={name}>
                <span className="min-w-[min(14rem,100%)] flex-1 font-semibold">{CHECK_WORDS[name] ?? name}</span>
                <Pill tone={CHECK_TONE[check.status] ?? "neutral"}>{check.status === "ok" ? "all good" : check.status === "warn" ? "needs a look" : "not working"}</Pill>
                {check.status !== "ok" ? <p className="basis-full text-ink-2 [overflow-wrap:anywhere]">{FIX[name] ?? check.detail}</p> : null}
              </li>
            ))}
          </ul>
          <div>
            <Button className={buttonClass("quiet")} isDisabled={health.isFetching} onPress={() => void health.refetch()}>
              {health.isFetching ? "Checking…" : "Check again"}
            </Button>
          </div>
        </>
      ) : null}
    </div>
  );
}

function Keys() {
  const secrets = useQuery(secretsQuery);
  // Notification passwords belong with their target (Settings, Notifications), not here.
  const items = (secrets.data?.items ?? [])
    .filter((s) => !s.used_by.length || !(s.used_by as { kind: string }[]).every((u) => u.kind === "notification"))
    .sort((a, b) => Number(a.configured) - Number(b.configured) || a.label.localeCompare(b.label));
  return (
    <div className="grid gap-4">
      {secrets.isPending ? <Skeleton className="h-64" label="Loading the keys" /> : null}
      {secrets.isError ? <Problem title="Couldn’t load the keys." error={secrets.error} onRetry={() => void secrets.refetch()} /> : null}
      {secrets.data ? (
        <>
          <p className="text-lg">
            {items.filter((s) => s.configured).length} of {items.length} set. Saved keys go to this computer’s keychain and are never shown again.
          </p>
          <ul className="grid gap-4 xl:grid-cols-2" aria-label="Keys">
            {items.map((secret) => (
              <KeyCard key={secret.name} secret={secret} writable={secrets.data.writable} highlighted={false} quiet />
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function presetWhere(preset: Preset) {
  return [preset.places.join(", "), countryName(preset.country)].filter(Boolean).join(", ");
}

function TryASearch() {
  const presets = useQuery(presetsQuery);
  const [chosen, setChosen] = useState<string>("");
  const { start, run, runId, data, finished, canStart } = usePreviewRun();
  const preset = presets.data?.find((p) => p.file === chosen);
  return (
    <div className="grid gap-5">
      {presets.isPending ? <Skeleton className="h-48" label="Loading the ready-made searches" /> : null}
      {presets.isError ? <Problem title="Couldn’t load the ready-made searches." error={presets.error} onRetry={() => void presets.refetch()} /> : null}
      {presets.data && presets.data.length === 0 ? <p>No ready-made searches are installed, so there is nothing to try here. Skip this step.</p> : null}
      {presets.data?.length ? (
        <RadioGroup value={chosen} onChange={setChosen} isDisabled={!canStart} className="grid gap-2" aria-label="Ready-made searches">
          {presets.data.map((p) => (
            <Radio
              key={p.file}
              value={p.file}
              className="press group flex cursor-pointer items-start gap-3 rounded-lg border-2 border-rule bg-surface px-4 py-3 data-[disabled]:cursor-not-allowed data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy data-[hovered]:bg-paper-2 data-[selected]:border-navy"
            >
              <span aria-hidden="true" className="mt-1 grid size-5 shrink-0 place-items-center rounded-pill border-2 border-ink bg-surface group-data-[selected]:border-navy">
                <span className="size-2.5 rounded-pill bg-navy opacity-0 group-data-[selected]:opacity-100" />
              </span>
              <span className="grid">
                <span className="font-display text-lg font-bold">{p.name ?? p.file}</span>
                {presetWhere(p) ? <span className="text-ink-2">{presetWhere(p)}</span> : null}
              </span>
            </Radio>
          ))}
        </RadioGroup>
      ) : null}
      {canStart && presets.data?.length ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button className={buttonClass("primary")} isDisabled={!preset || start.isPending} onPress={() => preset && start.mutate(preset.document)}>
            {start.isPending ? "Sending…" : runId ? "Preview again" : "Preview it"}
          </Button>
          {!preset ? <span className="text-ink-2">Pick one first.</span> : null}
        </div>
      ) : null}
      {start.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t start the preview: {start.error.message}
        </p>
      ) : null}
      {runId && !finished ? <PreviewProgress data={data} /> : null}
      {run.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Lost track of the preview: {run.error.message}
        </p>
      ) : null}
      {finished && data ? (
        <div className="rounded-xl border-2 border-ink bg-surface p-5">
          <PreviewOutcome data={data} />
        </div>
      ) : null}
    </div>
  );
}

function Notify({ local }: { local: boolean }) {
  const queryClient = useQueryClient();
  const targets = useQuery(targetsQuery);
  const [adding, setAdding] = useState(false);
  const items = targets.data?.items ?? [];
  const hasDesktop = items.some((t) => t.kind === "desktop");
  const desktop = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/notifications", {
          body: { name: "This computer", kind: "desktop", config: {}, events: EVENTS.map((e) => e.id), enabled: true },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      showToast({ title: "This computer will tell you", description: "When a search finishes, fails or needs you.", tone: "success" });
    },
  });
  return (
    <div className="grid gap-4">
      {targets.isPending ? <Skeleton className="h-32" label="Loading the notification targets" /> : null}
      {targets.isError ? <Problem title="Couldn’t load the notifications." error={targets.error} onRetry={() => void targets.refetch()} /> : null}
      {targets.data ? (
        <>
          <p className="text-lg">The inbox bell always has the news. These tell you somewhere else too.</p>
          {items.length ? (
            <ul className="grid gap-2" aria-label="Places that will tell you">
              {items.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-rule bg-surface px-4 py-3">
                  <span className="font-semibold">{t.name}</span>
                  <Pill tone={t.enabled ? "good" : "neutral"}>{t.enabled ? "On" : "Off"}</Pill>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-wrap gap-3">
            {local && !hasDesktop ? (
              <Button className={buttonClass("primary")} isDisabled={desktop.isPending} onPress={() => desktop.mutate()}>
                Tell me on this computer
              </Button>
            ) : null}
            <Button className={buttonClass(local && !hasDesktop ? "secondary" : "primary")} onPress={() => setAdding(true)}>
              Add a webhook or email
            </Button>
          </div>
          {desktop.isError ? (
            <p role="alert" className="font-semibold text-tangerine-deep">
              Couldn’t add it: {desktop.error.message}
            </p>
          ) : null}
        </>
      ) : null}
      {adding ? <NewTargetDialog isOpen onOpenChange={setAdding} local={local} /> : null}
    </div>
  );
}

function Done() {
  return (
    <div className="grid gap-4">
      <p className="text-lg">Setup is done. Everything here can be changed later in Settings, and you can run this setup again from there.</p>
      <div className="flex flex-wrap gap-3">
        <Link to="/new" className={buttonClass("primary", "lg")}>
          Start your first search
        </Link>
        <Link to="/" className={buttonClass("secondary", "lg")}>
          Go to Home
        </Link>
      </div>
    </div>
  );
}

function Step({ step, local }: { step: SetupStep; local: boolean }): ReactNode {
  switch (step) {
    case "check":
      return <SystemCheck />;
    case "keys":
      return <Keys />;
    case "preview":
      return <TryASearch />;
    case "notify":
      return <Notify local={local} />;
    case "done":
      return <Done />;
  }
}

export function Setup({ step: asked }: { step: SetupStep }) {
  const navigate = useNavigate();
  const settings = useQuery(settingsQuery);
  const record = useSettingsPatch();
  const local = settings.data ? settings.data.mode !== "server" : true;
  // Keys can only be entered locally (A.2 rule 4): a server's setup has no keys step.
  const steps = SETUP_STEPS.filter((s) => s !== "done" && (local || s !== "keys"));
  const step = asked === "keys" && !local ? "preview" : asked;
  const index = steps.indexOf(step);
  const last = index === steps.length - 1;
  const go = (next: SetupStep) => void navigate({ to: "/setup", search: { step: next === "check" ? undefined : next } });
  const finish = () => record.mutate({ setup: { finished_at: new Date().toISOString(), skipped_at: null } }, { onSuccess: () => go("done") });
  const skipAll = () =>
    record.mutate(
      { setup: { skipped_at: new Date().toISOString() } },
      {
        onSuccess: () => {
          showToast({ title: "Setup skipped", description: "Open it again any time from Settings.", tone: "info" });
          void navigate({ to: "/" });
        },
      },
    );
  const next = () => (last ? finish() : go(steps[index + 1]));

  return (
    <Container className="grid gap-8 py-10 sm:py-14">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] leading-[1.02] font-extrabold tracking-[-0.015em]">
            {step === "done" ? `Welcome to ${PRODUCT_NAME}` : `Let’s get ${PRODUCT_NAME} ready`}
          </h1>
          {step !== "done" ? <p className="mt-2 text-lg text-ink-2">{`${steps.length} short steps. Skip any of them; nothing here is required.`}</p> : null}
        </div>
        {step !== "done" ? (
          <Button className={buttonClass("quiet")} isDisabled={record.isPending} onPress={skipAll}>
            Skip setup
          </Button>
        ) : null}
      </div>
      {step !== "done" ? <SetupPath steps={steps} step={step} /> : null}
      <Guide step={step} />
      <section aria-labelledby="setup-step-title" className="grid gap-5 rounded-xl border-2 border-rule bg-paper-2 p-5 sm:p-7" data-testid="setup-step" data-step={step}>
        <h2 id="setup-step-title" className="font-display text-2xl font-extrabold tracking-[-0.01em]">
          {step === "done" ? "All set" : `Step ${index + 1} of ${steps.length}: ${TITLES[step]}`}
        </h2>
        <Step step={step} local={local} />
      </section>
      {record.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t record that: {record.error.message}
        </p>
      ) : null}
      {step !== "done" ? (
        <div className="flex flex-wrap items-center gap-3">
          {index > 0 ? (
            <Button className={buttonClass("secondary")} onPress={() => go(steps[index - 1])}>
              Back
            </Button>
          ) : null}
          <span className="flex-1" />
          {!last ? (
            <Button className={buttonClass("quiet")} onPress={() => go(steps[index + 1])}>
              Skip this step
            </Button>
          ) : null}
          <Button className={buttonClass("primary")} isDisabled={record.isPending} onPress={next}>
            {last ? "Finish setup" : "Next"}
          </Button>
        </div>
      ) : null}
    </Container>
  );
}
