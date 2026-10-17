import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { Button, Dialog, DialogTrigger, Heading, Popover } from "react-aria-components";
import { api, unwrap } from "../api/client";
import { inboxQuery } from "../api/queries";
import { formatDateTime } from "../lib/format";

function BellGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M8 1.75a4 4 0 0 0-4 4v2.6L2.75 10.6v.9h10.5v-.9L12 8.35v-2.6a4 4 0 0 0-4-4Z M6.4 13a1.7 1.7 0 0 0 3.2 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The inbox bell (A.7) with the workspace's real unread count (GET /inbox). The full
 * inbox panel comes in UI-5; this lists the newest few. */
export function InboxBell() {
  const inbox = useQuery(inboxQuery);
  const client = useQueryClient();
  const dialog = useRef<HTMLElement>(null);
  const readAll = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/inbox/read-all")),
    onSuccess: () => {
      // "Mark all read" disappears with the last unread item: keep focus in the dialog.
      dialog.current?.focus();
      return client.invalidateQueries({ queryKey: ["inbox"] });
    },
  });
  const unread = inbox.data?.unread ?? 0;
  const label = inbox.isError
    ? "Inbox: couldn’t load"
    : inbox.data
      ? `Inbox, ${unread} unread`
      : "Inbox, loading";

  return (
    <DialogTrigger>
      <Button
        aria-label={label}
        className="relative flex min-h-8 min-w-8 items-center justify-center rounded-fb data-[hovered]:bg-paper-2"
      >
        <BellGlyph />
        {unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-1 min-w-4 rounded-fb bg-ink px-1 font-mono text-[0.6875rem] leading-4 text-paper tabular"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Button>
      <Popover placement="bottom end" className="w-[min(24rem,calc(100vw-2rem))] rounded-fb border border-rule-strong bg-paper text-ink">
        <Dialog ref={dialog} className="outline-none" aria-label="Inbox">
          <div className="flex items-center justify-between border-b border-rule px-3 py-2">
            <Heading slot="title" className="text-sm font-semibold">
              Inbox
            </Heading>
            {unread > 0 ? (
              <Button
                onPress={() => readAll.mutate()}
                isDisabled={readAll.isPending}
                className="rounded-fb px-2 py-1 text-[0.8125rem] underline underline-offset-2"
              >
                {readAll.isPending ? "Marking" : "Mark all read"}
              </Button>
            ) : null}
          </div>
          {inbox.isPending ? <p className="px-3 py-3 text-sm text-ink-2">Loading the inbox</p> : null}
          {inbox.isError ? (
            <div className="px-3 py-3 text-sm">
              <p>Couldn’t load the inbox: {inbox.error.message}</p>
              <Button onPress={() => inbox.refetch()} className="mt-2 underline underline-offset-2">
                Try again
              </Button>
            </div>
          ) : null}
          {readAll.isError ? <p className="px-3 pt-2 text-sm">Couldn’t mark them read: {readAll.error.message}</p> : null}
          {inbox.data && inbox.data.items.length === 0 ? (
            <p className="px-3 py-3 text-sm text-ink-2">Nothing here yet. Finished runs, problems and new candidate sources arrive here.</p>
          ) : null}
          {inbox.data && inbox.data.items.length > 0 ? (
            <ul className="max-h-80 overflow-y-auto">
              {inbox.data.items.map((item) => (
                <li key={item.id} className="border-b border-rule px-3 py-2 last:border-b-0">
                  <p className={["text-sm", item.read ? "text-ink-2" : "font-semibold"].join(" ")}>
                    {item.read ? null : <span className="sr-only">Unread: </span>}
                    {item.title}
                  </p>
                  <p className="text-xs text-ink-2">
                    <time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
