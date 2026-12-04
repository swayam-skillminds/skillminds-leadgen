// Schedules (UI-5 §3): a plain-language builder ("every Monday at 06:00") with the raw cron
// behind a Config toggle, the next three dates from the API (POST /schedules/preview), the
// timezone, only-new, and Run now. The API checks the cron and computes every date.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Button, ToggleButton } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { formatDateTime, formatDateTimeIn, MIDPOINT } from "../lib/format";
import { projectConfigsQuery, schedulesQuery } from "../records/queries";
import { buttonClass } from "../ui/buttons";
import { EmptyState, ModalShell, Pill, Problem, SegmentButtons, SelectField, Skeleton, TextInput, Toggle } from "../ui/kit";
import { closeToast, showToast } from "../ui/toast";
import { DAY_NAMES, DEFAULT_PLAN, describeCron, describePlan, fromCron, timezones, toCron, type Frequency, type Plan } from "./cron";

type Schedule = Schemas["ScheduleOut"];
type SavedSearch = { id: number; name: string };

/** A value that settles 300 ms after the last change (the preview follows typing). */
function useSettled<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

const schedulePreviewQuery = (cron: string, timezone: string) => ({
  queryKey: ["schedule-preview", cron, timezone],
  queryFn: () => unwrap(api.POST("/api/v1/schedules/preview", { body: { cron, timezone } })),
  staleTime: 60_000,
  placeholderData: keepPreviousData,
});

const viewerZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** A firing in the schedule's own timezone (A.8), the viewer's time on hover when it differs. */
export function Firing({ when, timezone }: { when: string; timezone: string }) {
  const own = formatDateTimeIn(when, timezone);
  const viewer = formatDateTime(when);
  return (
    <time dateTime={when} title={timezone !== viewerZone() ? `Your time: ${viewer}` : undefined}>
      {own}
    </time>
  );
}

const FREQUENCIES: { id: Frequency; label: string }[] = [
  { id: "daily", label: "Every day" },
  { id: "weekdays", label: "Weekdays" },
  { id: "weekly", label: "Every week" },
  { id: "monthly", label: "Every month" },
];

export function ScheduleDialog({
  isOpen,
  onOpenChange,
  searches,
  schedule,
  onSaved,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  searches: SavedSearch[];
  /** Editing this one; a new schedule otherwise. */
  schedule?: Schedule;
  onSaved?: (saved: Schedule) => void;
}) {
  const queryClient = useQueryClient();
  // A stored schedule's own zone stays choosable even if this browser doesn't list it.
  const storedZone = schedule?.timezone;
  const zones = useMemo(() => {
    const known = timezones();
    return storedZone && !known.includes(storedZone) ? [storedZone, ...known] : known;
  }, [storedZone]);
  const startPlan = schedule ? fromCron(schedule.cron) : DEFAULT_PLAN;
  const [mode, setMode] = useState<"form" | "config">(startPlan ? "form" : "config");
  const [plan, setPlan] = useState<Plan>(startPlan ?? DEFAULT_PLAN);
  const [cron, setCron] = useState(schedule?.cron ?? toCron(DEFAULT_PLAN) ?? "");
  const [timezone, setTimezone] = useState(schedule?.timezone ?? zones[0]);
  const [searchId, setSearchId] = useState(String(schedule?.saved_config_id ?? searches[0]?.id ?? ""));
  const [name, setName] = useState(schedule?.name ?? "");
  const [onlyNew, setOnlyNew] = useState(schedule?.only_new ?? true);
  const [enabled, setEnabled] = useState(schedule?.enabled ?? true);
  const [configNote, setConfigNote] = useState<string | null>(null);

  const formCron = toCron(plan);
  const current = mode === "form" ? (formCron ?? "") : cron.trim();
  const settled = useSettled(current);
  const preview = useQuery({
    ...schedulePreviewQuery(settled, timezone),
    enabled: isOpen && Boolean(settled),
  });
  const fresh = settled === current && !preview.isPlaceholderData;
  const valid = Boolean(current) && fresh && preview.data?.valid === true;

  const switchMode = (next: "form" | "config") => {
    setConfigNote(null);
    if (next === "config") {
      setCron(current || cron);
      setMode("config");
      return;
    }
    const read = fromCron(cron);
    if (!read) {
      setConfigNote("This cron has no plain-words form (it uses steps, ranges or several times). Keep editing it here, or start again in plain words.");
      return;
    }
    setPlan(read);
    setMode("form");
  };

  const save = useMutation({
    mutationFn: async () => {
      if (schedule) {
        return unwrap(
          api.PATCH("/api/v1/schedules/{schedule_id}", {
            params: { path: { schedule_id: schedule.id } },
            body: {
              cron: current,
              timezone,
              name: name.trim(),
              only_new: onlyNew,
              enabled,
            },
          }),
        );
      }
      return unwrap(
        api.POST("/api/v1/schedules", {
          body: {
            saved_config_id: Number(searchId),
            cron: current,
            timezone,
            name: name.trim(),
            only_new: onlyNew,
            enabled: true,
            overrides: {},
          },
        }),
      );
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["schedules"] });
      onOpenChange(false);
      showToast({
        title: schedule ? "Schedule saved" : "Schedule set",
        description: `${describeCron(saved.cron)}, ${saved.timezone}.`,
        tone: "success",
      });
      onSaved?.(saved);
    },
  });

  return (
    <ModalShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      wide
      testId="schedule-dialog"
      title={schedule ? `Change ${schedule.name || schedule.config_name || "this schedule"}` : "Repeat a search on a schedule"}
      lead="Each time it’s due, the worker runs the saved search’s latest version."
    >
      <div className="grid gap-5">
        {schedule ? (
          <p>
            Search: <span className="font-semibold">{schedule.config_name}</span>
          </p>
        ) : (
          <SelectField
            id="schedule-search"
            label="Which saved search"
            value={searchId}
            onChange={setSearchId}
            options={searches.map((s) => ({
              value: String(s.id),
              label: s.name,
            }))}
          />
        )}
        <TextInput
          label="Name (optional)"
          description="Shown in the inbox when it starts a search."
          value={name}
          onChange={setName}
          placeholder={searches.find((s) => String(s.id) === searchId)?.name}
        />

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-semibold" id="when-label">
              When
            </span>
            <SegmentButtons
              label="Write it as"
              selected={mode}
              onSelect={switchMode}
              items={[
                { id: "form", label: "Plain words" },
                { id: "config", label: "Cron" },
              ]}
            />
          </div>
          {configNote ? <p className="rounded-md bg-sunflower-soft p-3 text-sm text-ink">{configNote}</p> : null}
          {mode === "form" ? (
            <div className="grid gap-4 rounded-lg border-2 border-rule bg-paper p-4" aria-labelledby="when-label" role="group">
              <SegmentButtons label="How often" selected={plan.frequency} onSelect={(frequency) => setPlan({ ...plan, frequency })} items={FREQUENCIES} />
              {plan.frequency === "weekly" ? (
                <div role="group" aria-label="On these days" className="flex flex-wrap gap-1.5">
                  {DAY_NAMES.map((day, index) => (
                    <ToggleButton
                      key={day}
                      isSelected={plan.days.includes(index)}
                      onChange={(on) =>
                        setPlan({
                          ...plan,
                          days: on ? [...plan.days, index] : plan.days.filter((d) => d !== index),
                        })
                      }
                      aria-label={day}
                      className="press min-h-10 min-w-12 rounded-pill border-2 border-ink bg-surface px-3 font-semibold not-data-[selected]:data-[hovered]:bg-paper-2 data-[selected]:bg-navy data-[selected]:text-on-navy"
                    >
                      {day.slice(0, 3)}
                    </ToggleButton>
                  ))}
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                {plan.frequency === "monthly" ? (
                  <SelectField
                    id="schedule-dom"
                    label="On day"
                    value={String(plan.dayOfMonth)}
                    onChange={(value) => setPlan({ ...plan, dayOfMonth: Number(value) })}
                    options={Array.from({ length: 28 }, (_, i) => ({
                      value: String(i + 1),
                      label: String(i + 1),
                    }))}
                    description="1 to 28, so every month has it."
                  />
                ) : null}
                <TextInput label="At" type="time" value={plan.time} onChange={(time) => setPlan({ ...plan, time })} />
              </div>
              <p className="font-semibold" data-testid="schedule-words">
                {formCron ? describePlan(plan) : plan.frequency === "weekly" ? "Pick at least one day." : "Pick a time."}
              </p>
            </div>
          ) : (
            <TextInput
              label="Cron"
              mono
              value={cron}
              onChange={setCron}
              description="Five fields: minute, hour, day of month, month, day of week (0 = Sunday). Also @daily, @weekly, @monthly."
            />
          )}
        </div>

        <SelectField
          id="schedule-timezone"
          label="Timezone"
          value={timezone}
          onChange={setTimezone}
          options={zones.map((z) => ({
            value: z,
            label: z.replaceAll("_", " "),
          }))}
          description="The times above are read in this timezone."
        />

        <div className="rounded-lg border-2 border-rule bg-paper-2 p-4" aria-live="polite" data-testid="schedule-preview">
          <p className="font-semibold">Next three runs</p>
          {!current ? (
            <p className="text-ink-2">Finish the choices above to see the dates.</p>
          ) : preview.isError ? (
            <p className="text-tangerine-deep">Couldn’t check it: {preview.error.message}</p>
          ) : !fresh || preview.isPending ? (
            <p className="text-ink-2">Working out the dates…</p>
          ) : preview.data?.valid ? (
            <ol className="mt-1 grid gap-0.5">
              {(preview.data.next_runs ?? []).map((when) => (
                <li key={when}>
                  <Firing when={when} timezone={timezone} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="font-semibold text-tangerine-deep">{preview.data?.error}</p>
          )}
        </div>

        <Toggle
          isSelected={onlyNew}
          onChange={setOnlyNew}
          description="Its workbook holds what’s new since the schedule’s last run, plus known businesses with a fresh signal."
        >
          Only what’s new
        </Toggle>
        {schedule ? (
          <Toggle isSelected={enabled} onChange={setEnabled} description="A paused schedule keeps its settings and starts nothing.">
            On
          </Toggle>
        ) : null}

        {save.isError ? (
          <p role="alert" className="font-semibold text-tangerine-deep">
            Couldn’t save it: {save.error.message}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button slot="close" className={buttonClass("secondary")}>
            Cancel
          </Button>
          <Button className={buttonClass("primary")} isDisabled={!valid || save.isPending || (!schedule && !searchId)} onPress={() => save.mutate()}>
            {save.isPending ? "Saving…" : schedule ? "Save changes" : "Set the schedule"}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}

/** One schedule: what it does in words, its next dates, and Run now / change / pause / delete. */
function ScheduleCard({ schedule, searches }: { schedule: Schedule; searches: SavedSearch[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["schedules"] });
  const runNow = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/schedules/{schedule_id}/run", {
          params: { path: { schedule_id: schedule.id } },
        }),
      ),
    onSuccess: (run) => {
      void refresh();
      void navigate({
        to: "/runs/$runId",
        params: { runId: String(run.run_id) },
      });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t start it",
        description: error.message,
        tone: "error",
      }),
  });
  const toggle = useMutation({
    mutationFn: (on: boolean) =>
      unwrap(
        api.PATCH("/api/v1/schedules/{schedule_id}", {
          params: { path: { schedule_id: schedule.id } },
          body: { enabled: on },
        }),
      ),
    onSuccess: () => void refresh(),
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t change it",
        description: error.message,
        tone: "error",
      }),
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/schedules/{schedule_id}", {
          params: { path: { schedule_id: schedule.id } },
        }),
      ),
    onSuccess: (gone) => {
      void refresh();
      // Undo puts the same schedule back (its search's runs were never touched).
      const key = showToast({
        title: "Schedule deleted",
        description: `${gone.name || gone.config_name}: its searches stay in history.`,
        action: {
          label: "Undo",
          onAction: () => {
            closeToast(key);
            void unwrap(
              api.POST("/api/v1/schedules", {
                body: {
                  saved_config_id: gone.saved_config_id,
                  cron: gone.cron,
                  timezone: gone.timezone,
                  name: gone.name,
                  only_new: gone.only_new,
                  enabled: gone.enabled,
                  overrides: gone.overrides ?? {},
                },
              }),
            ).then(refresh, (error: Error) =>
              showToast({
                title: "Couldn’t put it back",
                description: error.message,
                tone: "error",
              }),
            );
          },
        },
      });
      window.setTimeout(() => closeToast(key), 10_000);
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t delete it",
        description: error.message,
        tone: "error",
      }),
  });

  return (
    <li className="grid gap-3 rounded-lg border-2 border-rule bg-surface p-4 shadow-sm" data-testid="schedule" data-schedule={schedule.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold [overflow-wrap:anywhere]">{schedule.name || schedule.config_name}</h3>
          <p className="text-ink-2">
            {describeCron(schedule.cron)}
            {MIDPOINT}
            {schedule.timezone.replaceAll("_", " ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {schedule.enabled ? <Pill tone="good">On</Pill> : <Pill>Paused</Pill>}
          {schedule.only_new ? <Pill tone="info">Only what’s new</Pill> : <Pill>Everything</Pill>}
        </div>
      </div>
      {schedule.enabled && schedule.next_runs?.length ? (
        <div className="text-sm">
          <span className="font-semibold">Next: </span>
          {schedule.next_runs.map((when, i) => (
            <span key={when}>
              {i ? "; " : ""}
              <Firing when={when} timezone={schedule.timezone} />
            </span>
          ))}
        </div>
      ) : (
        <p className="text-sm text-ink-2">Paused: it starts nothing until it’s on again.</p>
      )}
      {schedule.last_run_id ? (
        <p className="text-sm text-ink-2">
          Last ran{" "}
          <Link to="/runs/$runId" params={{ runId: String(schedule.last_run_id) }} className="font-semibold text-ink underline decoration-2 underline-offset-4">
            {formatDateTimeIn(schedule.last_run_at, schedule.timezone)}
          </Link>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button className={buttonClass("primary")} isDisabled={runNow.isPending} onPress={() => runNow.mutate()}>
          {runNow.isPending ? "Starting…" : "Run now"}
        </Button>
        <Button className={buttonClass("secondary")} onPress={() => setEditing(true)}>
          Change
        </Button>
        <Button className={buttonClass("quiet")} isDisabled={toggle.isPending} onPress={() => toggle.mutate(!schedule.enabled)}>
          {schedule.enabled ? "Pause it" : "Turn it on"}
        </Button>
        <Button className={buttonClass("quiet")} isDisabled={remove.isPending} onPress={() => remove.mutate()}>
          Delete
        </Button>
      </div>
      {editing ? <ScheduleDialog isOpen onOpenChange={setEditing} searches={searches} schedule={schedule} /> : null}
    </li>
  );
}

/** A project's schedules (its Schedules tab), with the builder. */
export function ProjectSchedules({ projectName }: { projectName: string }) {
  const configs = useQuery(projectConfigsQuery(projectName));
  const schedules = useQuery(schedulesQuery);
  const [creating, setCreating] = useState(false);
  if (configs.isPending || schedules.isPending) return <Skeleton className="h-48" label="Loading schedules" />;
  if (configs.isError) return <Problem title="Couldn’t load the saved searches." error={configs.error} onRetry={() => void configs.refetch()} />;
  if (schedules.isError) return <Problem title="Couldn’t load the schedules." error={schedules.error} onRetry={() => void schedules.refetch()} />;
  const searches = configs.data.items.map((c) => ({ id: c.id, name: c.name }));
  const ids = new Set(searches.map((s) => s.id));
  const mine = schedules.data.items.filter((schedule) => ids.has(schedule.saved_config_id));
  const add = (
    <Button className={buttonClass("primary")} isDisabled={!searches.length} onPress={() => setCreating(true)}>
      New schedule
    </Button>
  );
  return (
    <div className="grid gap-4">
      {mine.length ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-ink-2">Times are shown in each schedule’s own timezone.</p>
            {add}
          </div>
          <ul className="grid gap-3" data-testid="project-schedules">
            {mine.map((schedule) => (
              <ScheduleCard key={schedule.id} schedule={schedule} searches={searches} />
            ))}
          </ul>
        </>
      ) : (
        <EmptyState title="Nothing repeats yet" action={add}>
          {searches.length
            ? "Repeat a saved search every week or month. Only-new schedules hand you just what changed."
            : "Save a search first (running one saves it), then repeat it here."}
        </EmptyState>
      )}
      {creating ? <ScheduleDialog isOpen onOpenChange={setCreating} searches={searches} /> : null}
    </div>
  );
}
