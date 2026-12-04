import { createRootRoute, createRoute, createRouter, lazyRouteComponent, type RouterHistory } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useState } from "react";
import { AppShell } from "../shell/AppShell";
import { isStep, type Step } from "../new/draft";
import { hasBeenWelcomed, Welcome } from "../welcome/Welcome";
import { validateRecordsSearch, type RecordsSearch } from "../records/search";
import { validateListSearch, type ListSearch } from "../lists/search";
import { SOURCE_TABS, type SourceTab } from "../sources/tabs";
import { isSetupStep, type SetupStep } from "../setup/steps";
import { NotFound, RouteError } from "./pages";

// Only the shell and the welcome page's first viewport are in the main chunk; every other
// screen loads on demand (and on hover/focus of its link: defaultPreload "intent").
const Home = lazy(() => import("../home/Home").then((m) => ({ default: m.Home })));
const NewSearch = lazy(() => import("../new/NewSearch").then((m) => ({ default: m.NewSearch })));
const Builder = lazy(() => import("../new/Builder").then((m) => ({ default: m.Builder })));
const RunPage = lazy(() => import("../run/RunPage").then((m) => ({ default: m.RunPage })));
const SystemPage = lazy(() => import("./SystemPage").then((m) => ({ default: m.SystemPage })));
const RunRecordsPage = lazy(() => import("../run/RunRecordsPage").then((m) => ({ default: m.RunRecordsPage })));
const ProjectsList = lazy(() => import("../projects/Projects").then((m) => ({ default: m.ProjectsList })));
const ListsPage = lazy(() => import("../lists/Lists").then((m) => ({ default: m.ListsPage })));
const ListPage = lazy(() => import("../lists/Lists").then((m) => ({ default: m.ListPage })));
const SourcesPage = lazy(() => import("../sources/Sources").then((m) => ({ default: m.SourcesPage })));
const GeneralSettings = lazy(() => import("../settings/General").then((m) => ({ default: m.GeneralSettings })));
const KeysSettings = lazy(() => import("../settings/Keys").then((m) => ({ default: m.KeysSettings })));
const AISettings = lazy(() => import("../settings/AI").then((m) => ({ default: m.AISettings })));
const NotificationsSettings = lazy(() => import("../settings/Notifications").then((m) => ({ default: m.NotificationsSettings })));
const DataSettings = lazy(() => import("../settings/Data").then((m) => ({ default: m.DataSettings })));
const BundlesSettings = lazy(() => import("../settings/Bundles").then((m) => ({ default: m.BundlesSettings })));
const InboxPage = lazy(() => import("../inbox/Inbox").then((m) => ({ default: m.InboxPage })));
const ProjectPage = lazy(() => import("../projects/Projects").then((m) => ({ default: m.ProjectPage })));
const Setup = lazy(() => import("../setup/Setup").then((m) => ({ default: m.Setup })));

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound, errorComponent: RouteError });

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

/** A lazily loaded screen without search parameters. */
const lazyPage = (path: string, Screen: React.ComponentType) =>
  page(path, () => (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  ));

// UI-5: a list's entries, with the search box, kind filter and page in the URL.
const listRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/lists/$listId",
  validateSearch: validateListSearch,
  component: function ListRoute() {
    const { listId } = listRoute.useParams();
    const search = listRoute.useSearch();
    const navigate = listRoute.useNavigate();
    const onSearch = useCallback(
      (next: ListSearch) => void navigate({ search: next, replace: true, resetScroll: false, viewTransition: false }),
      [navigate],
    );
    return (
      <Suspense fallback={null}>
        <ListPage key={listId} listId={Number(listId)} search={search} onSearch={onSearch} />
      </Suspense>
    );
  },
});

const sourcesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sources",
  // An inbox item "candidate sources proposed" opens ?tab=candidates.
  validateSearch: (search: Record<string, unknown>): { tab?: SourceTab } => ({
    tab: SOURCE_TABS.includes(search.tab as SourceTab) && search.tab !== "sources" ? (search.tab as SourceTab) : undefined,
  }),
  component: function SourcesRoute() {
    const { tab } = sourcesRoute.useSearch();
    const navigate = sourcesRoute.useNavigate();
    return (
      <Suspense fallback={null}>
        <SourcesPage
          tab={tab ?? "sources"}
          onTab={(next) => void navigate({ search: { tab: next === "sources" ? undefined : next }, replace: true, resetScroll: false, viewTransition: false })}
        />
      </Suspense>
    );
  },
});

const keysRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings/keys",
  // "not run (key missing)" cells and inbox items link here with the key's name (A.5).
  validateSearch: (search: Record<string, unknown>) => ({
    secret: typeof search.secret === "string" ? search.secret : undefined,
  }),
  component: function KeysRoute() {
    const { secret } = keysRoute.useSearch();
    return (
      <Suspense fallback={null}>
        <KeysSettings highlight={secret} />
      </Suspense>
    );
  },
});

// UI-6: the first-run setup, one step per URL (/setup?step=check|keys|preview|notify|done).
const setupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/setup",
  validateSearch: (search: Record<string, unknown>): { step?: SetupStep } => ({
    step: isSetupStep(search.step) && search.step !== "check" ? search.step : undefined,
  }),
  component: function SetupRoute() {
    const { step } = setupRoute.useSearch();
    return (
      <Suspense fallback={null}>
        <Setup step={step ?? "check"} />
      </Suspense>
    );
  },
});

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
  lazyPage("/lists", ListsPage),
  listRoute,
  sourcesRoute,
  lazyPage("/inbox", InboxPage),
  setupRoute,
  lazyPage("/settings", GeneralSettings),
  keysRoute,
  lazyPage("/settings/ai", AISettings),
  lazyPage("/settings/notifications", NotificationsSettings),
  lazyPage("/settings/data", DataSettings),
  lazyPage("/settings/bundles", BundlesSettings),
  lazyPage("/settings/system", SystemPage),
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
