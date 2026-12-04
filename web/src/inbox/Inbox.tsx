// The inbox (UI-5 §2): newest first, grouped Today / Earlier, each item linking to its run or
// setting; opening one marks it read, and "Mark all read" is shared state (POST /inbox/…).
// The same list sits in the bell's panel and on /inbox (the phone's way in).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import { Button } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { EmptyState, Pill, Problem, SegmentButtons, Skeleton, type Tone } from "../ui/kit";
import { Container, PageTitle } from "../ui/Page";

export type InboxItem = Schemas["InboxItemOut"];
type ItemTarget = {
  run_id?: number;
  project_id?: number;
  setting?: string;
  secret?: string;
  page?: string;
  tab?: string;
  schedule_id?: number;
};

export const KIND_WORDS: Record<string, { label: string; tone: Tone }> = {
  run_completed: { label: "Finished", tone: "good" },
  run_failed: { label: "Failed", tone: "bad" },
  needs_attention: { label: "Needs attention", tone: "warn" },
  post_skipped: { label: "Not finished", tone: "warn" },
  key_missing: { label: "Key missing", tone: "warn" },
  candidates_proposed: { label: "New sources", tone: "info" },
  schedule_fired: { label: "Schedule", tone: "info" },
};

/** The kinds that ask for something: Home's "Needs attention" shows the unread ones. */
export const ATTENTION_KINDS = new Set(["run_failed", "needs_attention", "post_skipped", "key_missing", "candidates_proposed"]);

/** Where an item leads: its run, a key in Settings, or the source candidates. */
export function ItemLink({ item, className, onOpen, children }: { item: InboxItem; className?: string; onOpen?: () => void; children: ReactNode }) {
  const target = (item.link ?? {}) as ItemTarget;
  if (target.setting === "keys") {
    return (
      <Link to="/settings/keys" search={{ secret: target.secret }} className={className} onClick={onOpen}>
        {children}
      </Link>
    );
  }
  if (target.page === "sources") {
    return (
      <Link to="/sources" search={{ tab: "candidates" }} className={className} onClick={onOpen}>
        {children}
      </Link>
    );
  }
  const runId = target.run_id ?? item.run_id;
  if (runId) {
    return (
      <Link to="/runs/$runId" params={{ runId: String(runId) }} search={{}} className={className} onClick={onOpen}>
        {children}
      </Link>
    );
  }
  return <span className={className}>{children}</span>;
}

function isToday(iso: string, now = new Date()) {
  const date = new Date(iso);
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      unwrap(
        api.POST("/api/v1/inbox/{item_id}/read", {
          params: { path: { item_id: id } },
        }),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["inbox"] }),
  });
}

/** Items grouped Today / Earlier (by the viewer's day), newest first as the API sends them. */
export function InboxList({ items, compact = false, onNavigate }: { items: InboxItem[]; compact?: boolean; onNavigate?: () => void }) {
  const markRead = useMarkRead();
  const groups = [
    { title: "Today", items: items.filter((i) => isToday(i.created_at)) },
    { title: "Earlier", items: items.filter((i) => !isToday(i.created_at)) },
  ].filter((g) => g.items.length);
  return (
    <div className="grid">
      {groups.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className={`bg-paper-2 font-display font-bold text-ink-2 ${compact ? "px-4 py-1 text-xs tracking-[0.08em] uppercase" : "px-4 py-1.5 text-sm"}`}>
            {group.title}
          </h3>
          <ul>
            {group.items.map((item) => {
              const kind = KIND_WORDS[item.kind] ?? {
                label: item.kind,
                tone: "neutral" as Tone,
              };
              return (
                <li key={item.id} className="relative border-b border-rule px-4 py-2.5 last:border-b-0 hover:bg-paper-2" data-testid="inbox-item" data-kind={item.kind}>
                  <div className="flex items-start gap-2.5">
                    <span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-pill ${item.read ? "" : "bg-tangerine"}`} />
                    <div className="min-w-0 flex-1">
                      <p className={`${compact ? "text-sm" : ""} ${item.read ? "text-ink-2" : "font-semibold"}`}>
                        {item.read ? null : <span className="sr-only">Unread: </span>}
                        <ItemLink
                          item={item}
                          className="outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-navy"
                          onOpen={() => {
                            if (!item.read) markRead.mutate(item.id);
                            onNavigate?.();
                          }}
                        >
                          {item.title}
                        </ItemLink>
                      </p>
                      {!compact && item.body ? <p className="mt-0.5 text-sm text-ink-2 [overflow-wrap:anywhere]">{item.body}</p> : null}
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-[0.8125rem] text-ink-2">
                        <Pill tone={kind.tone}>{kind.label}</Pill>
                        <time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

const PAGE = 50;

export function InboxPage() {
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const inbox = useQuery({
    queryKey: ["inbox", { limit, unread: unreadOnly }],
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/inbox", {
          params: { query: { limit, unread: unreadOnly || undefined } },
        }),
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
  });
  const readAll = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/inbox/read-all")),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["inbox"] }),
  });
  const data = inbox.data;
  return (
    <Container className="grid max-w-[52rem] gap-6 py-12">
      <PageTitle lead="Finished searches, problems and new sources to review, newest first. Read state is shared by everyone using this workspace.">Inbox</PageTitle>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentButtons
          label="Show"
          selected={unreadOnly ? "unread" : "all"}
          onSelect={(id) => setUnreadOnly(id === "unread")}
          items={[
            { id: "all", label: "Everything" },
            { id: "unread", label: "Unread", count: data?.unread },
          ]}
        />
        {data && data.unread > 0 ? (
          <Button className={buttonClass("secondary")} isDisabled={readAll.isPending} onPress={() => readAll.mutate()}>
            Mark all read
          </Button>
        ) : null}
      </div>
      {inbox.isPending ? <Skeleton className="h-96" label="Loading the inbox" /> : null}
      {inbox.isError ? <Problem title="Couldn’t load the inbox." error={inbox.error} onRetry={() => void inbox.refetch()} /> : null}
      {data ? (
        data.items.length ? (
          <div className="overflow-hidden rounded-lg border-2 border-rule bg-surface">
            <InboxList items={data.items} />
          </div>
        ) : (
          <EmptyState title={unreadOnly ? "All read" : "All quiet"}>Finished searches, problems and new sources to review show up here.</EmptyState>
        )
      ) : null}
      {data && data.total > data.items.length ? (
        <div>
          <Button className={buttonClass("quiet")} isDisabled={inbox.isFetching} onPress={() => setLimit((n) => n + PAGE)}>
            Show older ({data.total - data.items.length} more)
          </Button>
        </div>
      ) : null}
    </Container>
  );
}
