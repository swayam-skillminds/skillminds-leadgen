// A small burst for a successful submit: eight flecks in the four accents fly out from the
// middle of an element and fade (transform and opacity only, Web Animations, the motion
// tokens). Nothing under reduced motion: the tick or the toast already says it worked.
import { duration, ease } from "./tokens";

const ACCENTS = ["tangerine", "mint", "sky", "sunflower"];

export function burst(host: Element | null, flecks = 8) {
  if (!host || typeof window === "undefined" || typeof host.animate !== "function") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const rect = host.getBoundingClientRect();
  const layer = document.createElement("span");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, {
    position: "fixed",
    left: `${rect.left + rect.width / 2}px`,
    top: `${rect.top + rect.height / 2}px`,
    width: "0",
    height: "0",
    pointerEvents: "none",
    zIndex: "60",
  });
  document.body.append(layer);
  const reach = Math.max(28, Math.min(rect.width, rect.height) * 0.9);
  const done: Promise<unknown>[] = [];
  for (let i = 0; i < flecks; i += 1) {
    const angle = (i / flecks) * Math.PI * 2 + 0.4;
    const fleck = document.createElement("span");
    Object.assign(fleck.style, {
      position: "absolute",
      left: "-4px",
      top: "-4px",
      width: i % 2 ? "6px" : "8px",
      height: i % 2 ? "6px" : "8px",
      borderRadius: i % 3 ? "999px" : "2px",
      background: `var(--fb-${ACCENTS[i % ACCENTS.length]})`,
      border: "1.5px solid var(--fb-outline)",
    });
    layer.append(fleck);
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach;
    done.push(
      fleck.animate(
        [
          { transform: "translate(0, 0) scale(0.4)", opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x * 1.15}px, ${y * 1.15 + 6}px) scale(0.6)`, opacity: 0 },
        ],
        { duration: duration.story * 1000, easing: `cubic-bezier(${ease.enter.join(", ")})`, fill: "forwards" },
      ).finished,
    );
  }
  void Promise.allSettled(done).then(() => layer.remove());
}
