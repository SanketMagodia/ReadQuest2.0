/**
 * Whether the wide-layout sidebar is collapsed into the dock.
 *
 * The live value is an attribute on <html>, set before the first paint by
 * `MoodPrePaint`, so a reader who keeps it collapsed never sees the full
 * sidebar flash on a refresh. localStorage only remembers it between visits.
 */
export const NAV_DOCK_KEY = "tgc-nav-dock";
export const NAV_DOCK_ATTR = "data-nav-dock";

const listeners = new Set<() => void>();

export function subscribeNavDock(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

export function isNavDocked() {
  return document.documentElement.hasAttribute(NAV_DOCK_ATTR);
}

export function setNavDocked(docked: boolean) {
  document.documentElement.toggleAttribute(NAV_DOCK_ATTR, docked);
  try {
    if (docked) localStorage.setItem(NAV_DOCK_KEY, "1");
    else localStorage.removeItem(NAV_DOCK_KEY);
  } catch {
    /* Private mode: it still works, it just isn't remembered. */
  }
  listeners.forEach((notify) => notify());
}
