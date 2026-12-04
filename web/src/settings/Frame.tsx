// Settings (UI-5 §6): one frame with a section list beside every settings page. Each section
// is its own URL (/settings, /settings/keys, …) so a link can open it directly (an inbox
// item "Key missing" opens /settings/keys?secret=NAME).
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { api, unwrap, type Schemas } from "../api/client";
import { Container, PageTitle } from "../ui/Page";
import { TabMark } from "../ui/TabMark";
import { showToast } from "../ui/toast";

type SettingsUpdate = Schemas["SettingsUpdate"];

/** PATCH /settings (nested keys merge on the server), then refresh what shows them. */
export function useSettingsPatch(done?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsUpdate) => unwrap(api.PATCH("/api/v1/settings", { body: patch })),
    onSuccess: (data) => {
      queryClient.setQueryData(settingsQuery.queryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["ai"] });
      if (done) showToast({ title: done, tone: "success" });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t save that",
        description: error.message,
        tone: "error",
      }),
  });
}

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: () => unwrap(api.GET("/api/v1/settings")),
});

export const secretsQuery = queryOptions({
  queryKey: ["secrets"],
  queryFn: () => unwrap(api.GET("/api/v1/secrets")),
});

export const SECTIONS = [
  { to: "/settings", label: "General" },
  { to: "/settings/keys", label: "Keys" },
  { to: "/settings/ai", label: "AI" },
  { to: "/settings/notifications", label: "Notifications" },
  { to: "/settings/data", label: "Data and retention" },
  { to: "/settings/bundles", label: "Bundles" },
  { to: "/settings/system", label: "System" },
] as const;

export type SectionPath = (typeof SECTIONS)[number]["to"];

export function SettingsFrame({ section, title, lead, children }: { section: SectionPath; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <Container className="py-12">
      <div className="grid gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Settings" className="lg:sticky lg:top-24 lg:self-start">
          <p className="mb-2 font-display text-sm font-bold tracking-[0.08em] text-ink-2 uppercase">Settings</p>
          <ul className="flex flex-wrap gap-1.5 lg:grid lg:gap-1">
            {SECTIONS.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  activeOptions={{ exact: true }}
                  aria-current={item.to === section ? "page" : undefined}
                  className="relative inline-flex min-h-10 w-full items-center rounded-md px-3 font-semibold text-ink-2 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy aria-[current=page]:text-on-navy aria-[current=page]:hover:bg-transparent"
                >
                  {/* Each section is its own page, so the nav remounts; one constant layout id (only
                      one settings nav is ever mounted) lets the highlight glide to the new item. */}
                  {item.to === section ? <TabMark group="settings-nav" kind="block" /> : null}
                  <span className="relative">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid min-w-0 content-start gap-6">
          <PageTitle lead={lead}>{title}</PageTitle>
          {children}
        </div>
      </div>
    </Container>
  );
}
