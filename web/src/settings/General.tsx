// Settings → General (UI-5 §6): where the data lives, keep-awake (local only) and robots.txt.
// Both switches are workspace defaults that a run config can still set for itself.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { Panel, Problem, Skeleton, Toggle } from "../ui/kit";
import { SettingsFrame, settingsQuery, useSettingsPatch } from "./Frame";

export function GeneralSettings() {
  const settings = useQuery(settingsQuery);
  const patch = useSettingsPatch("Saved");
  const local = settings.data?.mode !== "server";
  return (
    <SettingsFrame section="/settings" title="Settings" lead="How this installation keeps its data and behaves while searching.">
      {settings.isPending ? <Skeleton className="h-72" label="Loading the settings" /> : null}
      {settings.isError ? <Problem title="Couldn’t load the settings." error={settings.error} onRetry={() => void settings.refetch()} /> : null}
      {settings.data ? (
        <>
          <Panel title="Where your data lives" lead="Set by the folder the app was started with. To move it, set LEADSCRAPER_DATA_DIR and restart.">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              <dt className="font-semibold">Data folder</dt>
              <dd className="font-mono text-sm [overflow-wrap:anywhere]" data-testid="data-dir">
                {settings.data.data_dir}
              </dd>
              <dt className="font-semibold">Database</dt>
              <dd className="font-mono text-sm [overflow-wrap:anywhere]">{settings.data.database}</dd>
              <dt className="font-semibold">Mode</dt>
              <dd>{local ? "Local: this computer" : "Server"}</dd>
            </dl>
          </Panel>
          <Panel title="While a search runs">
            <Toggle
              isSelected={local && settings.data.keep_awake}
              isDisabled={!local || patch.isPending}
              onChange={(keep_awake) => patch.mutate({ keep_awake })}
              description={
                local
                  ? "Stops this computer from sleeping during a search, so a long one isn’t cut short. Searches that slept anyway pick up where they stopped."
                  : "Only for local mode: a server doesn’t sleep."
              }
            >
              Keep the computer awake
            </Toggle>
            <Toggle
              isSelected={settings.data.robots_txt}
              isDisabled={patch.isPending}
              onChange={(robots_txt) => patch.mutate({ robots_txt })}
              description="Businesses’ own websites can ask crawlers to stay out of some pages (robots.txt). On by default; a search can still choose for itself."
            >
              Respect robots.txt
            </Toggle>
          </Panel>
          <Panel
            title="First-run setup"
            lead="The short tour from the first day: a system check, keys, a sample search and notifications."
            actions={
              <Link to="/setup" className={buttonClass("secondary")}>
                Run setup again
              </Link>
            }
            testId="setup-status"
          >
            <p>
              {settings.data.setup?.finished_at
                ? `Finished ${formatDateTime(settings.data.setup.finished_at as string)}.`
                : settings.data.setup?.skipped_at
                  ? `Skipped ${formatDateTime(settings.data.setup.skipped_at as string)}.`
                  : "Not done yet. Home offers it until it is finished or skipped."}
            </p>
          </Panel>
        </>
      ) : null}
    </SettingsFrame>
  );
}
