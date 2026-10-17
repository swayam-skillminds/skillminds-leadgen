import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Motion follows the viewer's reduced-motion setting everywhere: transforms are dropped
 * and only opacity and colour animate (the CSS side is in styles/index.css). */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
