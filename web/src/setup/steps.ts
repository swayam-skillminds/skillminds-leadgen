// The first-run setup's steps (UI-6 §2), in order. "keys" is left out in server mode, where
// keys can't be entered (A.2 rule 4). The step lives in the URL (/setup?step=).
export const SETUP_STEPS = ["check", "keys", "preview", "notify", "done"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export function isSetupStep(value: unknown): value is SetupStep {
  return SETUP_STEPS.includes(value as SetupStep);
}

/** Home offers the setup until it was finished or skipped on this installation. */
export function setupPending(setup: { finished_at?: string | null; skipped_at?: string | null } | undefined): boolean {
  return Boolean(setup) && !setup?.finished_at && !setup?.skipped_at;
}
