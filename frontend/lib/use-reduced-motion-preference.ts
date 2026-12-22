import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(notify: () => void) {
  const preference = window.matchMedia(QUERY);
  preference.addEventListener("change", notify);
  return () => preference.removeEventListener("change", notify);
}

function getPreference() {
  return window.matchMedia(QUERY).matches;
}

function getServerPreference() {
  return true;
}

export function useReducedMotionPreference() {
  return useSyncExternalStore(subscribe, getPreference, getServerPreference);
}
