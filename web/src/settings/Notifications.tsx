// Settings → Notifications (UI-5 §6): where the app says a search finished, failed or needs
// attention. Targets: desktop (local mode only), a webhook (Slack, Teams, any JSON hook) or
// email. The API masks webhook URLs; the page never has the full one after saving. An SMTP
// password is a key (notify-…), set in Keys, never typed here.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Button, Checkbox, Form } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { EmptyState, ModalShell, Panel, Pill, Problem, SegmentButtons, SelectField, Skeleton, TextInput, Toggle } from "../ui/kit";
import { showToast } from "../ui/toast";
import { SettingsFrame, settingsQuery } from "./Frame";

type Target = Schemas["NotificationOut"];
type Kind = "desktop" | "webhook" | "email";
type EventId = (typeof EVENTS)[number]["id"];

export const EVENTS = [
  { id: "run_completed", label: "A search finished" },
  { id: "run_failed", label: "A search failed" },
  {
    id: "needs_attention",
    label: "Something needs attention (a source blocked, a key missing)",
  },
] as const;

const KIND_WORDS: Record<string, string> = {
  desktop: "On this computer",
  webhook: "Webhook",
  email: "Email",
};

export const targetsQuery = {
  queryKey: ["notifications"],
  queryFn: () => unwrap(api.GET("/api/v1/notifications", { params: { query: { limit: 200 } } })),
};

function EventBox({ checked, onChange, children, isDisabled }: { checked: boolean; onChange: (next: boolean) => void; children: string; isDisabled?: boolean }) {
  return (
    <Checkbox
      isSelected={checked}
      onChange={onChange}
      isDisabled={isDisabled}
      className="group flex cursor-pointer items-start gap-2.5 py-1 data-[disabled]:cursor-not-allowed"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[4px] border-2 border-ink bg-surface group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-navy group-data-[selected]:bg-navy"
      >
        <svg viewBox="0 0 12 12" className="size-3 opacity-0 group-data-[selected]:opacity-100" aria-hidden="true">
          <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="var(--fb-on-navy)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>{children}</span>
    </Checkbox>
  );
}

function describe(target: Target): string {
  const config = target.config as {
    url?: string;
    to?: string[];
    host?: string;
  };
  if (target.kind === "webhook") return config.url ?? "";
  if (target.kind === "email") return `To ${(config.to ?? []).join(", ")} via ${config.host ?? "?"}`;
  return "A notification on this computer";
}

function TargetCard({ target, local }: { target: Target; local: boolean }) {
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const update = useMutation({
    mutationFn: (body: Schemas["NotificationUpdate"]) =>
      unwrap(
        api.PATCH("/api/v1/notifications/{target_id}", {
          params: { path: { target_id: target.id } },
          body,
        }),
      ),
    onSuccess: refresh,
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t save that",
        description: error.message,
        tone: "error",
      }),
  });
  const test = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/notifications/{target_id}/test", {
          params: { path: { target_id: target.id } },
        }),
      ),
    onSuccess: (result) => {
      refresh();
      showToast(
        result.ok
          ? { title: `Test sent to ${target.name}`, tone: "success" }
          : {
              title: `${target.name} didn’t take it`,
              description: result.error,
              tone: "error",
            },
      );
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t send the test",
        description: error.message,
        tone: "error",
      }),
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/notifications/{target_id}", {
          params: { path: { target_id: target.id } },
        }),
      ),
    onSuccess: () => {
      refresh();
      showToast({ title: `${target.name} removed`, tone: "info" });
    },
  });
  const [editingUrl, setEditingUrl] = useState(false);
  const [url, setUrl] = useState("");
  const events = new Set(target.events);
  const desktopOff = target.kind === "desktop" && !local;
  const secretName = (target.config as { password_secret_name?: string }).password_secret_name;
  return (
    <li className="grid content-start gap-4 rounded-lg border-2 border-rule bg-surface p-5 shadow-sm" data-testid="notification" data-target={target.name}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold [overflow-wrap:anywhere]">{target.name}</h3>
          <p className="text-sm text-ink-2 [overflow-wrap:anywhere]">
            {KIND_WORDS[target.kind] ?? target.kind}: <span className={target.kind === "webhook" ? "font-mono" : ""}>{describe(target)}</span>
          </p>
        </div>
        {desktopOff ? <Pill tone="warn">Local mode only</Pill> : target.enabled ? <Pill tone="good">On</Pill> : <Pill>Off</Pill>}
      </div>
      <Toggle isSelected={target.enabled} isDisabled={update.isPending} onChange={(enabled) => update.mutate({ enabled })}>
        Send notifications here
      </Toggle>
      <fieldset className="grid gap-0.5">
        <legend className="mb-1 font-semibold">Tell me when</legend>
        {EVENTS.map((event) => (
          <EventBox
            key={event.id}
            checked={events.has(event.id)}
            isDisabled={update.isPending}
            onChange={(on) => {
              const next = EVENTS.map((e) => e.id).filter((id) => (id === event.id ? on : events.has(id)));
              update.mutate({ events: next });
            }}
          >
            {event.label}
          </EventBox>
        ))}
      </fieldset>
      {target.kind === "email" && secretName ? (
        <p className="text-sm text-ink-2">
          Its password is the key <code className="font-mono">{secretName}</code>
          {target.secret_configured ? ", which is set." : ", which isn’t set yet. "}
          {target.secret_configured ? null : (
            <Link to="/settings/keys" search={{ secret: secretName }} className="font-semibold text-ink underline decoration-2 underline-offset-4">
              Add it in Keys
            </Link>
          )}
        </p>
      ) : null}
      {target.kind === "webhook" && editingUrl ? (
        <Form
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            update.mutate({ config: { url: url.trim() } }, { onSuccess: () => setEditingUrl(false) });
          }}
        >
          <TextInput label="New webhook address" type="url" value={url} onChange={setUrl} isRequired autoComplete="off" mono />
          <div className="flex gap-2">
            <Button type="submit" className={buttonClass("primary")} isDisabled={!/^https?:\/\//.test(url.trim()) || update.isPending}>
              Save address
            </Button>
            <Button className={buttonClass("quiet")} onPress={() => setEditingUrl(false)}>
              Cancel
            </Button>
          </div>
        </Form>
      ) : null}
      <p className="text-sm text-ink-2">
        {target.last_sent_at ? (
          <>
            Last sent <time dateTime={target.last_sent_at}>{formatDateTime(target.last_sent_at)}</time>.
          </>
        ) : (
          "Nothing sent yet."
        )}
        {target.last_error ? <span className="block font-semibold text-ink">Last problem: {target.last_error}</span> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button className={buttonClass("secondary")} isDisabled={test.isPending || desktopOff} onPress={() => test.mutate()}>
          {test.isPending ? "Sending…" : "Send test"}
        </Button>
        {target.kind === "webhook" && !editingUrl ? (
          <Button
            className={buttonClass("quiet")}
            onPress={() => {
              setUrl("");
              setEditingUrl(true);
            }}
          >
            Change address
          </Button>
        ) : null}
        <Button className={buttonClass("quiet")} aria-label={`Remove ${target.name}`} isDisabled={remove.isPending} onPress={() => remove.mutate()}>
          Remove
        </Button>
      </div>
    </li>
  );
}

export function NewTargetDialog({ isOpen, onOpenChange, local }: { isOpen: boolean; onOpenChange: (open: boolean) => void; local: boolean }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>("webhook");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("587");
  const [security, setSecurity] = useState("starttls");
  const [username, setUsername] = useState("");
  const [secret, setSecret] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [events, setEvents] = useState<EventId[]>(EVENTS.map((e) => e.id));
  const recipients = to
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const config =
    kind === "webhook"
      ? { url: url.trim() }
      : kind === "email"
        ? {
            host: host.trim(),
            port: Number(port) || 587,
            security,
            ...(username.trim() ? { username: username.trim() } : {}),
            ...(secret.trim()
              ? {
                  password_secret_name: `notify-${secret.trim().replace(/^notify-/, "")}`,
                }
              : {}),
            from: from.trim(),
            to: recipients,
          }
        : {};
  const ready =
    name.trim() &&
    events.length > 0 &&
    (kind === "desktop" || (kind === "webhook" && /^https?:\/\/\S+/.test(url.trim())) || (kind === "email" && host.trim() && from.trim() && recipients.length > 0));
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/notifications", {
          body: { name: name.trim(), kind, config, events, enabled: true },
        }),
      ),
    onSuccess: (target) => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      void queryClient.invalidateQueries({ queryKey: ["secrets"] });
      onOpenChange(false);
      showToast({
        title: `${target.name} added`,
        description: "Send it a test to check it works.",
        tone: "success",
      });
    },
  });
  const kinds = [
    ...(local ? [{ id: "desktop" as Kind, label: "This computer" }] : []),
    { id: "webhook" as Kind, label: "Webhook" },
    { id: "email" as Kind, label: "Email" },
  ];
  return (
    <ModalShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Add a place to notify"
      lead="Only the search’s name, its counts and a link are sent, never the finds themselves."
      testId="notification-dialog"
      wide
    >
      <Form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) create.mutate();
        }}
      >
        <SegmentButtons label="Where" items={kinds} selected={kind} onSelect={setKind} />
        <TextInput label="Name" description="So you can tell them apart, like “Sales channel”." value={name} onChange={setName} isRequired />
        {kind === "webhook" ? (
          <TextInput
            label="Webhook address"
            description="A Slack or Teams incoming webhook, or any address that accepts JSON. After saving, only its site is shown."
            type="url"
            value={url}
            onChange={setUrl}
            isRequired
            autoComplete="off"
            mono
          />
        ) : null}
        {kind === "email" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextInput label="Mail server" value={host} onChange={setHost} isRequired placeholder="smtp.example.com" />
            <TextInput label="Port" value={port} onChange={setPort} inputMode="numeric" />
            <SelectField
              id="smtp-security"
              label="Security"
              value={security}
              onChange={setSecurity}
              options={[
                { value: "starttls", label: "STARTTLS (usual on 587)" },
                { value: "ssl", label: "SSL (usual on 465)" },
                { value: "none", label: "None" },
              ]}
            />
            <TextInput label="User name (optional)" value={username} onChange={setUsername} autoComplete="off" />
            <TextInput
              label="Password key name (optional)"
              description="The password is a key, set in Keys, never here. It is stored as notify-NAME."
              value={secret}
              onChange={setSecret}
              placeholder="smtp"
            />
            <TextInput label="From" type="email" value={from} onChange={setFrom} isRequired />
            <TextInput label="To" description="One or more addresses, separated by commas." value={to} onChange={setTo} isRequired className="sm:col-span-2" />
          </div>
        ) : null}
        <fieldset className="grid gap-0.5">
          <legend className="mb-1 font-semibold">Tell me when</legend>
          {EVENTS.map((event) => (
            <EventBox
              key={event.id}
              checked={events.includes(event.id)}
              onChange={(on) => setEvents(EVENTS.map((e) => e.id).filter((id) => (id === event.id ? on : events.includes(id))))}
            >
              {event.label}
            </EventBox>
          ))}
        </fieldset>
        {create.isError ? (
          <p role="alert" className="font-semibold text-tangerine-deep">
            Couldn’t add it: {create.error.message}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-3">
          <Button slot="close" className={buttonClass("secondary")}>
            Cancel
          </Button>
          <Button type="submit" className={buttonClass("primary")} isDisabled={!ready || create.isPending}>
            Add it
          </Button>
        </div>
      </Form>
    </ModalShell>
  );
}

export function NotificationsSettings() {
  const targets = useQuery(targetsQuery);
  const settings = useQuery(settingsQuery);
  const [adding, setAdding] = useState(false);
  const local = settings.data ? settings.data.mode !== "server" : true;
  return (
    <SettingsFrame
      section="/settings/notifications"
      title="Notifications"
      lead="Hear when a search finishes or needs you, on this computer, in a chat channel or by email."
    >
      <Panel
        title="Where to tell you"
        actions={
          <Button className={buttonClass("primary")} onPress={() => setAdding(true)}>
            Add a place
          </Button>
        }
      >
        {targets.isPending ? <Skeleton className="h-48" label="Loading the notification targets" /> : null}
        {targets.isError ? <Problem title="Couldn’t load the notifications." error={targets.error} onRetry={() => void targets.refetch()} /> : null}
        {targets.data ? (
          targets.data.items.length ? (
            <ul className="grid gap-4 xl:grid-cols-2" aria-label="Notification targets">
              {targets.data.items.map((target) => (
                <TargetCard key={target.id} target={target} local={local} />
              ))}
            </ul>
          ) : (
            <EmptyState title="Nowhere yet">The inbox bell always has the news. Add a place to hear it elsewhere too.</EmptyState>
          )
        ) : null}
      </Panel>
      {adding ? <NewTargetDialog isOpen onOpenChange={setAdding} local={local} /> : null}
    </SettingsFrame>
  );
}
