"use client";

import { useCallback, useRef, type PointerEvent } from "react";

/** How much bigger the icon right under the pointer gets. */
const SWELL = 0.42;
/** How far the swell reaches, in icon rows. */
const REACH = 2.2;
/** Clear space kept between two swollen icons, in px. */
const CLEARANCE = 2;

/**
 * The macOS Dock swell for the collapsed sidebar.
 *
 * Every `[data-dock-item]` in the rail gets `--m` (its scale) and `--dy` (how
 * far it steps aside); globals.css turns those into transforms. Nothing in
 * the layout moves, so the icons rest exactly where the open sidebar has them.
 */
export function useDockSwell<T extends HTMLElement>() {
  const railRef = useRef<T | null>(null);

  const settle = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    rail.removeAttribute("data-live");
    rail.querySelectorAll<HTMLElement>("[data-dock-item], .rq-lens").forEach((el) => {
      el.style.removeProperty("--m");
      el.style.removeProperty("--dy");
    });
  }, []);

  const swell = useCallback(
    (e: PointerEvent<T>) => {
      const rail = railRef.current;
      if (!rail || e.pointerType === "touch") return;
      // Moves inside an open menu bubble up here too (React even forwards them
      // from the portaled notifications panel); those aren't on the rail.
      const target = e.target as Element;
      if (!rail.contains(target) || target.closest('[role="menu"]')) return settle();
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      // Offsets ignore transforms, so these are always the resting positions.
      // Measuring the swollen icons would feed back into itself and jitter.
      const items = [...rail.querySelectorAll<HTMLElement>("[data-dock-item]")].map((el) => {
        let top = 0;
        for (let n: HTMLElement | null = el; n && n !== rail; n = n.offsetParent as HTMLElement | null)
          top += n.offsetTop;
        return { el, size: el.offsetHeight, rest: top + el.offsetHeight / 2, m: 1, at: 0 };
      });
      if (!items.length) return;

      const pointer = e.clientY - rail.getBoundingClientRect().top;
      let nearest = 0;
      items.forEach((item, i) => {
        const away = Math.abs(pointer - item.rest);
        if (away < Math.abs(pointer - items[nearest].rest)) nearest = i;
        const reach = away / (item.size * REACH);
        if (reach < 1) item.m = 1 + (SWELL * (Math.cos(Math.PI * reach) + 1)) / 2;
      });

      // The nearest icon grows around the pointer; the rest step outwards only
      // as far as they must, so the push dies away along the rail.
      const near = items[nearest];
      near.at = pointer - (pointer - near.rest) * near.m;
      const room = (a: (typeof items)[number], b: (typeof items)[number]) =>
        (a.size * a.m + b.size * b.m) / 2 + CLEARANCE;
      for (let i = nearest + 1; i < items.length; i++)
        items[i].at = Math.max(items[i].rest, items[i - 1].at + room(items[i - 1], items[i]));
      for (let i = nearest - 1; i >= 0; i--)
        items[i].at = Math.min(items[i].rest, items[i + 1].at - room(items[i + 1], items[i]));

      const lens = rail.querySelector<HTMLElement>(".rq-lens");
      for (const { el, m, at, rest } of items) {
        // The glass behind the current page has to move with its icon.
        const moved = lens && el.querySelector(".rq-glass-item[aria-current]") ? [el, lens] : [el];
        for (const node of moved) {
          node.style.setProperty("--m", m.toFixed(3));
          node.style.setProperty("--dy", `${(at - rest).toFixed(1)}px`);
        }
      }
      rail.setAttribute("data-live", "");
    },
    [settle]
  );

  return { railRef, swell, settle };
}
