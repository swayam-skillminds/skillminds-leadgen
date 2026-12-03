// "Leave out of exports" (UI-4 §5, one of the drawer's three actions): put one of the find's
// identifiers on a suppression list. Lists apply to the searches that name them under Filters
// (filters.suppression_lists), so the dialog says which lists this search uses and what
// happens otherwise. The API matches and excludes; the browser only sends the value.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Dialog, Heading, Input, Label, Modal, ModalOverlay, Radio, RadioGroup, TextField } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { buttonClass } from "../ui/buttons";
import { closeToast, showToast } from "../ui/toast";
import { suppressionListsQuery } from "./queries";

type Organization = Schemas["Organization"];
type Kind = "domain" | "phone" | "name";
type Choice = { kind: Kind; value: string; label: string };

const NEW_LIST = "Do not contact";
const ERASURE = "Erasure requests";

function choices(org: Organization): Choice[] {
  const contacts = org.contacts as { channel: string; kind: string; value: string }[];
  const phone = contacts.find((c) => c.channel === "phone" && c.kind === "published")?.value ?? org.phones[0];
  const out: Choice[] = [];
  if (org.domain) out.push({ kind: "domain", value: org.domain, label: `Its website, ${org.domain}` });
  if (phone) out.push({ kind: "phone", value: phone, label: `Its phone, ${phone}` });
  out.push({ kind: "name", value: org.name, label: `Its name, ${org.name}` });
  return out;
}

const radio =
  "press group flex min-h-11 cursor-pointer items-start gap-3 rounded-md border-2 border-rule bg-surface px-3 py-2.5 data-[selected]:border-navy data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy";
const dot =
  "mt-1 grid size-4 shrink-0 place-items-center rounded-pill border-2 border-rule-strong group-data-[selected]:border-navy after:size-2 after:rounded-pill group-data-[selected]:after:bg-navy";

export function LeaveOutDialog({
  org,
  usedBySearch,
  isOpen,
  onOpenChange,
}: {
  org: Organization;
  /** The lists this search names (filters.suppression_lists); undefined when not one search. */
  usedBySearch: string[] | undefined;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const lists = useQuery({ ...suppressionListsQuery, enabled: isOpen });
  const options = choices(org);
  const [kind, setKind] = useState<Kind>(options[0].kind);
  // Erasure requests is for data-subject requests (UI-5's erasure flow), not this.
  const items = (lists.data?.items ?? []).filter((list) => list.name !== ERASURE);
  const preferred = items.find((list) => usedBySearch?.includes(list.name)) ?? items[0];
  const [listId, setListId] = useState<string | null>(null);
  const [newName, setNewName] = useState(usedBySearch?.find((name) => name !== ERASURE) ?? NEW_LIST);
  const chosen = items.find((list) => String(list.id) === listId) ?? preferred;
  const value = options.find((option) => option.kind === kind) ?? options[0];
  const creating = lists.isSuccess && items.length === 0;
  const listName = creating ? newName.trim() : chosen?.name;
  const applies = usedBySearch === undefined ? undefined : Boolean(listName && usedBySearch.includes(listName));

  const leave = useMutation({
    mutationFn: async () => {
      const entry = { kind: value.kind, value: value.value };
      let list = chosen as Schemas["SuppressionListOut"];
      if (creating) {
        list = await unwrap(api.POST("/api/v1/suppression-lists", { body: { name: listName as string, mode: "exclude", entries: [] } }));
      }
      const added = await unwrap(api.POST("/api/v1/suppression-lists/{list_id}/entries", { params: { path: { list_id: list.id } }, body: { entries: [entry] } }));
      return { list, added };
    },
    onSuccess: ({ list, added }) => {
      void queryClient.invalidateQueries({ queryKey: ["records"] });
      void queryClient.invalidateQueries({ queryKey: ["suppression-lists"] });
      void queryClient.invalidateQueries({ predicate: (query) => query.queryKey.includes("overview") });
      onOpenChange(false);
      const entry = added.entries?.[0];
      if (!entry) {
        showToast({ title: `Already on ${list.name}`, description: `${value.label} was on the list before.` });
        return;
      }
      const key = showToast({
        title: list.mode === "flag" ? `Flagged on ${list.name}` : "Left out of exports",
        description: `${org.name}, by ${value.kind}, on ${list.name}.`,
        tone: "success",
        action: {
          label: "Undo",
          onAction: () => {
            closeToast(key);
            void unwrap(api.DELETE("/api/v1/suppression-lists/{list_id}/entries/{entry_id}", { params: { path: { list_id: list.id, entry_id: entry.id } } }))
              .then(() => {
                void queryClient.invalidateQueries({ queryKey: ["records"] });
                void queryClient.invalidateQueries({ queryKey: ["suppression-lists"] });
                showToast({ title: "Taken back", description: `${org.name} is in exports again.` });
              })
              .catch((error: Error) => showToast({ title: "Couldn’t take it back", description: error.message, tone: "error" }));
          },
        },
      });
      window.setTimeout(() => closeToast(key), 12_000);
    },
  });

  return (
    <ModalOverlay isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className="fb-overlay fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4">
      <Modal className="fb-pop w-full max-w-[32rem] rounded-xl border-2 border-ink bg-surface shadow-lift">
        <Dialog className="grid max-h-[85dvh] gap-5 overflow-y-auto p-6 outline-none" data-testid="leave-out-dialog">
          <div>
            <Heading slot="title" className="font-display text-2xl font-extrabold">
              Leave {org.name} out of exports
            </Heading>
            <p className="mt-1 text-ink-2">Its record stays in the project. Workbooks, CSVs and Sheets from searches that use the list skip it.</p>
          </div>

          <RadioGroup value={kind} onChange={(next) => setKind(next as Kind)} className="grid gap-2">
            <Label className="font-semibold">Match it by</Label>
            {options.map((option) => (
              <Radio key={option.kind} value={option.kind} className={radio}>
                <span className={dot} aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{option.label}</span>
              </Radio>
            ))}
          </RadioGroup>

          {lists.isPending ? (
            <p className="h-24 animate-pulse rounded-md bg-paper-2" aria-label="Loading your lists" />
          ) : lists.isError ? (
            <p role="alert" className="font-semibold text-tangerine-deep">
              Couldn’t load your lists: {lists.error.message}
            </p>
          ) : creating ? (
            <TextField value={newName} onChange={setNewName} className="grid gap-1.5" isRequired>
              <Label className="font-semibold">You have no lists yet. Start one called</Label>
              <Input className="min-h-11 rounded-md border-2 border-rule-strong bg-paper px-3 data-[focused]:border-navy" />
            </TextField>
          ) : (
            <RadioGroup value={String(chosen?.id ?? "")} onChange={setListId} className="grid gap-2">
              <Label className="font-semibold">On the list</Label>
              {items.map((list) => (
                <Radio key={list.id} value={String(list.id)} className={radio}>
                  <span className={dot} aria-hidden="true" />
                  <span className="grid">
                    <span className="font-semibold [overflow-wrap:anywhere]">{list.name}</span>
                    <span className="text-sm text-ink-2">
                      {list.entries} {list.entries === 1 ? "entry" : "entries"}
                      {list.mode === "flag" ? ", flags instead of leaving out" : ""}
                      {usedBySearch === undefined ? "" : usedBySearch.includes(list.name) ? ", used by this search" : ", not used by this search"}
                    </span>
                  </span>
                </Radio>
              ))}
            </RadioGroup>
          )}

          {applies === false ? (
            <p className="rounded-md bg-sunflower-soft p-3 text-sm text-on-accent">
              This search doesn’t use {listName ? `“${listName}”` : "that list"}, so its workbook keeps {org.name}. Searches that name the list under Filters leave it out.
            </p>
          ) : null}
          {leave.isError ? (
            <p role="alert" className="font-semibold text-tangerine-deep">
              Couldn’t add it: {leave.error.message}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-3">
            <Button slot="close" className={buttonClass("secondary")}>
              Keep it
            </Button>
            <Button className={buttonClass("primary")} isDisabled={leave.isPending || !lists.isSuccess || !listName} onPress={() => leave.mutate()}>
              {leave.isPending ? "Adding…" : chosen?.mode === "flag" && !creating ? "Flag it" : "Leave it out"}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
