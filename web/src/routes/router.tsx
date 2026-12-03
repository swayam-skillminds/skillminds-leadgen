import { createRootRoute, createRoute, createRouter, lazyRouteComponent, type RouterHistory } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useState } from "react";
import { AppShell } from "../shell/AppShell";
import { isStep, type Step } from "../new/draft";
import { hasBeenWelcomed, Welcome } from "../welcome/Welcome";
import { validateRecordsSearch, type RecordsSearch } from "../records/search";
import { NotBuilt, NotFound, RouteError } from "./pages";

// Only the shell and the welcome page's first viewport are in the main chunk; every other
// screen loads on demand (and on hover/focus of its link: defaultPreload "intent").
const Home = lazy(() => import("../home/Home").then((m) => ({ default: m.Home })));
const NewSearch = lazy(() => import("../new/NewSearch").then((m) => ({ default: m.NewSearch })));
const Builder = lazy(() => import("../new/Builder").then((m) => ({ default: m.Builder })));
const RunPage = lazy(() => import("../run/RunPage").then((m) => ({ default: m.RunPage })));
const SystemPage = lazy(() => import("./SystemPage").then((m) => ({ default: m.SystemPage })));
const RunRecordsPage = lazy(() => import("../run/RunRecordsPage").then((m) => ({ default: m.RunRecordsPage })));
const ProjectsList = lazy(() => import("../projects/Projects").then((m) => ({ default: m.ProjectsList })));
const ProjectPage = lazy(() => import("../projects/Projects").then((m) => ({ default: m.ProjectPage })));

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound, errorComponent: RouteError });

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

/** The front door: the welcome tour for a first-time visitor, Home after that. */
function Front() {
  const [welcomed, setWelcomed] = useState(hasBeenWelcomed);
  return welcomed ? (
    <Suspense fallback={null}>
      <Home />
    </Suspense>
  ) : (
    <Welcome firstVisit onDone={() => setWelcomed(true)} />
  );
}

const newRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/new",
  // The welcome page's brief arrives here; ?preset=FILE opens a ready-made search.
  validateSearch: (search: Record<string, unknown>) => ({
    brief: typeof search.brief === "string" && search.brief ? search.brief : undefined,
    preset: typeof search.preset === "string" && search.preset ? search.preset : undefined,
  }),
  component: function NewRoute() {
    const { brief, preset } = newRoute.useSearch();
    return (
      <Suspense fallback={null}>
        <NewSearch brief={brief} preset={preset} />
      </Suspense>
    );
  },
});

const buildRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/new/build",
  validateSearch: (search: Record<string, unknown>): { step: Step; mode: "form" | "config" } => ({
    step: isStep(search.step) ? search.step : "basics",
    mode: search.mode === "config" ? "config" : "form",
  }),
  component: function BuildRoute() {
    const { step, mode } = buildRoute.useSearch();
    return (
      <Suspense fallback={<div className="min-h-dvh" />}>
        <Builder step={step} mode={mode} />
      </Suspense>
    );
  },
});

const RUN_TABS = ["failures", "units", "estimate"] as const;
type RunTab = (typeof RUN_TABS)[number];

const runRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/runs/$runId",
  // The open tab lives in the URL (A.6: linkable): ?tab=failures|units|estimate.
  validateSearch: (search: Record<string, unknown>): { tab?: RunTab } => ({
    tab: RUN_TABS.includes(search.tab as RunTab) ? (search.tab as RunTab) : undefined,
  }),
  component: function RunRoute() {
    const { runId } = runRoute.useParams();
    const { tab } = runRoute.useSearch();
    const navigate = runRoute.useNavigate();
    return (
      <Suspense fallback={null}>
        <RunPage
          key={runId}
          runId={Number(runId)}
          tab={tab ?? "failures"}
          onTabChange={(next) => void navigate({ search: { tab: next }, replace: true, resetScroll: false, viewTransition: false })}
        />
      </Suspense>
    );
  },
});

// UI-4: a search's every find, with its comparison and the open find, all in the URL.
const runRecordsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/runs/$runId/records",
  validateSearch: validateRecordsSearch,
  component: function RunRecordsRoute() {
    const { runId } = runRecordsRoute.useParams();
    const search = runRecordsRoute.useSearch();
    const navigate = runRecordsRoute.useNavigate();
    const onSearch = useCallback(
      (next: RecordsSearch) => void navigate({ search: next, replace: true, resetScroll: false, viewTransition: false }),
      [navigate],
    );
    return (
      <Suspense fallback={null}>
        <RunRecordsPage key={runId} runId={Number(runId)} search={search} onSearch={onSearch} />
      </Suspense>
    );
  },
});

const PROJECT_TABS = ["overview", "finds", "history", "searches", "schedules"] as const;
type ProjectTab = (typeof PROJECT_TABS)[number];

const projectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projects/$projectId",
  validateSearch: (search: Record<string, unknown>): RecordsSearch & { tab?: ProjectTab } => ({
    ...validateRecordsSearch(search),
    tab: PROJECT_TABS.includes(search.tab as ProjectTab) && search.tab !== "overview" ? (search.tab as ProjectTab) : undefined,
  }),
  component: function ProjectRoute() {
    const { projectId } = projectRoute.useParams();
    const search = projectRoute.useSearch();
    const navigate = projectRoute.useNavigate();
    const onSearch = useCallback(
      (next: RecordsSearch & { tab?: ProjectTab }) => void navigate({ search: next, replace: true, resetScroll: false, viewTransition: false }),
      [navigate],
    );
    return (
      <Suspense fallback={null}>
        <ProjectPage key={projectId} projectId={Number(projectId)} search={search} onSearch={onSearch} />
      </Suspense>
    );
  },
});

const routeTree = rootRoute.addChildren([
  page("/", Front),
  page("/welcome", () => <Welcome />),
  newRoute,
  buildRoute,
  runRoute,
  runRecordsRoute,
  page("/projects", () => (
    <Suspense fallback={null}>
      <ProjectsList />
    </Suspense>
  )),
  projectRoute,
  page("/lists", () => <NotBuilt title="Lists" phase="UI-5" what="Suppression lists and erasure requests" />),
  page("/sources", () => <NotBuilt title="Sources" phase="UI-5" what="Every source, its health and its terms" />),
  page("/settings", () => <NotBuilt title="Settings" phase="UI-5" what="Keys, AI, notifications and data settings" />),
  page("/settings/system", () => (
    <Suspense fallback={null}>
      <SystemPage />
    </Suspense>
  )),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings/keys",
    // "not run (key missing)" cells link here with the key's name (A.5).
    validateSearch: (search: Record<string, unknown>) => ({
      secret: typeof search.secret === "string" ? search.secret : undefined,
    }),
    component: () => <NotBuilt title="Keys" phase="UI-5" what="Adding and replacing keys" />,
  }),
  // The living style guide (/specimen): outside the navigation, loaded only when opened.
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/specimen",
    component: lazyRouteComponent(() => import("../specimen/Specimen")),
  }),
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history,
    defaultPreload: "intent",
    scrollRestoration: true,
    // Route changes cross-fade with a short rise (styles/index.css), where the browser
    // supports view transitions; elsewhere they are instant.
    defaultViewTransition: true,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
