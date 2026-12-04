// Settings → Keys (UI-5 §6, A.2 rule 4): keys are write-only and local-only. In local mode a
// key is pasted once and goes straight to the OS keychain (PUT /secrets/{name}); the page
// never shows a value, only whether one is set and where. In server mode (or with no
// keychain) it says exactly which environment variable or secret file to set instead.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button, Form } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { DrawnTick } from "../motion/Tick";
import { buttonClass } from "../ui/buttons";
import { Panel, Pill, Problem, Skeleton, TextInput } from "../ui/kit";
import { showToast } from "../ui/toast";
import { secretsQuery, SettingsFrame } from "./Frame";

type Secret = Schemas["SecretOut"];
type UsedBy = {
  kind: string;
  name: string;
  title?: string;
  lead_type?: string | null;
};

const SOURCE_WORDS: Record<string, string> = {
  keyring: "in this computer’s keychain",
  env: "from an environment variable",
  file: "from a secret file",
};

function where(source: string | null | undefined): string {
  if (!source) return "";
  if (source.startsWith("env:")) return `from the environment variable ${source.slice(4)}`;
  return SOURCE_WORDS[source] ?? `from ${source}`;
}

function usedBy(items: UsedBy[]): string {
  const names = items.map((u) =>
    u.kind === "ai_provider" ? `AI (${u.title ?? u.name})` : u.kind === "notification" ? `the notification “${u.name}”` : (u.title ?? u.name),
  );
  const unique = [...new Set(names)];
  return unique.length ? `Used by ${unique.join(", ")}.` : "";
}

/** Where a server's key goes: the exact names, copyable. */
function ServerInstructions({ secret }: { secret: Secret }) {
  return (
    <div className="grid gap-1.5 rounded-md bg-paper-2 p-3 text-sm" data-testid="server-instructions">
      <p className="font-semibold">Set it on the server, then restart the API and the worker:</p>
      <p>
        Environment variable <code className="rounded bg-surface px-1.5 py-0.5 font-mono [overflow-wrap:anywhere]">{secret.env_var}</code>
      </p>
      <p>
        or a secret file at <code className="rounded bg-surface px-1.5 py-0.5 font-mono [overflow-wrap:anywhere]">{secret.secret_file}</code>
      </p>
      {secret.standard_env.length ? (
        <p>
          {secret.standard_env.map((name, i) => (
            <span key={name}>
              {i ? " or " : "The provider’s own variable also works: "}
              <code className="rounded bg-surface px-1.5 py-0.5 font-mono">{name}</code>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/** One key: its state, what uses it, and (locally) a write-only field. `quiet` (the first-run
 * setup) makes "Add key" a secondary button, so the page's own Next stays the main action. */
export function KeyCard({ secret, writable, highlighted, quiet = false }: { secret: Secret; writable: boolean; highlighted: boolean; quiet?: boolean }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(highlighted && !secret.configured);
  const card = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (highlighted) card.current?.scrollIntoView?.({ block: "center" });
  }, [highlighted]);
  const done = () => {
    setValue("");
    setOpen(false);
    void queryClient.invalidateQueries({ queryKey: ["secrets"] });
    void queryClient.invalidateQueries({ queryKey: ["health"] });
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    void queryClient.invalidateQueries({ queryKey: ["ai"] });
  };
  // Confirmed in place, too: the card's "Set" pill draws a tick for a few seconds.
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 4000);
    return () => window.clearTimeout(timer);
  }, [justSaved]);
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/api/v1/secrets/{name}", {
          params: { path: { name: secret.name } },
          body: { value },
        }),
      ),
    onSuccess: () => {
      done();
      setJustSaved(true);
      showToast({
        title: `${secret.label} saved`,
        description: "Kept in this computer’s keychain. It is never shown again.",
        tone: "success",
      });
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/secrets/{name}", {
          params: { path: { name: secret.name } },
        }),
      ),
    onSuccess: () => {
      done();
      showToast({
        title: `${secret.label} removed from the keychain`,
        tone: "info",
      });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t remove it",
        description: error.message,
        tone: "error",
      }),
  });
  const canWrite = writable && secret.writable;
  return (
    <li
      ref={card}
      className={`grid content-start gap-3 rounded-lg border-2 bg-surface p-5 shadow-sm ${highlighted ? "border-navy" : "border-rule"}`}
      data-testid="key"
      data-secret={secret.name}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold">{secret.label}</h3>
          <p className="font-mono text-sm text-ink-2 [overflow-wrap:anywhere]">{secret.name}</p>
        </div>
        {secret.configured ? (
          <Pill tone="good">
            {justSaved ? <DrawnTick size={14} className="-my-1 text-mint-deep" /> : null}
            Set
          </Pill>
        ) : <Pill tone={secret.required ? "warn" : "neutral"}>{secret.required ? "Needed" : "Optional"}</Pill>}
      </div>
      <p className="text-ink-2">
        {secret.configured ? `Set ${where(secret.source)}. ` : "Not set. "}
        {usedBy(secret.used_by as UsedBy[])}
        {secret.register_url ? (
          <>
            {" "}
            <a href={secret.register_url} target="_blank" rel="noreferrer noopener" className="font-semibold text-ink underline decoration-2 underline-offset-4">
              Get one
            </a>
          </>
        ) : null}
      </p>
      {canWrite ? (
        open ? (
          <Form
            className="grid gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (value.trim()) save.mutate();
            }}
          >
            <TextInput
              label={secret.configured ? `New value for ${secret.label}` : `Paste ${secret.label}`}
              description="Write-only: it goes to the keychain and is never shown, not even here."
              type="password"
              autoComplete="off"
              value={value}
              onChange={setValue}
              isInvalid={save.isError}
              errorMessage={save.error?.message}
              mono
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className={buttonClass("primary")} isDisabled={!value.trim() || save.isPending}>
                Save key
              </Button>
              <Button
                className={buttonClass("quiet")}
                onPress={() => {
                  setValue("");
                  setOpen(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </Form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button className={buttonClass(secret.configured || quiet ? "secondary" : "primary")} onPress={() => setOpen(true)}>
              {secret.configured ? "Replace" : "Add key"}
            </Button>
            {secret.source === "keyring" ? (
              <Button className={buttonClass("quiet")} isDisabled={remove.isPending} onPress={() => remove.mutate()}>
                Remove from keychain
              </Button>
            ) : null}
          </div>
        )
      ) : (
        <ServerInstructions secret={secret} />
      )}
    </li>
  );
}

export function KeysSettings({ highlight }: { highlight?: string }) {
  const secrets = useQuery(secretsQuery);
  const data = secrets.data;
  const items = data
    ? [...data.items].sort(
        (a, b) => Number(b.name === highlight) - Number(a.name === highlight) || Number(a.configured) - Number(b.configured) || Number(b.required) - Number(a.required),
      )
    : [];
  return (
    <SettingsFrame
      section="/settings/keys"
      title="Keys"
      lead="Some sources and AI providers need a key. Keys are write-only: once saved, nobody can read them back here."
    >
      {secrets.isPending ? <Skeleton className="h-96" label="Loading the keys" /> : null}
      {secrets.isError ? <Problem title="Couldn’t load the keys." error={secrets.error} onRetry={() => void secrets.refetch()} /> : null}
      {data ? (
        <>
          {data.mode === "server" ? (
            <Panel
              title="This is a server"
              lead="Keys can’t be typed in on a server. Each one below says the environment variable or secret file to set instead."
              testId="server-mode"
            />
          ) : !data.writable ? (
            <Panel
              title="No keychain here"
              lead="This computer has no keychain the app can write to, so keys come from environment variables or secret files. Each one below says which."
            />
          ) : null}
          <p className="text-ink-2">
            {data.items.filter((s) => s.configured).length} of {data.items.length} set. {data.mode === "server" ? "" : data.note}
          </p>
          <ul className="grid gap-4 xl:grid-cols-2" aria-label="Keys">
            {items.map((secret) => (
              <KeyCard key={secret.name} secret={secret} writable={data.writable} highlighted={secret.name === highlight} />
            ))}
          </ul>
        </>
      ) : null}
    </SettingsFrame>
  );
}
