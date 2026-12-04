// Sources (UI-5 §5): every source grouped by lead type, with where it applies, whether it needs
// a key (and has one), its health over the last seven days (GET /catalog/sources?health_days=7)
// and its terms-review note. A Candidates tab lists suggested sources, decided or waiting,
// with approve and reject. Health is the API's verdict; the page only says it in words.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button, Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { leadTypesQuery } from "../api/queries";
import { LeadTypeIcon } from "../brand/Illustrations";
import { accentOf, accentStyle } from "../grid/accents";
import { countryName, formatDate, sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { TabMark } from "../ui/TabMark";
import { EmptyState, LargeScreenNote, ModalShell, Pill, plural, Problem, SegmentButtons, Skeleton, TextInput, type Tone } from "../ui/kit";
import { Container, PageTitle } from "../ui/Page";
import { showToast } from "../ui/toast";
import { SOURCE_TABS, type SourceTab } from "./tabs";

type Source = Schemas["SourceInfo"];
type Candidate = Schemas["CandidateSourceOut"];
type Health = {
  status?: string;
  runs?: number;
  units?: number;
  productive?: number;
  empty?: number;
  failed?: number;
  blocks?: number;
  failures?: Record<string, number>;
};

type CandidateStatus = "proposed" | "approved" | "rejected";

const weekSourcesQuery = {
  queryKey: ["catalog", "sources", { health_days: 7 }],
  queryFn: () =>
    unwrap(
      api.GET("/api/v1/catalog/sources", {
        params: { query: { health_days: 7 } },
      }),
    ),
  staleTime: 60_000,
};

const candidatesQuery = (status: CandidateStatus | "all") => ({
  queryKey: ["candidates", status],
  queryFn: () =>
    unwrap(
      api.GET("/api/v1/ai/candidate-sources", {
        params: {
          query: { status: status === "all" ? undefined : status, limit: 500 },
        },
      }),
    ),
});

/** The API's health verdict in plain words, and what its counts say. */
export function healthWords(health: Health): {
  label: string;
  tone: Tone;
  detail: string;
} {
  const units = health.units ?? 0;
  const blocks = health.blocks ?? 0;
  const failed = health.failed ?? 0;
  const parts = [
    units ? `${plural(units, "part", "parts")} run, ${health.productive ?? 0} found something` : null,
    blocks ? `blocked ${plural(blocks, "time", "times")}` : null,
    failed ? `${failed} failed` : null,
  ].filter(Boolean);
  const detail = parts.join(", ");
  switch (health.status) {
    case "ok":
      return { label: "Working", tone: "good", detail };
    case "degraded":
      return {
        label: blocks >= failed ? "Often blocked" : "Often failing",
        tone: "warn",
        detail,
      };
    case "likely_broken":
      return {
        label: "Broken",
        tone: "bad",
        detail: detail || "Found nothing in its last three searches; the site has probably changed",
      };
    case "key_not_configured":
      return {
        label: "Needs a key",
        tone: "warn",
        detail: "Skipped until its key is set",
      };
    default:
      return { label: "Not used this week", tone: "neutral", detail: "" };
  }
}

function where(source: Source): string {
  const countries = source.applicable_countries;
  if (!countries?.length) return "Everywhere";
  return countries.map((c) => countryName(c)).join(", ");
}

function KeyCell({ source }: { source: Source }) {
  const key = source.key as { secret_name: string; configured: boolean; required: boolean } | null | undefined;
  if (!key) return <span className="text-ink-2">None needed</span>;
  return (
    <span className="grid justify-items-start gap-1">
      {key.configured ? <Pill tone="good">Key set</Pill> : <Pill tone={key.required ? "warn" : "neutral"}>{key.required ? "Key needed" : "Optional key"}</Pill>}
      {key.configured ? null : (
        <Link to="/settings/keys" search={{ secret: key.secret_name }} className="inline-flex min-h-6 items-center text-sm font-semibold underline decoration-2 underline-offset-4">
          Add it
        </Link>
      )}
    </span>
  );
}

function SourcesTable({ sources, caption }: { sources: Source[]; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-lg border-2 border-rule bg-surface" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full min-w-[52rem] border-collapse text-[0.9375rem]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b-2 border-rule bg-paper-2 text-left">
            <th scope="col" className="w-[22%] px-4 py-2.5 font-semibold">
              Source
            </th>
            <th scope="col" className="px-4 py-2.5 font-semibold">
              Where
            </th>
            <th scope="col" className="px-4 py-2.5 font-semibold">
              Key
            </th>
            <th scope="col" className="px-4 py-2.5 font-semibold">
              Last 7 days
            </th>
            <th scope="col" className="w-[30%] px-4 py-2.5 font-semibold">
              Terms
            </th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source) => {
            const health = healthWords(source.health as Health);
            return (
              <tr key={source.name} className="border-b border-rule align-top last:border-b-0" data-testid="source-row" data-source={source.name}>
                <th scope="row" className="px-4 py-3 text-left font-normal">
                  <span className="block font-semibold">{sourceLabel(source.name)}</span>
                  <span className="text-sm text-ink-2">
                    {source.kind === "enrichment" ? "Fills in details" : "Finds businesses"}
                    {source.uses_browser ? ", in a browser" : ""}
                  </span>
                </th>
                <td className="px-4 py-3">{where(source)}</td>
                <td className="px-4 py-3">
                  <KeyCell source={source} />
                </td>
                <td className="px-4 py-3">
                  <span className="grid justify-items-start gap-1">
                    <Pill tone={health.tone}>{health.label}</Pill>
                    {health.detail ? <span className="text-sm text-ink-2">{health.detail}</span> : null}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {source.review ? (
                    <Pill tone="warn" title="Its terms are being reviewed (docs/sources.md)">
                      Terms under review
                    </Pill>
                  ) : null}
                  {source.terms ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-sm font-semibold">Read the note</summary>
                      <p className="mt-1 text-sm text-ink-2">{source.terms}</p>
                    </details>
                  ) : (
                    <span className="text-sm text-ink-2">No note</span>
                  )}
                  {source.last_verified ? <p className="mt-1 text-xs text-ink-2">Last checked live: {source.last_verified}</p> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SourcesTab() {
  const sources = useQuery(weekSourcesQuery);
  const leadTypes = useQuery(leadTypesQuery);
  if (sources.isPending || leadTypes.isPending) return <Skeleton className="h-96" label="Loading the sources" />;
  if (sources.isError) return <Problem title="Couldn’t load the sources." error={sources.error} onRetry={() => void sources.refetch()} />;
  if (leadTypes.isError) return <Problem title="Couldn’t load the kinds of search." error={leadTypes.error} onRetry={() => void leadTypes.refetch()} />;
  const groups = leadTypes.data
    .map((lt) => ({
      lt,
      sources: sources.data.filter((s) => s.lead_type === lt.key),
    }))
    .filter((g) => g.sources.length);
  const broken = sources.data.filter((s) => (s.health as Health).status === "likely_broken").length;
  const struggling = sources.data.filter((s) => (s.health as Health).status === "degraded").length;
  const summary =
    broken || struggling
      ? `${[broken ? `${plural(broken, "looks", "look")} broken` : "", struggling ? `${struggling} often blocked or failing` : ""].filter(Boolean).join(", ")} this week.`
      : "Nothing broken or blocked this week.";
  return (
    <div className="grid gap-8">
      <p className="text-ink-2">
        {plural(sources.data.length, "source", "sources")}. {summary}
      </p>
      {groups.map(({ lt, sources: rows }) => (
        <section key={lt.key} aria-labelledby={`lt-${lt.key}`} className="grid gap-3" style={accentStyle(accentOf(lt.key))}>
          <div className="flex items-center gap-3">
            <LeadTypeIcon kind={lt.key} size={40} />
            <div>
              <h2 id={`lt-${lt.key}`} className="font-display text-2xl font-extrabold tracking-[-0.01em]">
                {lt.title}
              </h2>
              <p className="text-sm text-ink-2">{plural(rows.length, "source", "sources")}</p>
            </div>
          </div>
          <SourcesTable sources={rows} caption={`${lt.title} sources`} />
        </section>
      ))}
    </div>
  );
}

function discoveredBy(candidate: Candidate): string | null {
  const by = (candidate.discovered_by ?? {}) as {
    config_name?: string;
    project?: string;
  };
  if (by.config_name) return `Suggested for the search ${by.config_name}`;
  if (by.project) return `Suggested for the project ${by.project}`;
  return candidate.proposed_by === "user" ? "Added by hand" : null;
}

const STATUS_PILL: Record<string, { tone: Tone; label: string }> = {
  proposed: { tone: "warn", label: "Waiting for you" },
  approved: { tone: "good", label: "Approved" },
  rejected: { tone: "neutral", label: "Rejected" },
};

function CandidateCard({ candidate }: { candidate: Candidate }) {
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (status: CandidateStatus) =>
      unwrap(
        api.POST("/api/v1/ai/candidate-sources/{candidate_id}/decision", {
          params: { path: { candidate_id: candidate.id } },
          body: { status },
        }),
      ),
    onSuccess: (decided) => {
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      showToast({
        title:
          decided.status === "approved" ? `${decided.name} approved` : decided.status === "rejected" ? `${decided.name} rejected` : `${decided.name} is waiting again`,
        description: decided.status === "approved" ? "Searches in its country read it from now on." : undefined,
        tone: decided.status === "approved" ? "success" : "info",
      });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t decide",
        description: error.message,
        tone: "error",
      }),
  });
  const pill = STATUS_PILL[candidate.status] ?? {
    tone: "neutral" as Tone,
    label: candidate.status,
  };
  const origin = discoveredBy(candidate);
  return (
    <li className="grid content-start gap-3 rounded-lg border-2 border-rule bg-surface p-5 shadow-sm" data-testid="candidate" data-candidate={candidate.url}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold [overflow-wrap:anywhere]">{candidate.name || candidate.host}</h3>
          <a
            href={candidate.url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-sm font-semibold underline decoration-2 underline-offset-4 [overflow-wrap:anywhere]"
          >
            {candidate.url}
          </a>
        </div>
        <Pill tone={pill.tone}>{pill.label}</Pill>
      </div>
      <p className="text-sm text-ink-2">
        {[countryName(candidate.country), candidate.place, candidate.category].filter(Boolean).join(", ")}
        {candidate.created_at ? `. Suggested ${formatDate(candidate.created_at)}` : ""}
        {origin ? `. ${origin}` : ""}
      </p>
      {candidate.rationale ? <p>{candidate.rationale}</p> : null}
      {candidate.terms_note ? <p className="rounded-md bg-sunflower-soft p-3 text-sm text-ink">Terms: {candidate.terms_note}</p> : null}
      <div className="flex flex-wrap gap-2">
        {candidate.status !== "approved" ? (
          <Button className={buttonClass("primary")} isDisabled={decide.isPending} onPress={() => decide.mutate("approved")}>
            Approve
          </Button>
        ) : null}
        {candidate.status !== "rejected" ? (
          <Button className={buttonClass("secondary")} isDisabled={decide.isPending} onPress={() => decide.mutate("rejected")}>
            Reject
          </Button>
        ) : null}
        {candidate.status !== "proposed" ? (
          <Button className={buttonClass("quiet")} isDisabled={decide.isPending} onPress={() => decide.mutate("proposed")}>
            Decide again later
          </Button>
        ) : null}
      </div>
    </li>
  );
}

function AddCandidateDialog({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState("");
  const [country, setCountry] = useState("");
  const [name, setName] = useState("");
  const [rationale, setRationale] = useState("");
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/ai/candidate-sources", {
          body: {
            url: url.trim(),
            country: country.trim().toUpperCase(),
            name: name.trim() || null,
            rationale: rationale.trim(),
          },
        }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["candidates"] });
      onOpenChange(false);
      showToast({
        title: "Added",
        description: "It waits for approval like any suggestion.",
        tone: "success",
      });
    },
  });
  return (
    <ModalShell
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="Suggest a source yourself"
      lead="A public directory or listing site. It still needs approving before searches read it."
    >
      <TextInput label="Address" type="url" value={url} onChange={setUrl} isRequired placeholder="https://directory.example/listings" />
      <TextInput label="Country code" description="Two letters, like IN or US." value={country} onChange={setCountry} isRequired />
      <TextInput label="Name (optional)" value={name} onChange={setName} />
      <TextInput label="Why it’s useful (optional)" value={rationale} onChange={setRationale} />
      {add.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          Couldn’t add it: {add.error.message}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-3">
        <Button slot="close" className={buttonClass("secondary")}>
          Cancel
        </Button>
        <Button className={buttonClass("primary")} isDisabled={!url.trim() || country.trim().length !== 2 || add.isPending} onPress={() => add.mutate()}>
          Add it
        </Button>
      </div>
    </ModalShell>
  );
}

function CandidatesTab() {
  const [status, setStatus] = useState<CandidateStatus | "all">("proposed");
  const [adding, setAdding] = useState(false);
  const candidates = useQuery(candidatesQuery(status));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentButtons
          label="Show"
          selected={status}
          onSelect={setStatus}
          items={[
            { id: "proposed", label: "Waiting" },
            { id: "approved", label: "Approved" },
            { id: "rejected", label: "Rejected" },
            { id: "all", label: "All" },
          ]}
        />
        <Button className={buttonClass("secondary")} onPress={() => setAdding(true)}>
          Suggest one yourself
        </Button>
      </div>
      <p className="max-w-[70ch] text-ink-2">
        New search’s “Find more sources” suggests directories for a search. Approved ones are read by searches in their country (and place or kind of business, when
        given).
      </p>
      {candidates.isPending ? (
        <Skeleton className="h-64" label="Loading the suggestions" />
      ) : candidates.isError ? (
        <Problem title="Couldn’t load the suggestions." error={candidates.error} onRetry={() => void candidates.refetch()} />
      ) : candidates.data.items.length ? (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="Suggested sources">
          {candidates.data.items.map((candidate) => (
            <CandidateCard key={candidate.id} candidate={candidate} />
          ))}
        </ul>
      ) : (
        <EmptyState title={status === "proposed" ? "Nothing waiting" : "None here"}>
          {status === "proposed" ? "When New search finds more sources, they wait here for you to approve or reject." : "Suggestions you decide on show up here."}
        </EmptyState>
      )}
      {adding ? <AddCandidateDialog isOpen onOpenChange={setAdding} /> : null}
    </div>
  );
}

export function SourcesPage({ tab, onTab }: { tab: SourceTab; onTab: (tab: SourceTab) => void }) {
  const tabGroup = useId();
  return (
    <Container className="grid gap-6 py-12">
      <PageTitle lead="Where searches look: free public sources only. How each did this week, whether it needs a key, and what its terms say.">Sources</PageTitle>
      <LargeScreenNote what="The sources table" />
      <Tabs selectedKey={tab} onSelectionChange={(key) => onTab(key as SourceTab)}>
        <TabList aria-label="Sources" className="flex flex-wrap gap-1 border-b-2 border-rule">
          {SOURCE_TABS.map((key) => (
            <Tab
              key={key}
              id={key}
              className="relative -mb-0.5 inline-flex min-h-11 cursor-pointer items-center rounded-t-md px-4 font-semibold text-ink-2 data-[focus-visible]:outline-2 data-[focus-visible]:outline-navy data-[hovered]:text-ink data-[selected]:text-ink"
            >
              {({ isSelected }) => (
                <>
                  {key === "sources" ? "Every source" : "Candidates"}
                  {isSelected ? <TabMark group={tabGroup} /> : null}
                </>
              )}
            </Tab>
          ))}
        </TabList>
        <TabPanel id="sources" className="pt-6">
          <SourcesTab />
        </TabPanel>
        <TabPanel id="candidates" className="pt-6">
          <CandidatesTab />
        </TabPanel>
      </Tabs>
    </Container>
  );
}
