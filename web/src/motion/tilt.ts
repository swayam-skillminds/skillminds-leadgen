// Cards that lift and tilt toward a fine pointer (the `lift` utility in styles/index.css).
// One delegated listener for the whole app: it sets --fb-rx / --fb-ry on the card under the
// pointer, at most once a frame. Touch screens and reduced motion never install it.
import { tilt } from "./tokens";

export function installTilt(): () => void {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let last: PointerEvent | null = null;
  const apply = () => {
    frame = 0;
    const event = last;
    if (!event || !fine.matches || reduce.matches) return;
    const card = (event.target as Element | null)?.closest?.(".lift") as HTMLElement | null;
    if (!card) return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    card.style.setProperty("--fb-ry", `${(x * 2 * tilt.degrees).toFixed(2)}deg`);
    card.style.setProperty("--fb-rx", `${(-y * 2 * tilt.degrees).toFixed(2)}deg`);
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    last = event;
    if (!frame) frame = requestAnimationFrame(apply);
  };
  document.addEventListener("pointermove", onMove, { passive: true });
  return () => {
    document.removeEventListener("pointermove", onMove);
    if (frame) cancelAnimationFrame(frame);
  };
}
