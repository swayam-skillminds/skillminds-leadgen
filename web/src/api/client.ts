// The typed API client, generated from docs/openapi.json (`npm run gen:api`; CI fails
// when src/api/schema.d.ts drifts from it). The UI is a pure API client (A.2.1): every
// number on screen comes from here.
import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

// Same origin: FastAPI serves the UI and the API together (a dev server proxies /api).
export const api = createClient<paths>({
  baseUrl: typeof window === "undefined" ? "" : window.location.origin,
  // Looked up per call, not captured at load, so tests can stand in for the network.
  fetch: (request) => globalThis.fetch(request),
});

/** An API error as the backend shapes it: `{detail, errors}` with the HTTP status. */
export class ApiError extends Error {
  readonly status: number;
  readonly errors: unknown[];

  constructor(status: number, detail: string, errors: unknown[] = []) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

/** Unwraps an openapi-fetch result: the data, or a thrown ApiError that says what failed. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await call;
  } catch (caught) {
    // fetch rejects with a TypeError when the request never got an answer; anything else
    // (a body that isn’t JSON) means the API answered with something unreadable.
    if (caught instanceof TypeError) {
      throw new ApiError(0, "Can’t reach the API. Is `python -m leadscraper api` running?");
    }
    throw new ApiError(0, `The API sent an answer that couldn’t be read (${caught instanceof Error ? caught.message : String(caught)}).`);
  }
  const { data, error, response } = result;
  if (response.ok && data !== undefined) return data;
  const body = (error ?? {}) as { detail?: unknown; errors?: unknown[] };
  const detail =
    typeof body.detail === "string" ? body.detail : `${response.status} ${response.statusText}`;
  throw new ApiError(response.status, detail, body.errors ?? []);
}
