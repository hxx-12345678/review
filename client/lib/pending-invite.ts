/**
 * A team invite opened while signed out is parked here so that, after login
 * or signup, the user lands back on /team/accept instead of onboarding.
 * Session storage only: it never outlives the tab.
 */
const KEY = "beyondvyu_pending_invite";

export function savePendingInvite(token: string) {
  try {
    sessionStorage.setItem(KEY, token);
  } catch {
    /* storage blocked */
  }
}

export function readPendingInvite(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function clearPendingInvite() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
}

export function hasPendingInvite(): boolean {
  return !!readPendingInvite();
}
