import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { setPath, storeDraft, type Doc, type Draft, type DraftOptions, type Path } from "./draft";

interface DraftApi {
  draft: Draft;
  /** Replace the whole document (the Config editor, an accepted suggestion). */
  setDocument: (document: Doc) => void;
  /** Set one value; `undefined` removes it. */
  set: (path: Path | string, value: unknown) => void;
  setOptions: (options: DraftOptions) => void;
  update: (fn: (draft: Draft) => Draft) => void;
}

const DraftContext = createContext<DraftApi | null>(null);

export function DraftProvider({ initial, children }: { initial: Draft; children: ReactNode }) {
  const [draft, setDraft] = useState<Draft>(initial);
  useEffect(() => storeDraft(draft), [draft]);
  const update = useCallback((fn: (draft: Draft) => Draft) => setDraft(fn), []);
  const value = useMemo<DraftApi>(
    () => ({
      draft,
      update,
      setDocument: (document) => setDraft((d) => ({ ...d, document })),
      set: (path, inner) => setDraft((d) => ({ ...d, document: setPath(d.document, path, inner) })),
      setOptions: (options) => setDraft((d) => ({ ...d, options })),
    }),
    [draft, update],
  );
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useDraft(): DraftApi {
  const api = useContext(DraftContext);
  if (!api) throw new Error("useDraft outside a DraftProvider");
  return api;
}
