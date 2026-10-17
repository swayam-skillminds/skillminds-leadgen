// Test doubles for the browser's network: fetch answers by path, and an EventSource
// the test drives by hand.
import { vi } from "vitest";

export type Routes = Record<string, unknown | ((url: URL, init: Request) => unknown)>;

export function stubFetch(routes: Routes) {
  const calls: string[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const key = `${request.method} ${url.pathname}`;
    calls.push(`${key}${url.search}`);
    const route = routes[key] ?? routes[url.pathname];
    if (route === undefined) return new Response(JSON.stringify({ detail: `no route ${key}` }), { status: 404 });
    const body = typeof route === "function" ? route(url, request) : route;
    if (body instanceof Response) return body;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, calls };
}

export class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  readonly url: string;
  readyState = FakeEventSource.OPEN;
  onerror: ((event: Event) => void) | null = null;
  private listeners = new Map<string, Set<(event: MessageEvent) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** Sends one event as the server would: `event: <type>`, `data: <json>`. */
  emit(event: { type: string; seq?: number }) {
    const message = new MessageEvent(event.type, { data: JSON.stringify(event), lastEventId: String(event.seq ?? "") });
    for (const listener of this.listeners.get(event.type) ?? []) listener(message);
  }
}
