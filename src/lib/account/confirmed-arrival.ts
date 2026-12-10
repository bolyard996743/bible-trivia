export const EMAIL_CONFIRMED_WELCOME = "Email confirmed! Welcome to Noble Bereans.";
export const EMAIL_CONFIRMED_SIGN_IN = "Your email is confirmed — sign in below.";

const STORAGE_KEY = "bible-trivia-email-confirmed";
const CHANGE_EVENT = "bible-trivia-email-confirmed";

export type ConfirmationArrival = "sign-in" | "signed-in";

export function confirmationBannerCopy(arrival: ConfirmationArrival | null, signedIn: boolean, mode: string): string | null {
  if (!arrival) return null;
  if (signedIn) return EMAIL_CONFIRMED_WELCOME;
  if (mode === "sign-in") return EMAIL_CONFIRMED_SIGN_IN;
  return null;
}

function remember(arrival: ConfirmationArrival): boolean {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, arrival);
    return true;
  } catch {
    return false;
  }
}

function readStored(): ConfirmationArrival | null {
  try {
    const stored = window.sessionStorage.getItem(STORAGE_KEY);
    if (stored === "sign-in" || stored === "signed-in") return stored;
  } catch {
    return null;
  }
  return null;
}

/** What this tab's confirmation link asked us to show. Does not change the URL. */
export function readConfirmationArrival(): ConfirmationArrival | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("confirmed") === "1") {
    return params.get("mode") === "sign-in" ? "sign-in" : "signed-in";
  }
  return readStored();
}

export function hasConfirmationArrival(): boolean {
  return readConfirmationArrival() !== null;
}

export function subscribeConfirmationArrival(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Remembers a confirmation landing before Next.js router.replace runs.
 * That client redirect does not fire popstate, so Shell would otherwise
 * keep the snapshot from the link page and show the birthday gate.
 */
export function noteConfirmationDestination(href: string): void {
  if (typeof window === "undefined") return;
  const queryIndex = href.indexOf("?");
  const pathname = queryIndex === -1 ? href : href.slice(0, queryIndex);
  if (pathname !== "/account") return;
  const params = new URLSearchParams(queryIndex === -1 ? "" : href.slice(queryIndex + 1));
  if (params.get("confirmed") !== "1") return;
  const arrival: ConfirmationArrival = params.get("mode") === "sign-in" ? "sign-in" : "signed-in";
  remember(arrival);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/**
 * Remembers a confirmation landing for this tab, then drops confirmed=1
 * from the address bar so a refresh does not loop or jump the layout.
 */
export function captureConfirmationArrival(): ConfirmationArrival | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("confirmed") !== "1") return readStored();
  const arrival: ConfirmationArrival = params.get("mode") === "sign-in" ? "sign-in" : "signed-in";
  const remembered = remember(arrival);
  if (!remembered) return arrival;
  params.delete("confirmed");
  const query = params.toString();
  const path = window.location.pathname || "/account";
  const href = query ? `${path}?${query}` : path;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== href) window.history.replaceState(null, "", href);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return arrival;
}

export function clearConfirmationArrival(): void {
  if (typeof window === "undefined") return;
  let had = false;
  try {
    had = window.sessionStorage.getItem(STORAGE_KEY) !== null;
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
  if (had) window.dispatchEvent(new Event(CHANGE_EVENT));
}
