// Settings → AI (UI-5 §6): the workspace's provider order (drag, or the up/down buttons from
// the keyboard), whether searches may use a provider that bills separately, the default
// budgets, a test call per provider and this month's spend (GET /ai/usage?since=). The
// order is stored as workspace settings (ai.providers); a search's own config still wins.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Reorder, useDragControls } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { Button, Label, Radio, RadioGroup } from "react-aria-components";
import { api, unwrap } from "../api/client";
import { buttonClass } from "../ui/buttons";
import { LargeScreenNote, Panel, Pill, Problem, Skeleton, TextInput, type Tone } from "../ui/kit";
import { SettingsFrame, settingsQuery, useSettingsPatch } from "./Frame";

type Provider = {
  name: string;
  kind?: string;
  worker_model?: string | null;
  key_configured?: boolean | null;
  needs_key?: boolean;
  usable?: boolean;
  problem?: string | null;
  bills_separately?: boolean;
  in_workspace_chain?: boolean;
};
type Entry = string | { name?: string; kind?: string; [key: string]: unknown };

const KIND_LABEL: Record<string, string> = {
  claude_code_cli: "Claude Code (your subscription)",
  anthropic: "Anthropic API",
  openai: "OpenAI API",
  gemini: "Google Gemini API",
  openai_compatible: "OpenAI-compatible server",
};

const providersQuery = {
  queryKey: ["ai", "providers"],
  queryFn: () => unwrap(api.GET("/api/v1/ai/providers")),
};

function monthStart(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const entryName = (entry: Entry) => (typeof entry === "string" ? entry : String(entry.name ?? entry.kind ?? ""));
const label = (p: Provider) => (!p.kind || p.name === p.kind ? (KIND_LABEL[p.name] ?? p.name) : `${p.name} (${KIND_LABEL[p.kind] ?? p.kind})`);

function providerState(p: Provider): { tone: Tone; text: string } {
  if (p.usable) return { tone: "good", text: p.needs_key ? "Ready, key set" : "Ready" };
  if (p.needs_key && !p.key_configured) return { tone: "warn", text: "Needs a key" };
  return { tone: "bad", text: "Not usable" };
}

function TestButton({ provider }: { provider: Provider }) {
  const test = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/ai/providers/{name}/test", {
          params: { path: { name: provider.name } },
        }),
      ),
  });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button className={buttonClass("quiet")} aria-label={`Test: ${label(provider)}`} isDisabled={test.isPending} onPress={() => test.mutate()}>
        {test.isPending ? "Testing…" : "Test"}
      </Button>
      <span role="status" className="text-sm">
        {test.data
          ? test.data.ok
            ? `Works: ${test.data.model ?? "the model"} answered in ${test.data.latency_ms ?? "?"} ms (${usd.format(test.data.cost_usd)})`
            : `Didn’t work: ${test.data.error ?? "no answer"}`
          : test.isError
            ? `Couldn’t test: ${test.error.message}`
            : ""}
      </span>
    </span>
  );
}

function ChainItem({
  provider,
  index,
  count,
  onMove,
  onRemove,
  onDragEnd,
}: {
  provider: Provider;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  onDragEnd: () => void;
}) {
  const controls = useDragControls();
  const state = providerState(provider);
  const name = label(provider);
  return (
    <Reorder.Item
      value={provider.name}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      className="grid gap-2 rounded-lg border-2 border-rule bg-surface p-4 shadow-sm"
      data-testid="chain-provider"
      data-provider={provider.name}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          onPointerDown={(event) => controls.start(event)}
          className="grid size-9 cursor-grab touch-none place-items-center rounded-md border-2 border-rule font-bold text-ink-2 select-none active:cursor-grabbing"
          title="Drag to reorder"
        >
          ⠿
        </span>
        <span className="font-mono text-sm text-ink-2 tabular">{index + 1}.</span>
        <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{name}</span>
        <Pill tone={state.tone}>{state.text}</Pill>
        {provider.bills_separately ? <Pill tone="info">Billed separately</Pill> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button className={buttonClass("quiet")} aria-label={`Move up: ${name}`} isDisabled={index === 0} onPress={() => onMove(index, index - 1)}>
          Move up
        </Button>
        <Button className={buttonClass("quiet")} aria-label={`Move down: ${name}`} isDisabled={index === count - 1} onPress={() => onMove(index, index + 1)}>
          Move down
        </Button>
        <Button className={buttonClass("quiet")} aria-label={`Stop using: ${name}`} isDisabled={count === 1} onPress={onRemove}>
          Stop using
        </Button>
        <TestButton provider={provider} />
      </div>
      {provider.problem ? <p className="text-sm text-ink-2">{provider.problem}</p> : null}
    </Reorder.Item>
  );
}

function Chain({ providers, stored }: { providers: Provider[]; stored: Entry[] }) {
  const patch = useSettingsPatch("Provider order saved");
  const queryClient = useQueryClient();
  // The parent remounts this with the server's order as its key, so the order starts from it.
  const [order, setOrderState] = useState<string[]>(() => {
    const names = providers.filter((p) => p.in_workspace_chain).map((p) => p.name);
    return names.length ? names : ["claude_code_cli"];
  });
  const latest = useRef(order);
  const setOrder = (next: string[]) => {
    latest.current = next;
    setOrderState(next);
  };
  const byName = new Map(providers.map((p) => [p.name, p]));
  const save = (names: string[]) => {
    const raw = new Map(stored.map((e) => [entryName(e), e]));
    patch.mutate(
      { ai: { providers: names.map((n) => raw.get(n) ?? n) } },
      {
        onSettled: () => void queryClient.invalidateQueries({ queryKey: ["ai", "providers"] }),
      },
    );
  };
  const change = (next: string[]) => {
    setOrder(next);
    save(next);
  };
  const move = (from: number, to: number) => {
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    change(next);
  };
  const unused = providers.filter((p) => !order.includes(p.name));
  return (
    <>
      <Panel
        title="Which AI, in what order"
        lead="Searches try the first; if it can’t answer, the next. A search’s own AI settings still win. Drag the handle, or use Move up and Move down."
      >
        <Reorder.Group axis="y" values={order} onReorder={setOrder} className="grid gap-3" aria-label="Providers in use, first preferred">
          {order.map((name, index) => (
            <ChainItem
              key={name}
              provider={byName.get(name) ?? { name }}
              index={index}
              count={order.length}
              onMove={move}
              onRemove={() => change(order.filter((n) => n !== name))}
              onDragEnd={() => save(latest.current)}
            />
          ))}
        </Reorder.Group>
      </Panel>
      {unused.length ? (
        <Panel title="Not in use">
          <ul className="grid gap-3">
            {unused.map((p) => {
              const state = providerState(p);
              return (
                <li
                  key={p.name}
                  className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed border-rule-strong p-4"
                  data-testid="unused-provider"
                  data-provider={p.name}
                >
                  <span className="min-w-0 flex-1 font-semibold">{label(p)}</span>
                  <Pill tone={state.tone}>{state.text}</Pill>
                  {p.bills_separately ? <Pill tone="info">Billed separately</Pill> : null}
                  <Button className={buttonClass("secondary")} aria-label={`Use it: ${label(p)}`} onPress={() => change([...order, p.name])}>
                    Use it
                  </Button>
                </li>
              );
            })}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}

const BILLING = [
  {
    id: "search",
    text: "Let each search decide",
    help: "Only a search that allows it uses one.",
  },
  {
    id: "allow",
    text: "Allow them",
    help: "Searches may use the APIs above, in the order above.",
  },
  {
    id: "never",
    text: "Never",
    help: "Searches never call a provider that bills separately.",
  },
];

function Billing({ ai }: { ai: Record<string, unknown> }) {
  const patch = useSettingsPatch("Saved");
  const value = ai.allow_billed_api === true ? "allow" : ai.allow_billed_api === false ? "never" : "search";
  const [runBudget, setRunBudget] = useState(ai.run_budget_usd == null ? "" : String(ai.run_budget_usd));
  const [assistBudget, setAssistBudget] = useState(ai.assist_budget_usd == null ? "" : String(ai.assist_budget_usd));
  const bad = (text: string) => text.trim() !== "" && !(Number(text) >= 0);
  return (
    <Panel title="Spending" lead="Claude Code uses your subscription. The APIs bill your account separately, per call.">
      <RadioGroup
        value={value}
        onChange={(next) =>
          patch.mutate({
            ai: {
              allow_billed_api: next === "allow" ? true : next === "never" ? false : null,
            },
          })
        }
        className="grid gap-1"
      >
        <Label className="font-semibold">Providers that bill separately</Label>
        {BILLING.map((option) => (
          <Radio
            key={option.id}
            value={option.id}
            className="group flex cursor-pointer items-start gap-3 rounded-md p-2 outline-none data-[focus-visible]:outline-2 data-[focus-visible]:outline-navy data-[hovered]:bg-paper-2"
          >
            <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-pill border-2 border-ink bg-surface">
              <span className="size-2.5 scale-0 rounded-pill bg-navy transition-transform group-data-[selected]:scale-100" />
            </span>
            <span>
              <span className="block font-semibold">{option.text}</span>
              <span className="block text-sm text-ink-2">{option.help}</span>
            </span>
          </Radio>
        ))}
      </RadioGroup>
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (bad(runBudget) || bad(assistBudget)) return;
          patch.mutate({
            ai: {
              run_budget_usd: runBudget.trim() === "" ? null : Number(runBudget),
              ...(assistBudget.trim() ? { assist_budget_usd: Number(assistBudget) } : {}),
            },
          });
        }}
      >
        <TextInput
          label="Budget per search (USD)"
          description="The most AI may cost in one search, unless the search sets its own. Empty: $2.00."
          value={runBudget}
          onChange={setRunBudget}
          inputMode="decimal"
          isInvalid={bad(runBudget)}
          errorMessage="A number, 0 or more"
        />
        <TextInput
          label="Budget per setup request (USD)"
          description="Each time AI describes a search or finds sources."
          value={assistBudget}
          onChange={setAssistBudget}
          inputMode="decimal"
          isInvalid={bad(assistBudget)}
          errorMessage="A number, 0 or more"
        />
        <div className="sm:col-span-2">
          <Button type="submit" className={buttonClass("secondary")} isDisabled={patch.isPending}>
            Save budgets
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Spend() {
  const since = useMemo(() => monthStart(), []);
  const usage = useQuery({
    queryKey: ["ai", "usage", since],
    queryFn: () => unwrap(api.GET("/api/v1/ai/usage", { params: { query: { since } } })),
  });
  const month = new Date(since).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  return (
    <Panel title={`Spent in ${month}`} lead="Counted from every AI call searches made, so this is real spend, not an estimate." testId="ai-spend">
      {usage.isPending ? <Skeleton className="h-20" label="Loading this month’s spend" /> : null}
      {usage.isError ? <Problem title="Couldn’t load the spend." error={usage.error} onRetry={() => void usage.refetch()} /> : null}
      {usage.data ? (
        <div className="grid gap-3">
          <p>
            <span className="font-display text-4xl font-extrabold tabular">{usd.format(usage.data.cost_usd)}</span>{" "}
            <span className="text-ink-2">across {usage.data.calls.toLocaleString()} calls</span>
          </p>
          {Object.keys(usage.data.by_provider).length ? (
            <ul className="flex flex-wrap gap-2" aria-label="By provider">
              {Object.entries(usage.data.by_provider as Record<string, { cost_usd?: number }>).map(([name, row]) => (
                <li key={name} className="rounded-pill bg-paper-2 px-3 py-1 text-sm">
                  <span className="font-semibold">{KIND_LABEL[name] ?? name}</span> {usd.format(row.cost_usd ?? 0)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

export function AISettings() {
  const providers = useQuery(providersQuery);
  const settings = useQuery(settingsQuery);
  const ai = (settings.data?.ai ?? {}) as Record<string, unknown>;
  return (
    <SettingsFrame
      section="/settings/ai"
      title="AI"
      lead="AI is optional: every search works without it. When it fills in a detail, the detail must be on the page it read."
    >
      <LargeScreenNote what="Ordering AI providers" />
      {providers.isPending || settings.isPending ? <Skeleton className="h-96" label="Loading the AI settings" /> : null}
      {providers.isError ? <Problem title="Couldn’t load the AI providers." error={providers.error} onRetry={() => void providers.refetch()} /> : null}
      {settings.isError ? <Problem title="Couldn’t load the settings." error={settings.error} onRetry={() => void settings.refetch()} /> : null}
      {providers.data && settings.data ? (
        <>
          <Chain
            key={(providers.data.providers as unknown as Provider[])
              .filter((p) => p.in_workspace_chain)
              .map((p) => p.name)
              .join("|")}
            providers={providers.data.providers as unknown as Provider[]}
            stored={(ai.providers as Entry[] | undefined) ?? []}
          />
          <Billing key={JSON.stringify([ai.run_budget_usd, ai.assist_budget_usd])} ai={ai} />
          <Spend />
          <p className="text-sm text-ink-2">{providers.data.note}</p>
        </>
      ) : null}
    </SettingsFrame>
  );
}
