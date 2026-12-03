// Projects (UI-4 §1, §2): the list with counts and the last search, and one project's page:
// its overview (the workbook's Overview for everything it holds, plus the project export),
// then every find, the search history, saved searches and schedules, as tabs in the URL.
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { useCallback, useMemo, type ReactNode } from "react";
import { Button, Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { accentStyle, type Accent } from "../grid/accents";
import { StateGlyph } from "../grid/StateGlyph";
import type { CellState } from "../grid/states";
import { formatDate, formatDateTime, formatDateTimeIn, MIDPOINT, numberFormatter } from "../lib/format";
import { springs, stagger } from "../motion/tokens";
import { RecordsView } from "../records/RecordsView";
import { projectConfigsQuery, projectOverviewQuery, projectQuery, projectRunsQuery, projectsQuery, schedulesQuery } from "../records/queries";
import type { RecordsSearch } from "../records/search";
import { OverviewBody } from "../run/Report";
import { buttonClass } from "../ui/buttons";
import { Container, PageTitle } from "../ui/Page";
import { showToast } from "../ui/toast";

type Project = Schemas["Project"];
type RunSummary = Schemas["RunSummary"];

const ACCENTS: Accent[] = ["tangerine", "mint", "sky", "sunflower"];

function Problem({ title, error, onRetry }: { title: string; error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg border-2 border-ink bg-tangerine-soft p-5 text-on-accent">
      <Pip state="oops" size={64} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="[overflow-wrap:anywhere]">{error.message}</p>
      </div>
      <Button className={buttonClass("secondary")} onPress={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function ProjectCard({ project, index }: { project: Project; index: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      className="relative flex flex-col gap-3 rounded-lg border-2 border-rule bg-surface p-5 shadow-sm transition-[box-shadow,translate] duration-200 hover:-translate-y-0.5 hover:shadow-lift"
      style={accentStyle(ACCENTS[project.id % ACCENTS.length])}
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...springs.gentle, delay: index * stagger(8) }}
      data-project={project.id}
    >
      <span className="h-2 w-16 rounded-pill bg-accent" aria-hidden="true" />
      <h2 className="font-display text-xl leading-snug font-extrabold [overflow-wrap:anywhere]">
        {/* The whole card is the link's hit area (::after), one tab stop. */}
        <Link
          to="/projects/$projectId"
          params={{ projectId: String(project.id) }}
          search={{}}
          className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-navy"
        >
          {project.name}
        </Link>
      </h2>
      {project.description ? <p className="text-ink-2 [overflow-wrap:anywhere]">{project.description}</p> : null}
      <p className="mt-auto flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[0.9375rem]">
        <span>
          <span className="font-display text-2xl font-extrabold tabular">{project.organizations}</span> {project.organizations === 1 ? "find" : "finds"}
        </span>
        <span className="text-ink-2">{plural(project.runs, "search", "searches")}</span>
      </p>
      <p className="text-sm text-ink-2">{project.last_run_at ? `Last search ${formatDateTime(project.last_run_at)}` : "No searches yet"}</p>
    </motion.li>
  );
}

export function ProjectsList() {
  const projects = useQuery(projectsQuery);
  let body: ReactNode;
  if (projects.isPending) {
    body = (
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading your projects">
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex h-44 flex-col gap-3 rounded-lg border-2 border-rule bg-surface p-5">
            <span className="h-2 w-16 rounded-pill bg-paper-2" />
            <span className="h-6 w-2/3 animate-pulse rounded-pill bg-paper-2" />
            <span className="mt-auto h-7 w-1/2 animate-pulse rounded-pill bg-paper-2" />
          </li>
        ))}
      </ul>
    );
  } else if (projects.isError) {
    body = <Problem title="Couldn’t load your projects." error={projects.error} onRetry={() => void projects.refetch()} />;
  } else if (projects.data.items.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-4 rounded-xl border-2 border-dashed border-rule-strong bg-surface px-6 py-12 text-center">
        <Pip state="idle" size={120} />
        <h2 className="font-display text-2xl font-bold">No projects yet</h2>
        <p className="max-w-[48ch] text-ink-2">A project is where a search keeps its finds. Your first search makes one.</p>
        <Link to="/new" className={buttonClass("primary")}>
          Start a search
        </Link>
      </div>
    );
  } else {
    body = (
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" data-testid="projects">
        {projects.data.items.map((project, index) => (
          <ProjectCard key={project.id} project={project} index={index} />
        ))}
      </ul>
    );
  }
  return (
    <Container className="py-12">
      <PageTitle lead="Each project keeps every business its searches found, merged into one record per business.">Projects</PageTitle>
      {body}
    </Container>
  );
}

// --- One project ---------------------------------------------------------------------------------

export const PROJECT_TABS = ["overview", "finds", "history", "searches", "schedules"] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];
export type ProjectSearch = RecordsSearch & { tab?: ProjectTab };

const RUN_STATE: Record<RunSummary["status"], { glyph: CellState; label: string }> = {
  queued: { glyph: "queued", label: "waiting" },
  running: { glyph: "running", label: "exploring" },
  pausing: { glyph: "running", label: "pausing" },
  paused: { glyph: "partial", label: "paused" },
  stopping: { glyph: "running", label: "stopping" },
  completed: { glyph: "done", label: "finished" },
  failed: { glyph: "failed", label: "failed" },
  cancelled: { glyph: "skipped", label: "cancelled" },
};

function Overview({ project }: { project: Project }) {
  const overview = useQuery(projectOverviewQuery(project.id));
  const format = useMemo(() => numberFormatter(overview.data?.country), [overview.data?.country]);
  return (
    <div className="grid gap-5">
      <OverviewBody
        overview={overview}
        format={format}
        summaryLabel="About this project, as its workbook’s Overview tab puts it"
        empty={(data) => (
          <div className="flex flex-col gap-4 rounded-xl border-2 border-dashed border-rule-strong bg-surface p-6 sm:flex-row sm:items-center" data-testid="project-empty">
            <Pip state="idle" size={110} />
            <div className="grid gap-2">
              <h3 className="font-display text-2xl font-extrabold">No finds in this project yet</h3>
              <ul className="grid list-disc gap-1 pl-5 text-ink-2">
                {data.empty_reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      />
    </div>
  );
}

function History({ project }: { project: Project }) {
  const runs = useQuery(projectRunsQuery(project.id));
  if (runs.isPending) return <div className="h-64 animate-pulse rounded-lg bg-paper-2" aria-busy="true" aria-label="Loading the searches" />;
  if (runs.isError) return <Problem title="Couldn’t load the searches." error={runs.error} onRetry={() => void runs.refetch()} />;
  if (!runs.data.items.length) return <p className="text-ink-2">No searches in this project yet.</p>;
  return (
    <ol className="grid gap-3" data-testid="project-history">
      {runs.data.items.map((run) => {
        const state = RUN_STATE[run.status];
        return (
          <li key={run.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border-2 border-rule bg-surface p-4" data-run={run.id}>
            <div className="min-w-0 flex-1">
              <p className="font-semibold [overflow-wrap:anywhere]">
                Search {run.id}
                {run.config_name ? <span className="font-normal text-ink-2">{`${MIDPOINT}${run.config_name}`}</span> : null}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <StateGlyph state={state.glyph} />
                  {state.label}
                </span>
                <time dateTime={run.created_at}>{formatDateTime(run.created_at)}</time>
                <span>
                  <span className="font-semibold text-ink tabular">{run.new ?? 0}</span> new, <span className="font-semibold text-ink tabular">{run.updated ?? 0}</span> updated
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="/runs/$runId" params={{ runId: String(run.id) }} className={buttonClass("secondary")}>
                {run.status === "completed" ? "Report" : "Open"}
              </Link>
              {run.status === "completed" || run.status === "cancelled" || run.status === "paused" ? (
                <Link to="/runs/$runId/records" params={{ runId: String(run.id) }} search={{}} className={buttonClass("quiet")}>
                  Every find
                </Link>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Searches({ project }: { project: Project }) {
  const configs = useQuery(projectConfigsQuery(project.name));
  if (configs.isPending) return <div className="h-48 animate-pulse rounded-lg bg-paper-2" aria-busy="true" aria-label="Loading saved searches" />;
  if (configs.isError) return <Problem title="Couldn’t load the saved searches." error={configs.error} onRetry={() => void configs.refetch()} />;
  if (!configs.data.items.length)
    return <p className="text-ink-2">No saved searches here. A search is saved when you run it from New search; searches started from the command line aren’t.</p>;
  return (
    <ul className="grid gap-3" data-testid="project-searches">
      {configs.data.items.map((config) => (
        <li key={config.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border-2 border-rule bg-surface p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold [overflow-wrap:anywhere]">{config.name}</p>
            <p className="text-sm text-ink-2">
              {plural(config.versions, "version", "versions")}
              {MIDPOINT}
              changed {formatDate(config.updated_at ?? config.created_at)}
            </p>
          </div>
          <a href={`/api/v1/configs/${config.id}/export?format=yaml`} download className={buttonClass("quiet")}>
            Download as YAML
          </a>
        </li>
      ))}
    </ul>
  );
}

function Schedules({ project }: { project: Project }) {
  const navigate = useNavigate();
  const configs = useQuery(projectConfigsQuery(project.name));
  const schedules = useQuery(schedulesQuery);
  const runNow = useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/v1/schedules/{schedule_id}/run", { params: { path: { schedule_id: id } } })),
    onSuccess: (run) => void navigate({ to: "/runs/$runId", params: { runId: String(run.run_id) } }),
    onError: (error: Error) => showToast({ title: "Couldn’t start it", description: error.message, tone: "error" }),
  });
  if (configs.isPending || schedules.isPending) return <div className="h-48 animate-pulse rounded-lg bg-paper-2" aria-busy="true" aria-label="Loading schedules" />;
  if (configs.isError) return <Problem title="Couldn’t load the saved searches." error={configs.error} onRetry={() => void configs.refetch()} />;
  if (schedules.isError) return <Problem title="Couldn’t load the schedules." error={schedules.error} onRetry={() => void schedules.refetch()} />;
  const ids = new Set(configs.data.items.map((config) => config.id));
  const mine = schedules.data.items.filter((schedule) => ids.has(schedule.saved_config_id));
  if (!mine.length) return <p className="text-ink-2">No schedules repeat this project’s searches yet.</p>;
  return (
    <ul className="grid gap-3" data-testid="project-schedules">
      {mine.map((schedule) => (
        <li key={schedule.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border-2 border-rule bg-surface p-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold [overflow-wrap:anywhere]">
              {schedule.name || schedule.config_name}
              {schedule.enabled ? null : <span className="ml-2 rounded-pill bg-paper-2 px-2 py-0.5 text-sm font-normal">off</span>}
            </p>
            <p className="text-sm text-ink-2">
              <code className="font-mono">{schedule.cron}</code>
              {MIDPOINT}
              {schedule.timezone}
              {schedule.only_new ? `${MIDPOINT}only what’s new` : ""}
            </p>
            {schedule.next_runs?.length ? <p className="text-sm">Next: {schedule.next_runs.map((when) => formatDateTimeIn(when, schedule.timezone)).join("; ")}</p> : null}
          </div>
          <Button className={buttonClass("secondary")} isDisabled={runNow.isPending} onPress={() => runNow.mutate(schedule.id)}>
            Run now
          </Button>
        </li>
      ))}
    </ul>
  );
}

const TAB_LABELS: Record<ProjectTab, string> = {
  overview: "Overview",
  finds: "Every find",
  history: "Search history",
  searches: "Saved searches",
  schedules: "Schedules",
};

export function ProjectPage({ projectId, search, onSearch }: { projectId: number; search: ProjectSearch; onSearch: (next: ProjectSearch) => void }) {
  const project = useQuery(projectQuery(projectId));
  const tab = search.tab ?? "overview";
  const patch = useCallback((change: Partial<RecordsSearch>) => onSearch({ ...search, ...change }), [onSearch, search]);

  if (project.isError) {
    return (
      <Container className="flex flex-col items-start gap-6 py-12 sm:flex-row sm:items-center">
        <Pip state="oops" size={120} />
        <div role="alert" className="grid gap-3">
          <h1 className="font-display text-[clamp(2rem,3vw+1rem,3rem)] font-extrabold tracking-[-0.03em]">Couldn’t open this project</h1>
          <p className="text-ink-2">{project.error.message}</p>
          <Link to="/projects" className={buttonClass("secondary")}>
            See every project
          </Link>
        </div>
      </Container>
    );
  }
  if (project.isPending) {
    return (
      <Container className="grid gap-6 py-12">
        <div className="grid gap-6" aria-busy="true" aria-label="Loading the project">
          <span className="h-12 w-2/3 animate-pulse rounded-md bg-paper-2" />
          <span className="h-96 animate-pulse rounded-xl bg-paper-2" />
        </div>
      </Container>
    );
  }
  const data = project.data;
  const base = `/api/v1/projects/${data.id}/export`;
  return (
    <Container className="grid gap-8 py-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="min-w-0">
          <nav aria-label="Breadcrumbs" className="mb-2 text-sm">
            <Link to="/projects" className="font-semibold text-ink-2 underline decoration-2 underline-offset-4">
              Projects
            </Link>
          </nav>
          <h1 className="font-display text-[clamp(2.25rem,3vw+1.25rem,3.5rem)] leading-[1.02] font-extrabold tracking-[-0.03em] [overflow-wrap:anywhere]">{data.name}</h1>
          <p className="mt-2 text-lg text-ink-2">
            {plural(data.organizations, "find", "finds")}
            {MIDPOINT}
            {plural(data.runs, "search", "searches")}
            {data.last_run_at ? `${MIDPOINT}last one ${formatDateTime(data.last_run_at)}` : ""}
          </p>
          {data.description ? <p className="mt-1 max-w-[60ch] [overflow-wrap:anywhere]">{data.description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="project-export">
          <a href={`${base}.xlsx`} download className={buttonClass("primary")}>
            Download the project workbook
          </a>
          <a href={`${base}.csv`} download className={buttonClass("quiet")}>
            CSV
          </a>
          <a href={`${base}.json`} download className={buttonClass("quiet")}>
            JSON
          </a>
        </div>
      </header>
      <Tabs selectedKey={tab} onSelectionChange={(key) => onSearch({ tab: key === "overview" ? undefined : (key as ProjectTab) })}>
        <TabList aria-label="About this project" className="flex flex-wrap gap-1 border-b-2 border-rule">
          {PROJECT_TABS.map((key) => (
            <Tab
              key={key}
              id={key}
              className="relative -mb-0.5 inline-flex min-h-11 cursor-pointer items-center rounded-t-md border-b-4 border-transparent px-4 font-semibold text-ink-2 outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-navy data-[hovered]:text-ink data-[selected]:border-navy data-[selected]:text-ink"
            >
              {TAB_LABELS[key]}
            </Tab>
          ))}
        </TabList>
        <TabPanel id="overview" className="pt-6 outline-none">
          <Overview project={data} />
        </TabPanel>
        <TabPanel id="finds" className="pt-6 outline-none">
          <RecordsView source={{ kind: "project", id: data.id }} search={search} onSearch={patch} projectId={data.id} label={`Every find in ${data.name}`} />
        </TabPanel>
        <TabPanel id="history" className="pt-6 outline-none">
          <History project={data} />
        </TabPanel>
        <TabPanel id="searches" className="pt-6 outline-none">
          <Searches project={data} />
        </TabPanel>
        <TabPanel id="schedules" className="pt-6 outline-none">
          <Schedules project={data} />
        </TabPanel>
      </Tabs>
    </Container>
  );
}
