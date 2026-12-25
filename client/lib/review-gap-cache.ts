// Cache + request de-duplication for the Google Review Gap card.
//
// Why this exists: dashboard tabs unmount the card on every navigation, and a
// plain fetch-on-mount means each "switch tab and come back" spends 1 Place
// Details call (100/day for the whole project) plus up to 3 Text Search calls.
// Google listing stats do not move inside ten minutes, so we reuse the payload
// and only go back to the network when it is stale or explicitly refreshed.

export const REVIEW_GAP_TTL_MS = 10 * 60 * 1000;

export type GapEntry = { data: any; at: number };

const cache = new Map<string, GapEntry>();
const inflight = new Map<string, Promise<any>>();

export function peekGap(businessId: string): GapEntry | undefined {
  return cache.get(businessId);
}

export function isFreshGap(entry: GapEntry | undefined, now: number = Date.now()): boolean {
  return Boolean(entry) && now - (entry as GapEntry).at < REVIEW_GAP_TTL_MS;
}

export function rememberGap(businessId: string, data: any, now: number = Date.now()): GapEntry {
  const entry = { data, at: now };
  cache.set(businessId, entry);
  if (cache.size > 50) {
    // Keep the map bounded; oldest insert wins removal.
    const first = cache.keys().next().value;
    if (first !== undefined && first !== businessId) cache.delete(first);
  }
  return entry;
}

export function forgetAllGaps(): void {
  cache.clear();
  inflight.clear();
}

/**
 * Resolve the Review Gap payload for a business.
 *
 * - fresh cache  → returned with `requestMade: false`, no network at all
 * - stale cache  → one request; concurrent callers share it
 * - `force`      → always a request (explicit Refresh), previous data kept on failure
 */
export async function loadGapPayload(
  businessId: string,
  fetcher: (force: boolean) => Promise<any>,
  opts: { force?: boolean; now?: number } = {},
): Promise<{ data: any; fromCache: boolean; requestMade: boolean }> {
  const force = Boolean(opts.force);
  const now = opts.now ?? Date.now();
  const hit = cache.get(businessId);

  if (!force && isFreshGap(hit, now)) {
    return { data: (hit as GapEntry).data, fromCache: true, requestMade: false };
  }

  if (!force) {
    const pending = inflight.get(businessId);
    if (pending) {
      // Someone already asked for exactly this; wait for their answer instead of
      // firing a duplicate call (React remount / StrictMode double-invoke).
      const data = await pending;
      return { data, fromCache: true, requestMade: false };
    }
  }

  const request = fetcher(force);

  if (force) {
    // Explicit refresh: never shares, and a failure must not wipe good data.
    const data = await request;
    rememberGap(businessId, data);
    return { data, fromCache: false, requestMade: true };
  }

  inflight.set(businessId, request);
  try {
    const data = await request;
    rememberGap(businessId, data);
    return { data, fromCache: false, requestMade: true };
  } finally {
    if (inflight.get(businessId) === request) inflight.delete(businessId);
  }
}
