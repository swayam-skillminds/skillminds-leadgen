// Settings → Data and retention (UI-5 §6): how long logs, progress events and fetched-page
// memos are kept, and a purge that first counts what it would remove (dry run), then removes
// exactly that kind of thing with one button. The worker also purges by these rules hourly.
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Form } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { buttonClass } from "../ui/buttons";
import { Panel, plural, Problem, Skeleton, TextInput } from "../ui/kit";
import { showToast } from "../ui/toast";
import { SettingsFrame, settingsQuery, useSettingsPatch } from "./Frame";

type Purge = Schemas["PurgeResult"];
type Retention = {
  logs_days?: number | null;
  events_days?: number | null;
  seen_urls_days?: number | null;
};

const FIELDS = [
  {
    key: "logs_days",
    label: "Search logs",
    help: "Log and failure files of each search.",
  },
  {
    key: "events_days",
    label: "Progress events",
    help: "The step-by-step history of finished searches (their maps replay from it).",
  },
  {
    key: "seen_urls_days",
    label: "Fetched-page memos",
    help: "Which pages were already read; forgetting one means it is read again next time.",
  },
] as const;

function RetentionForm({ retention }: { retention: Retention }) {
  const patch = useSettingsPatch("Retention saved");
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(FIELDS.map((f) => [f.key, retention[f.key] == null ? "" : String(retention[f.key])])),
  );
  const bad = (text: string) => text.trim() !== "" && !(Number.isInteger(Number(text)) && Number(text) >= 1);
  const invalid = FIELDS.some((f) => bad(values[f.key]));
  return (
    <Panel title="How long to keep things" lead="In days. Empty keeps them for good. Your finds and searches are never removed by these.">
      <Form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (invalid) return;
          patch.mutate({
            retention: Object.fromEntries(FIELDS.map((f) => [f.key, values[f.key].trim() === "" ? null : Number(values[f.key])])),
          });
        }}
      >
        <div className="grid gap-4 md:grid-cols-3">
          {FIELDS.map((field) => (
            <TextInput
              key={field.key}
              label={`${field.label} (days)`}
              description={field.help}
              value={values[field.key]}
              onChange={(next) => setValues((current) => ({ ...current, [field.key]: next }))}
              inputMode="numeric"
              isInvalid={bad(values[field.key])}
              errorMessage="A whole number of days, 1 or more"
            />
          ))}
        </div>
        <div>
          <Button type="submit" className={buttonClass("secondary")} isDisabled={invalid || patch.isPending}>
            Save
          </Button>
        </div>
      </Form>
    </Panel>
  );
}

function total(result: Purge) {
  return result.events + result.seen_urls + result.log_files + Object.values(result.organizations as Record<string, number>).reduce((a, b) => a + b, 0);
}

function PurgeSummary({ result }: { result: Purge }) {
  const orgs = Object.entries(result.organizations as Record<string, number>).filter(([, n]) => n > 0);
  return (
    <ul className="grid gap-1">
      <li>{plural(result.log_files, "log file", "log files")}</li>
      <li>{plural(result.events, "progress event", "progress events")}</li>
      <li>{plural(result.seen_urls, "fetched-page memo", "fetched-page memos")}</li>
      {orgs.map(([project, n]) => (
        <li key={project}>
          {plural(n, "organisation", "organisations")} from {project}, not seen within its own retention
        </li>
      ))}
    </ul>
  );
}

function PurgePanel() {
  const [checked, setChecked] = useState<Purge | null>(null);
  const run = useMutation({
    mutationFn: (dry_run: boolean) => unwrap(api.POST("/api/v1/settings/purge", { params: { query: { dry_run } } })),
    onSuccess: (result) => {
      if (result.dry_run) {
        setChecked(result);
        return;
      }
      setChecked(null);
      showToast({
        title: "Cleared",
        description: `${total(result).toLocaleString()} old items removed.`,
        tone: "success",
      });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t clear",
        description: error.message,
        tone: "error",
      }),
  });
  const count = checked ? total(checked) : 0;
  return (
    <Panel title="Clear out old data now" lead="Removes what is older than the rules above. Check first: it counts without removing anything." testId="purge">
      <div>
        <Button className={buttonClass("secondary")} isDisabled={run.isPending} onPress={() => run.mutate(true)}>
          {checked ? "Check again" : "Check first"}
        </Button>
      </div>
      {checked ? (
        <div className="grid gap-3 rounded-md bg-paper-2 p-4" role="status" data-testid="purge-result">
          {count ? (
            <>
              <p className="font-semibold">This would remove:</p>
              <PurgeSummary result={checked} />
              <div>
                <Button className={buttonClass("primary")} isDisabled={run.isPending} onPress={() => run.mutate(false)}>
                  Remove {count.toLocaleString()} old {count === 1 ? "item" : "items"}
                </Button>
              </div>
            </>
          ) : (
            <p>Nothing is old enough to remove.</p>
          )}
        </div>
      ) : null}
    </Panel>
  );
}

export function DataSettings() {
  const settings = useQuery(settingsQuery);
  return (
    <SettingsFrame section="/settings/data" title="Data and retention" lead="Old logs and memos pile up. Keep what you need; the worker tidies the rest every hour.">
      {settings.isPending ? <Skeleton className="h-64" label="Loading the retention settings" /> : null}
      {settings.isError ? <Problem title="Couldn’t load the settings." error={settings.error} onRetry={() => void settings.refetch()} /> : null}
      {settings.data ? (
        <>
          <RetentionForm key={JSON.stringify(settings.data.retention)} retention={settings.data.retention as Retention} />
          <PurgePanel />
        </>
      ) : null}
    </SettingsFrame>
  );
}
