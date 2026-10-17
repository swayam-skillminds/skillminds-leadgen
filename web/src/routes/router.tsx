import { createRootRoute, createRoute, createRouter, lazyRouteComponent, type RouterHistory } from "@tanstack/react-router";
import { AppShell } from "../shell/AppShell";
import { Home, NotBuilt, NotFound, SystemPage } from "./pages";

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound });

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

const routeTree = rootRoute.addChildren([
  page("/", Home),
  page("/projects", () => <NotBuilt title="Projects" phase="UI-4" />),
  page("/new", () => <NotBuilt title="New search" phase="UI-2" />),
  page("/lists", () => <NotBuilt title="Lists" phase="UI-5" />),
  page("/sources", () => <NotBuilt title="Sources" phase="UI-5" />),
  page("/settings", () => <NotBuilt title="Settings" phase="UI-5" />),
  page("/settings/system", SystemPage),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/settings/keys",
    // "not run (key missing)" cells link here with the key's name (A.5).
    validateSearch: (search: Record<string, unknown>) => ({
      secret: typeof search.secret === "string" ? search.secret : undefined,
    }),
    component: () => <NotBuilt title="Keys" phase="UI-5" />,
  }),
  // The specimen (UI-1): a dev route, outside the navigation, loaded only when opened.
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/specimen",
    component: lazyRouteComponent(() => import("../specimen/Specimen")),
  }),
]);

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history, defaultPreload: "intent", scrollRestoration: true });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
