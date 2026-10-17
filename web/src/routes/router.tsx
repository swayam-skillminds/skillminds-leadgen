import { createRootRoute, createRoute, createRouter, lazyRouteComponent, type RouterHistory } from "@tanstack/react-router";
import { useState } from "react";
import { Home } from "../home/Home";
import { AppShell } from "../shell/AppShell";
import { hasBeenWelcomed, Welcome } from "../welcome/Welcome";
import { NewSearch } from "../new/NewSearch";
import { NotBuilt, NotFound, RouteError, SystemPage } from "./pages";

const rootRoute = createRootRoute({ component: AppShell, notFoundComponent: NotFound, errorComponent: RouteError });

const page = (path: string, component: () => React.ReactNode) =>
  createRoute({ getParentRoute: () => rootRoute, path, component });

/** The front door: the welcome tour for a first-time visitor, Home after that. */
function Front() {
  const [welcomed, setWelcomed] = useState(hasBeenWelcomed);
  return welcomed ? <Home /> : <Welcome firstVisit onDone={() => setWelcomed(true)} />;
}

const newRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/new",
  // The welcome page's brief arrives here (UI-2 turns it into a plan).
  validateSearch: (search: Record<string, unknown>) => ({
    brief: typeof search.brief === "string" && search.brief ? search.brief : undefined,
    preset: typeof search.preset === "string" && search.preset ? search.preset : undefined,
  }),
  component: function NewRoute() {
    const { brief, preset } = newRoute.useSearch();
    return <NewSearch brief={brief} preset={preset} />;
  },
});

const routeTree = rootRoute.addChildren([
  page("/", Front),
  page("/welcome", () => <Welcome />),
  newRoute,
  page("/projects", () => <NotBuilt title="Projects" phase="UI-4" what="Projects, their searches and every record" />),
  page("/lists", () => <NotBuilt title="Lists" phase="UI-5" what="Suppression lists and erasure requests" />),
  page("/sources", () => <NotBuilt title="Sources" phase="UI-5" what="Every source, its health and its terms" />),
  page("/settings", () => <NotBuilt title="Settings" phase="UI-5" what="Keys, AI, notifications and data settings" />),
  page("/settings/system", SystemPage),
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
