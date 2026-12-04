import { useEffect, useLayoutEffect, useState } from "react";

// A list's first load staggers in (the `fb-stagger` class): once per list per browser tab,
// and never on a refetch, a re-render or a later visit in the same session. The class comes
// off again when the items have landed, so items added later simply appear.
const played = new Set<string>();
const LANDED_MS = 700; // the longest delay (240 ms) plus a rise (280 ms), with room to spare

export function useFirstLoadStagger(id: string, ready: boolean): string {
  const [on, setOn] = useState(() => ready && !played.has(id));
  // Data that arrives after mount: switch on before the first paint of the items.
  useLayoutEffect(() => {
    if (!ready || played.has(id)) return;
    played.add(id);
    // Deliberate: before paint, so the items never flash in place and then jump to hidden.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(true);
  }, [id, ready]);
  useEffect(() => {
    if (!on) return;
    played.add(id);
    const timer = window.setTimeout(() => setOn(false), LANDED_MS);
    return () => window.clearTimeout(timer);
  }, [on, id]);
  return on ? "fb-stagger" : "";
}
