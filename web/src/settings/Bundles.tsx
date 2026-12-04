// Settings → Bundles (UI-5 §6): move a workspace between computers. Export always carries
// saved searches, presets, lists, schedules, candidates and settings; finds and history are
// optional. The size shown is the real file's. Import shows what would be added, kept or
// skipped (POST /bundle/preview, which writes nothing), then imports. Keys never travel.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "react-aria-components";
import { api, unwrap, type Schemas } from "../api/client";
import { formatDateTime } from "../lib/format";
import { buttonClass } from "../ui/buttons";
import { formatBytes, Panel, plural, saveBlob, Toggle } from "../ui/kit";
import { showToast } from "../ui/toast";
import { SettingsFrame } from "./Frame";

type Preview = Schemas["BundlePreview"];

const KEYS_NOTE = "Keys are never included: set them again on the other computer.";

function ExportPanel() {
  const [leads, setLeads] = useState(false);
  const [history, setHistory] = useState(false);
  const [made, setMade] = useState<{
    size: number;
    leads: boolean;
    history: boolean;
  } | null>(null);
  const make = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.GET("/api/v1/bundle/export", {
        params: { query: { include_leads: leads, include_history: history } },
        parseAs: "blob",
      });
      if (error || !data) {
        // The API's own reason when it gave one (a JSON `detail`), else its status.
        const detail = await (error instanceof Blob ? error.text() : Promise.resolve(typeof error === "string" ? error : ""))
          .then((text) => (JSON.parse(text || "{}") as { detail?: unknown }).detail)
          .catch(() => undefined);
        throw new Error(typeof detail === "string" ? detail : `The API answered ${response.status} ${response.statusText}`.trim());
      }
      return data as Blob;
    },
    onSuccess: (blob) => {
      const stamp = new Date().toISOString().slice(0, 10);
      saveBlob(blob, `fieldbook-bundle-${stamp}.zip`);
      setMade({ size: blob.size, leads, history });
    },
    onError: (error: Error) =>
      showToast({
        title: "Couldn’t make the bundle",
        description: error.message,
        tone: "error",
      }),
  });
  return (
    <Panel title="Export" lead="Always: saved searches, presets, lists, schedules, suggested sources and settings." testId="bundle-export">
      <div className="grid gap-3">
        <Toggle isSelected={leads} onChange={setLeads} description="Every organisation in every project, with contacts and signals. Makes the file much bigger.">
          Include the finds
        </Toggle>
        <Toggle isSelected={history} onChange={setHistory} description="Past searches and what each found, so comparisons still work after moving.">
          Include search history
        </Toggle>
      </div>
      <p className="font-semibold">{KEYS_NOTE}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button className={buttonClass("primary")} isDisabled={make.isPending} onPress={() => make.mutate()}>
          {make.isPending ? "Making the bundle…" : "Make and save the bundle"}
        </Button>
        {make.isError ? (
          <p role="alert" className="basis-full font-semibold text-tangerine-deep">
            Couldn’t make the bundle: {make.error.message}
          </p>
        ) : null}
        <span role="status" data-testid="bundle-size">
          {made ? `Saved: ${formatBytes(made.size)}${made.leads ? ", with the finds" : ""}${made.history ? ", with history" : ""}.` : ""}
        </span>
      </div>
    </Panel>
  );
}

function Names({ label, names }: { label: string; names: string[] }) {
  if (!names.length) return null;
  return (
    <li>
      <span className="font-semibold">{label}:</span> {names.join(", ")}
    </li>
  );
}

function PreviewSummary({ preview }: { preview: Preview }) {
  const configs = preview.saved_configs as {
    added: string[];
    new_version: string[];
    skipped: string[];
    invalid: { name: string; error: string }[];
  };
  const presets = preview.presets as {
    added: string[];
    renamed: string[];
    skipped: string[];
  };
  const projects = preview.projects as {
    created: string[];
    existing: string[];
  };
  const schedules = preview.schedules as { added: string[]; skipped: string[] };
  const candidates = preview.candidate_sources as {
    added: number;
    skipped: number;
  };
  const runs = preview.runs as { added: number; skipped: number };
  const manifest = preview.manifest as {
    created_at?: string;
    app_version?: string;
  };
  const lists = preview.suppression_lists;
  return (
    <div className="grid gap-4" data-testid="bundle-preview">
      <p className="text-ink-2">
        Made {manifest.created_at ? formatDateTime(manifest.created_at) : "at an unknown time"}
        {manifest.app_version ? ` by version ${manifest.app_version}` : ""}. Nothing you already have is replaced: matching items are kept as they are.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="bp-add" className="rounded-md bg-mint-soft p-4">
          <h3 id="bp-add" className="mb-2 font-display text-lg font-bold">
            Will be added
          </h3>
          <ul className="grid gap-1 text-sm">
            <Names label="Saved searches" names={configs.added} />
            <Names label="New versions of saved searches" names={configs.new_version} />
            <Names label="Presets" names={[...presets.added, ...presets.renamed.map((n) => `${n} (renamed)`)]} />
            <Names label="Projects" names={projects.created} />
            <Names label="Lists" names={lists.filter((l) => !l.exists).map((l) => `${l.name} (${plural(l.entries, "entry", "entries")})`)} />
            <Names label="Entries added to lists you have" names={lists.filter((l) => l.exists).map((l) => `${l.name} (up to ${l.entries})`)} />
            <Names label="Schedules" names={schedules.added} />
            {candidates.added ? <li>{plural(candidates.added, "suggested source", "suggested sources")}</li> : null}
            {preview.organizations.map((o) => (
              <li key={o.project}>
                {plural(o.rows, "find", "finds")} into {o.project}
                {o.mode === "merged" ? ", merged with the finds already there" : ""}
              </li>
            ))}
            {runs.added ? <li>{plural(runs.added, "past search", "past searches")}</li> : null}
            {preview.settings_applied ? <li>Settings (yours win where both set one)</li> : null}
          </ul>
        </section>
        <section aria-labelledby="bp-skip" className="rounded-md bg-paper-2 p-4">
          <h3 id="bp-skip" className="mb-2 font-display text-lg font-bold">
            Already here, kept as is
          </h3>
          <ul className="grid gap-1 text-sm">
            <Names label="Saved searches" names={configs.skipped} />
            <Names label="Presets" names={presets.skipped} />
            <Names label="Projects" names={projects.existing} />
            <Names label="Schedules" names={schedules.skipped} />
            {candidates.skipped ? <li>{plural(candidates.skipped, "suggested source", "suggested sources")}</li> : null}
            {runs.skipped ? <li>{plural(runs.skipped, "past search", "past searches")}</li> : null}
          </ul>
          {configs.invalid.length ? (
            <>
              <h3 className="mt-3 mb-1 font-semibold">Can’t be imported</h3>
              <ul className="grid gap-1 text-sm">
                {configs.invalid.map((item) => (
                  <li key={item.name}>
                    {item.name}: {item.error}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function bundleForm(file: File) {
  const form = new FormData();
  form.append("file", file);
  return form;
}

type ImportArgs = { file: File; leads: boolean; history: boolean };

function ImportPanel() {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [leads, setLeads] = useState(true);
  const [history, setHistory] = useState(true);
  const preview = useMutation({
    mutationFn: (args: ImportArgs) =>
      unwrap(
        api.POST("/api/v1/bundle/preview", {
          params: { query: { leads: args.leads, history: args.history } },
          body: bundleForm(args.file) as never,
          bodySerializer: (body: unknown) => body as FormData,
        }),
      ),
  });
  const run = useMutation({
    mutationFn: (args: ImportArgs) =>
      unwrap(
        api.POST("/api/v1/bundle/import", {
          params: { query: { leads: args.leads, history: args.history } },
          body: bundleForm(args.file) as never,
          bodySerializer: (body: unknown) => body as FormData,
        }),
      ),
    onSuccess: () => {
      setFile(null);
      preview.reset();
      void queryClient.invalidateQueries();
      showToast({
        title: "Bundle imported",
        description: "Its searches, lists and schedules are here now.",
        tone: "success",
      });
    },
  });
  const check = (next: ImportArgs) => preview.mutate(next);
  return (
    <Panel title="Import" lead="Pick a bundle made by Export. You see what it would add before anything changes." testId="bundle-import">
      <div className="flex flex-wrap items-center gap-3">
        <label className={`${buttonClass(file ? "secondary" : "primary")} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-navy`}>
          {file ? "Pick another bundle" : "Pick a bundle"}
          <input
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            data-testid="bundle-file"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = "";
              if (!chosen) return;
              setFile(chosen);
              run.reset();
              check({ file: chosen, leads, history });
            }}
          />
        </label>
        {file ? (
          <span className="text-ink-2 [overflow-wrap:anywhere]">
            {file.name}, {formatBytes(file.size)}
          </span>
        ) : null}
      </div>
      {file ? (
        <div className="grid gap-3">
          <Toggle
            isSelected={leads}
            onChange={(next) => {
              setLeads(next);
              check({ file, leads: next, history });
            }}
            description="Only when the bundle has them."
          >
            Import its finds
          </Toggle>
          <Toggle
            isSelected={history}
            onChange={(next) => {
              setHistory(next);
              check({ file, leads, history: next });
            }}
          >
            Import its search history
          </Toggle>
        </div>
      ) : null}
      {preview.isPending ? (
        <p role="status" className="text-ink-2">
          Reading the bundle…
        </p>
      ) : null}
      {preview.isError ? (
        <p role="alert" className="font-semibold text-tangerine-deep">
          That isn’t a bundle this app can read: {preview.error.message}
        </p>
      ) : null}
      {preview.data && file && !preview.isPending ? (
        <>
          <PreviewSummary preview={preview.data} />
          <p className="font-semibold">{KEYS_NOTE}</p>
          <div>
            <Button className={buttonClass("primary")} isDisabled={run.isPending} onPress={() => run.mutate({ file, leads, history })}>
              {run.isPending ? "Importing…" : "Import it"}
            </Button>
          </div>
          {run.isError ? (
            <p role="alert" className="font-semibold text-tangerine-deep">
              Couldn’t import it: {run.error.message}
            </p>
          ) : null}
        </>
      ) : null}
    </Panel>
  );
}

export function BundlesSettings() {
  return (
    <SettingsFrame section="/settings/bundles" title="Bundles" lead="One file with your searches, lists and settings, to move to another computer or keep as a backup.">
      <ExportPanel />
      <ImportPanel />
    </SettingsFrame>
  );
}
