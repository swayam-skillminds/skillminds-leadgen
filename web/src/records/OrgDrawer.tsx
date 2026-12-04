// The find drawer (UI-4 §5): one organisation over the table, linkable (?org=), stepped with
// the arrow keys. Reach first, provenance beside every fact, inferred contacts apart from
// published ones, then why it scores what it does, its signals, AI notes and the evidence
// timeline. Three actions only (A.2.2): open a source, leave it out of exports, download it.
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button, Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import type { Schemas } from "../api/client";
import { Pip } from "../brand/Pip";
import { formatDate, formatDateTime, MIDPOINT, sourceLabel } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { ScoreChip } from "../ui/ScoreChip";
import { LeaveOutDialog } from "./LeaveOut";
import { organizationQuery } from "./queries";
import { ChangeBadge, LeadTypeChips } from "./RecordsTable";
import { channelLabel, deadline, safeHref, sentence, shortUrl, SOCIAL, type Change } from "./words";

type Organization = Schemas["Organization"];
type RecordRow = Schemas["RecordOut"];

type Contact = { channel: string; value: string; kind: string; source: string | null; confidence: number | null; person: string | null; first_seen: string | null };
type Person = { name: string; title: string | null; profile_url: string | null; source: string | null; source_url: string | null; email: string | null; lead_type: string | null };
type Signal = { type: string; lead_type: string; title: string | null; strength: number | null; observed_at: string | null; published_at: string | null; expires_at: string | null; source_url: string | null };
type Attribute = { key: string; value: unknown; origin: string; estimated: boolean; producer: string | null; updated_at: string | null };
type Evidence = { source: string; url: string | null; fields: string[]; lead_type: string | null; run_id: number | null; fetched_at: string | null };

export type Stepper = { position: number; total: number; canPrev: boolean; canNext: boolean; onStep: (delta: 1 | -1) => void };

function Section({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <section className="grid gap-3 border-t-2 border-rule pt-5" data-testid={testId}>
      <h3 className="font-display text-lg font-extrabold">{title}</h3>
      {children}
    </section>
  );
}

/** "from Google Maps, first seen 3 Dec 2026": a fact's provenance, inline (UI-4 §5). */
function Provenance({ source, date, extra }: { source: string | null; date: string | null; extra?: string | null }) {
  const parts = [source ? `from ${sourceLabel(source)}` : null, date ? `first seen ${formatDate(date)}` : null, extra].filter(Boolean);
  if (!parts.length) return null;
  return <span className="block text-[0.8125rem] text-ink-2">{parts.join(MIDPOINT)}</span>;
}

function Value({ contact }: { contact: Contact }) {
  const href = contact.channel === "website" || SOCIAL.has(contact.channel) ? safeHref(contact.value) : null;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className="font-semibold underline decoration-2 underline-offset-4 [overflow-wrap:anywhere]">
      {shortUrl(href)}
    </a>
  ) : (
    <span className={`font-semibold [overflow-wrap:anywhere] ${contact.channel === "phone" ? "tabular" : ""}`}>{contact.value}</span>
  );
}

function Reach({ org }: { org: Organization }) {
  const contacts = org.contacts as Contact[];
  const published = contacts.filter((c) => c.kind === "published");
  const inferred = contacts.filter((c) => c.kind === "inferred");
  const order = (c: Contact) => ["phone", "email", "website", "address"].indexOf(c.channel) + 1 || (SOCIAL.has(c.channel) ? 10 : 20);
  const sorted = [...published].sort((a, b) => order(a) - order(b));
  const people = org.people as Person[];
  return (
    <>
      <Section title="How to reach them" testId="drawer-reach">
        {sorted.length ? (
          <dl className="grid gap-2.5">
            {sorted.map((contact, index) => (
              <div key={`${contact.channel}-${contact.value}-${index}`} className="grid grid-cols-[6.5rem_1fr] gap-3">
                <dt className="pt-0.5 text-sm font-semibold text-ink-2">{channelLabel(contact.channel)}</dt>
                <dd>
                  <Value contact={contact} />
                  <Provenance source={contact.source} date={contact.first_seen} extra={contact.person ? `for ${contact.person}` : null} />
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-ink-2">No published contacts yet. The sources below may still have them on their pages.</p>
        )}
        {inferred.length ? (
          <div className="grid gap-2 rounded-md border-2 border-dashed border-rule-strong p-3" data-testid="drawer-inferred">
            <p className="text-sm font-semibold">Inferred, unverified</p>
            <p className="text-[0.8125rem] text-ink-2">Guessed from the company’s email pattern, not published anywhere. Never in the published columns.</p>
            <ul className="grid gap-1.5">
              {inferred.map((contact, index) => (
                <li key={`${contact.value}-${index}`}>
                  <span className="[overflow-wrap:anywhere]">{contact.value}</span>
                  <Provenance source={contact.source} date={contact.first_seen} extra={contact.person ? `for ${contact.person}` : null} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Section>
      {people.length ? (
        <Section title="People" testId="drawer-people">
          <ul className="grid gap-2.5">
            {people.map((person, index) => {
              const profile = safeHref(person.profile_url);
              const page = safeHref(person.source_url);
              return (
                <li key={`${person.name}-${index}`}>
                  <span className="font-semibold">{person.name}</span>
                  {person.title ? <span className="text-ink-2">, {person.title}</span> : null}
                  {person.email ? <span className="block [overflow-wrap:anywhere]">{person.email}</span> : null}
                  <span className="block text-[0.8125rem] text-ink-2">
                    {person.source ? `from ${sourceLabel(person.source)}` : ""}
                    {profile ? (
                      <>
                        {MIDPOINT}
                        <a href={profile} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                          profile
                        </a>
                      </>
                    ) : null}
                    {page ? (
                      <>
                        {MIDPOINT}
                        <a href={page} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                          the page it was read from
                        </a>
                      </>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

function Score({ record }: { record: RecordRow | undefined }) {
  if (!record) {
    return (
      <Section title="Score">
        <p className="text-ink-2">Not in this list’s workbook, so it has no score here. Scores come from the workbook of the search that found it.</p>
      </Section>
    );
  }
  const reasons = String((record.values as { score_reasons?: unknown }).score_reasons ?? "")
    .split("; ")
    .filter(Boolean);
  return (
    <Section title="Why it scores what it does" testId="drawer-score">
      <div className="flex flex-wrap gap-4">
        {(["fit", "intent", "reach"] as const).map((part) => (
          <p key={part} className="flex items-center gap-2 text-sm font-semibold">
            {part === "fit" ? "Fit" : part === "intent" ? "Intent" : "Reach"} <ScoreChip score={record[part]} scale="part" />
          </p>
        ))}
      </div>
      {reasons.length ? (
        <ul className="grid list-disc gap-1 pl-5">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-2">The workbook gives no reasons for this one.</p>
      )}
    </Section>
  );
}

function Signals({ org, now, signalTitle }: { org: Organization; now: string | undefined; signalTitle: (leadType: string, type: string) => string }) {
  const signals = org.signals as Signal[];
  if (!signals.length) return null;
  return (
    <Section title="Signals" testId="drawer-signals">
      <ul className="grid gap-3">
        {signals.map((signal, index) => {
          const due = deadline(signal.expires_at, now ?? new Date().toISOString());
          const link = safeHref(signal.source_url);
          return (
            <li key={`${signal.type}-${index}`} className={`rounded-md border-2 border-rule p-3 ${due?.past ? "opacity-75" : ""}`}>
              <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] font-semibold text-ink-2">
                {signalTitle(signal.lead_type, signal.type)}
                {due ? (
                  <span className={`rounded-pill px-2 py-0.5 text-ink ${due.past ? "bg-paper-2" : "bg-sunflower-soft"}`}>{due.past ? `Expired, ${due.text}` : sentence(due.text)}</span>
                ) : null}
              </p>
              <p className="mt-1 font-semibold [overflow-wrap:anywhere]">{signal.title || signalTitle(signal.lead_type, signal.type)}</p>
              <p className="text-[0.8125rem] text-ink-2">
                {[signal.published_at ? `published ${formatDate(signal.published_at)}` : null, signal.observed_at ? `seen ${formatDate(signal.observed_at)}` : null].filter(Boolean).join(MIDPOINT)}
                {link ? (
                  <>
                    {MIDPOINT}
                    <a href={link} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
                      open the source
                    </a>
                  </>
                ) : null}
              </p>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function words(key: string) {
  const text = key.replace(/^ai_/, "").replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Attributes({ org }: { org: Organization }) {
  const attributes = (org.attributes ?? []) as Attribute[];
  if (!attributes.length) return null;
  return (
    <Section title="Notes from AI" testId="drawer-ai">
      <dl className="grid gap-2">
        {attributes.map((attribute) => (
          <div key={attribute.key} className="grid grid-cols-[10rem_1fr] gap-3" title={attribute.producer ?? undefined}>
            <dt className="text-sm font-semibold text-ink-2">
              {words(attribute.key)} {attribute.origin === "ai" ? (attribute.estimated ? "(AI estimate)" : "(AI)") : `(${attribute.origin})`}
            </dt>
            <dd className="[overflow-wrap:anywhere]">{Array.isArray(attribute.value) ? attribute.value.join(", ") : String(attribute.value ?? "")}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** Evidence field keys in plain words ("business_name" -> "name"); unknown ones as words. */
const FIELD_WORDS: Record<string, string> = {
  business_name: "name",
  category: "kind of business",
  locality: "area",
  phones: "phone",
  emails: "email",
  sources: "",
  gmaps_url: "Maps link",
  latitude: "",
  longitude: "map position",
};

function fieldWords(fields: string[]): string {
  const words = fields.map((field) => FIELD_WORDS[field] ?? field.replaceAll("_", " ")).filter(Boolean);
  return [...new Set(words)].join(", ");
}

function Timeline({ org }: { org: Organization }) {
  const evidence = [...(org.evidence as Evidence[])].reverse();
  return (
    <Section title="Where every fact came from" testId="drawer-evidence">
      {evidence.length ? (
        <ol className="grid gap-0 border-l-2 border-rule pl-4">
          {evidence.map((row, index) => {
            const link = safeHref(row.url);
            return (
              <li key={index} className="relative pb-3 before:absolute before:top-1.5 before:-left-[1.36rem] before:size-2.5 before:rounded-pill before:border-2 before:border-rule-strong before:bg-surface">
                <p className="text-sm">
                  <span className="font-semibold">{sourceLabel(row.source)}</span>
                  {row.fields.length ? <span className="text-ink-2"> gave {fieldWords(row.fields)}</span> : null}
                </p>
                <p className="text-[0.8125rem] text-ink-2">
                  {row.fetched_at ? <time dateTime={row.fetched_at}>{formatDateTime(row.fetched_at)}</time> : null}
                  {row.run_id ? (
                    <>
                      {MIDPOINT}
                      <Link to="/runs/$runId" params={{ runId: String(row.run_id) }} className="underline underline-offset-2">
                        search {row.run_id}
                      </Link>
                    </>
                  ) : null}
                  {link ? (
                    <>
                      {MIDPOINT}
                      <a href={link} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 [overflow-wrap:anywhere]">
                        {shortUrl(link)}
                      </a>
                    </>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-ink-2">No evidence rows are kept for it.</p>
      )}
    </Section>
  );
}

function Body({
  org,
  record,
  now,
  usedBySearch,
  leadTypeTitle,
  signalTitle,
}: {
  org: Organization;
  record: RecordRow | undefined;
  now: string | undefined;
  usedBySearch: string[] | undefined;
  leadTypeTitle: (key: string) => string;
  signalTitle: (leadType: string, type: string) => string;
}) {
  const [leaving, setLeaving] = useState(false);
  const maps = safeHref(org.gmaps_url);
  const website = safeHref(org.website);
  return (
    <div className="fb-step grid gap-5">
      <header className="grid gap-3">
        <LeadTypeChips keys={record?.lead_types ?? org.lead_types} title={leadTypeTitle} />
        <div className="flex items-start justify-between gap-4">
          <Heading slot="title" className="font-display text-[clamp(1.75rem,2vw+1rem,2.25rem)] leading-[1.05] font-extrabold tracking-[-0.01em] [overflow-wrap:anywhere]">
            {org.name}
          </Heading>
          {record ? (
            <span className="shrink-0 text-center" data-testid="drawer-score-value">
              <span className="block text-[0.75rem] font-semibold text-ink-2">Score</span>
              <span className="text-lg">
                <ScoreChip score={record.score} />
              </span>
            </span>
          ) : null}
        </div>
        <p className="text-ink-2">{[record?.category ?? org.category, record?.area ?? org.locality, record?.place].filter(Boolean).join(MIDPOINT)}</p>
        {record?.change ? <ChangeBadge change={record.change as Change} reason={record.change_reason} /> : null}
        {record?.suppressed.length ? <p className="text-sm font-semibold text-tangerine-deep">Flagged by {record.suppressed.join(", ")}</p> : null}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Actions">
          {website ? (
            <a href={website} target="_blank" rel="noreferrer noopener" className={buttonClass("secondary")}>
              Open its website
            </a>
          ) : null}
          {maps ? (
            <a href={maps} target="_blank" rel="noreferrer noopener" className={buttonClass("secondary")}>
              Open on Google Maps
            </a>
          ) : null}
          <Button className={buttonClass("secondary")} onPress={() => setLeaving(true)}>
            Leave out of exports
          </Button>
          <a href={`/api/v1/organizations/${org.id}`} download={`find-${org.id}.json`} className={buttonClass("quiet")}>
            Download its record
          </a>
        </div>
      </header>
      <Reach org={org} />
      <Score record={record} />
      <Signals org={org} now={now} signalTitle={signalTitle} />
      <Attributes org={org} />
      <Timeline org={org} />
      <LeaveOutDialog key={org.id} org={org} usedBySearch={usedBySearch} isOpen={leaving} onOpenChange={setLeaving} />
    </div>
  );
}

const KEYS_SKIPPED = new Set(["INPUT", "TEXTAREA", "SELECT"]);

export function OrgDrawer({
  orgId,
  record,
  now,
  stepper,
  usedBySearch,
  leadTypeTitle,
  signalTitle,
  onClose,
}: {
  orgId: number | undefined;
  record: RecordRow | undefined;
  now: string | undefined;
  stepper: Stepper | undefined;
  usedBySearch: string[] | undefined;
  leadTypeTitle: (key: string) => string;
  signalTitle: (leadType: string, type: string) => string;
  onClose: () => void;
}) {
  const org = useQuery({ ...organizationQuery(orgId ?? 0), enabled: orgId !== undefined });
  const panel = useRef<HTMLDivElement>(null);

  function onKeyDown(event: KeyboardEvent) {
    // ↑ / ↓ step through the finds in the table's order. Not inside a text field, and
    // not from a dialog opened over the drawer (React events bubble through portals).
    if (!stepper || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    const target = event.target as HTMLElement;
    if (KEYS_SKIPPED.has(target.tagName) || !panel.current?.contains(target) || target.closest("[role=radiogroup]")) return;
    const delta = event.key === "ArrowDown" ? 1 : -1;
    if ((delta === 1 && !stepper.canNext) || (delta === -1 && !stepper.canPrev)) return;
    event.preventDefault();
    stepper.onStep(delta);
  }

  return (
    <ModalOverlay isOpen={orgId !== undefined} onOpenChange={(open) => (open ? null : onClose())} isDismissable className="fb-overlay fixed inset-0 z-30 bg-ink/30">
      <Modal className="fb-drawer fixed inset-y-0 right-0 flex w-full max-w-[40rem] flex-col border-l-2 border-ink bg-surface shadow-lift">
        {/* The key handler wraps the dialog: on opening, focus is on the dialog itself. */}
        <div ref={panel} onKeyDown={onKeyDown} className="flex min-h-0 flex-1 flex-col">
          <Dialog className="flex min-h-0 flex-1 flex-col outline-none" aria-label={org.data?.name ?? "A find"} data-testid="org-drawer">
              <div className="flex items-center justify-between gap-3 border-b-2 border-rule bg-paper-2 px-5 py-3">
                {stepper ? (
                  <div className="flex items-center gap-2" role="group" aria-label="Step through the finds">
                    <Button className={buttonClass("secondary")} isDisabled={!stepper.canPrev} onPress={() => stepper.onStep(-1)} aria-keyshortcuts="ArrowUp">
                      <span aria-hidden="true">↑</span> Previous
                    </Button>
                    <Button className={buttonClass("secondary")} isDisabled={!stepper.canNext} onPress={() => stepper.onStep(1)} aria-keyshortcuts="ArrowDown">
                      <span aria-hidden="true">↓</span> Next
                    </Button>
                    <span className="text-sm text-ink-2 tabular" aria-live="polite" data-testid="drawer-position">
                      {stepper.position} of {stepper.total}
                    </span>
                  </div>
                ) : (
                  <span />
                )}
                <Button slot="close" className={buttonClass("quiet")}>
                  Close
                </Button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-7">
                {org.isPending ? (
                  <div role="status" className="grid gap-4" aria-busy="true" aria-label="Loading this find">
                    <span className="h-5 w-1/3 animate-pulse rounded-pill bg-paper-2" />
                    <span className="h-10 w-3/4 animate-pulse rounded-md bg-paper-2" />
                    <span className="h-32 animate-pulse rounded-md bg-paper-2" />
                    <span className="h-48 animate-pulse rounded-md bg-paper-2" />
                  </div>
                ) : org.isError ? (
                  <div role="alert" className="grid justify-items-start gap-3">
                    <Pip state="oops" size={96} />
                    <Heading slot="title" className="font-display text-2xl font-extrabold">
                      {org.error.message.startsWith("no organization") ? "This find isn’t here any more" : "Couldn’t open this find"}
                    </Heading>
                    <p className="text-ink-2">
                      {org.error.message.startsWith("no organization") ? "It was merged into another record or erased since this page loaded." : org.error.message}
                    </p>
                    <Button className={buttonClass("secondary")} onPress={() => void org.refetch()}>
                      Try again
                    </Button>
                  </div>
                ) : (
                  <Body key={org.data.id} org={org.data} record={record} now={now} usedBySearch={usedBySearch} leadTypeTitle={leadTypeTitle} signalTitle={signalTitle} />
                )}
              </div>
              {stepper ? <p className="border-t-2 border-rule px-5 py-2 text-[0.8125rem] text-ink-2 max-sm:hidden">Tip: ↑ and ↓ step through the list.</p> : null}
          </Dialog>
        </div>
      </Modal>
    </ModalOverlay>
  );
}
