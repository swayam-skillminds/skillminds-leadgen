import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { Button, Dialog, DialogTrigger, Heading, Popover } from "react-aria-components";
import { api, unwrap } from "../api/client";
import { inboxQuery } from "../api/queries";
import { Link } from "@tanstack/react-router";
import { InboxList } from "../inbox/Inbox";
import { duration, ease, springs } from "../motion/tokens";

function BellGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M8 1.75a4 4 0 0 0-4 4v2.6L2.75 10.6v.9h10.5v-.9L12 8.35v-2.6a4 4 0 0 0-4-4Z"
        fill="var(--fb-sunflower)"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M6.4 13a1.7 1.7 0 0 0 3.2 0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** The inbox bell (A.7) with the workspace's real unread count (GET /inbox). It wiggles once
 * when a new item arrives (never on load). The panel lists the newest twenty, grouped Today /
 * Earlier, each linking to its run or setting (UI-5); /inbox has the rest. */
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
  const [bell, animate] = useAnimate();
  const seen = useRef<number | null>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!inbox.data) return;
    if (seen.current !== null && unread > seen.current && bell.current && !reduce) {
      animate(bell.current, { rotate: [0, -16, 13, -9, 5, 0] }, { duration: duration.slow * 1.5, ease: ease.move });
    }
    seen.current = unread;
  }, [inbox.data, unread, animate, bell, reduce]);
  const label = inbox.isError
    ? "Inbox: couldn’t load"
    : inbox.data
      ? `Inbox, ${unread} unread`
      : "Inbox, loading";

  return (
    <DialogTrigger>
      <Button
        aria-label={label}
        className="press relative flex min-h-10 min-w-10 items-center justify-center rounded-pill data-[hovered]:bg-paper-2"
      >
        <span ref={bell} className="flex" style={{ transformOrigin: "50% 10%" }}>
          <BellGlyph />
        </span>
        {unread > 0 ? (
          <motion.span
            key={unread}
            aria-hidden="true"
            initial={{ scale: 0.4 }}
            animate={{ scale: 1 }}
            transition={springs.bouncy}
            className="absolute top-0 right-0 min-w-5 rounded-pill border-2 border-paper bg-tangerine px-1 text-center font-mono text-[0.6875rem] leading-4 font-bold text-on-accent tabular"
          >
            {unread > 99 ? "99+" : unread}
          </motion.span>
        ) : null}
      </Button>
      <Popover placement="bottom end" offset={10} className="fb-popover w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-lg border-2 border-ink bg-surface text-ink shadow-lift">
        <Dialog ref={dialog} className="outline-none" aria-label="Inbox">
          {({ close }) => (
            <>
              <div className="flex items-center justify-between border-b-2 border-rule bg-paper-2 px-4 py-2.5">
                <Heading slot="title" className="font-display text-lg font-bold">
                  Inbox
                </Heading>
                {unread > 0 ? (
                  <Button
                    onPress={() => readAll.mutate()}
                    isDisabled={readAll.isPending}
                    className="press rounded-pill px-3 py-1.5 text-[0.8125rem] font-semibold underline decoration-2 underline-offset-4 data-[hovered]:bg-surface"
                  >
                    {readAll.isPending ? "Marking…" : "Mark all read"}
                  </Button>
                ) : null}
              </div>
              {inbox.isPending ? <p className="px-4 py-3 text-sm text-ink-2">Loading the inbox…</p> : null}
              {inbox.isError ? (
                <div className="px-4 py-3 text-sm">
                  <p>Couldn’t load the inbox: {inbox.error.message}</p>
                  <Button onPress={() => inbox.refetch()} className="press mt-2 font-semibold underline decoration-2 underline-offset-4">
                    Try again
                  </Button>
                </div>
              ) : null}
              {readAll.isError ? <p className="px-4 pt-2 text-sm">Couldn’t mark them read: {readAll.error.message}</p> : null}
              {inbox.data && inbox.data.items.length === 0 ? (
                <p className="px-4 py-4 text-sm text-ink-2">All quiet. Finished searches, problems and new sources to review show up here.</p>
              ) : null}
              {inbox.data && inbox.data.items.length > 0 ? (
                // A scroll box takes focus, so keyboard users can scroll a long inbox (axe: scrollable-region-focusable).
                <div className="max-h-96 overflow-y-auto overscroll-contain outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy" tabIndex={0} role="region" aria-label="Latest">
                  <InboxList items={inbox.data.items} compact onNavigate={close} />
                </div>
              ) : null}
              <div className="border-t-2 border-rule px-4 py-2.5">
                <Link to="/inbox" onClick={close} className="text-sm font-semibold underline decoration-2 underline-offset-4">
                  See everything{inbox.data && inbox.data.total > inbox.data.items.length ? ` (${inbox.data.total})` : ""}
                </Link>
              </div>
            </>
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}
