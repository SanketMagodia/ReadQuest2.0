"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";

/** Movement before we decide which way a finger is going. */
const DECIDE_PX = 6;
/**
 * How much steeper than sideways a swipe has to be to leave this gist. A thumb
 * turning a page travels in an arc, so anything short of clearly upward (about
 * 60 degrees) is taken as a page turn.
 */
const STEEP = 1.75;
/** Dragged this far, or flicked (px/ms) this fast, the page turns. */
const TURN_PX = 44;
const FLICK = 0.25;
const FLICK_PX = 12;
/** Space between two pages while they slide. Matches `PAGE_GAP` in the card. */
export const PAGE_GAP = 32;

type Drag = {
  x: number;
  y: number;
  lastX: number;
  lastT: number;
  speed: number;
  dx: number;
  /** `away`: not ours, the reader is scrolling or selecting text. */
  axis: "page" | "away" | null;
};

function hasSelection() {
  return Boolean(window.getSelection()?.toString().trim());
}

/**
 * Turns pages with a finger: the page follows it, the next one comes in beside
 * it, and letting go settles on one of them. Up and down is still the
 * browser's own scrolling, which is held back until a swipe is clearly vertical.
 */
export function usePageSwipe({
  enabled,
  hostRef,
  pageRef,
  current,
  totalPages,
  onTurn,
}: {
  enabled: boolean;
  /** Where a swipe can start. */
  hostRef: RefObject<HTMLElement | null>;
  /** What moves: the open page, with its neighbours either side. */
  pageRef: RefObject<HTMLElement | null>;
  current: number;
  totalPages: number;
  onTurn: (page: number) => void;
}) {
  const drag = useRef<Drag | null>(null);
  const settling = useRef<{ animation: Animation; done: () => void } | null>(null);

  /** Jump to the end of a slide still in progress. */
  const finish = useCallback(() => {
    const now = settling.current;
    if (!now) return;
    settling.current = null;
    now.done();
    now.animation.cancel();
  }, []);

  /** Slide to a page from wherever the finger left it. */
  const slideTo = useCallback(
    (page: number, from = 0) => {
      const el = pageRef.current;
      if (!el) return;
      const step = Math.sign(page - current);
      const to = step ? -step * (el.clientWidth + PAGE_GAP) : 0;
      const done = () => {
        // In one go, so the new page never shows in the old one's place.
        if (step) flushSync(() => onTurn(page));
        el.style.transform = "";
        delete el.dataset.turning;
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        done();
        return;
      }
      el.dataset.turning = "";
      const animation = el.animate(
        [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
        { duration: step ? 260 : 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }
      );
      settling.current = { animation, done };
      animation.onfinish = finish;
    },
    [current, finish, onTurn, pageRef]
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!enabled || !host) return;
    const page = pageRef.current;

    const start = (e: TouchEvent) => {
      if (e.touches.length > 1) {
        if (drag.current?.axis === "page") slideTo(current, drag.current.dx);
        drag.current = null;
        return;
      }
      finish();
      if (hasSelection()) return;
      const { clientX: x, clientY: y } = e.touches[0];
      drag.current = { x, y, lastX: x, lastT: e.timeStamp, speed: 0, dx: 0, axis: null };
    };

    const move = (e: TouchEvent) => {
      const d = drag.current;
      const el = pageRef.current;
      if (!d || !el || d.axis === "away") return;
      const { clientX, clientY } = e.touches[0];
      const dx = clientX - d.x;
      const dy = clientY - d.y;
      if (!d.axis) {
        if (Math.hypot(dx, dy) < DECIDE_PX) return;
        const upOrDown = Math.abs(dy) > Math.abs(dx) * STEEP;
        d.axis = upOrDown || hasSelection() || !e.cancelable ? "away" : "page";
        if (d.axis === "away") return;
      }
      // Ours now: keeps the browser from starting to scroll the gists.
      if (e.cancelable) e.preventDefault();
      const dt = e.timeStamp - d.lastT;
      if (dt > 0) d.speed = (clientX - d.lastX) / dt;
      d.lastX = clientX;
      d.lastT = e.timeStamp;
      // Pulls back at either end, where there is no page to go to.
      const atEnd = dx > 0 ? current === 0 : current >= totalPages - 1;
      d.dx = atEnd ? dx * 0.22 : dx;
      el.style.transform = `translateX(${d.dx}px)`;
      el.dataset.turning = "";
    };

    const end = (e: TouchEvent) => {
      const d = drag.current;
      drag.current = null;
      if (d?.axis !== "page") return;
      // A finger that stopped before lifting isn't flicking any more.
      const speed = e.timeStamp - d.lastT > 80 ? 0 : d.speed;
      const way = Math.sign(d.dx);
      const far = Math.abs(d.dx) > TURN_PX && way * speed > -FLICK;
      const flicked = Math.abs(d.dx) > FLICK_PX && way * speed > FLICK;
      const next = current - way;
      const turns = e.type === "touchend" && (far || flicked) && next >= 0 && next < totalPages;
      slideTo(turns ? next : current, d.dx);
    };

    host.addEventListener("touchstart", start, { passive: true });
    // Not passive: `move` has to be able to hold the scroll back.
    host.addEventListener("touchmove", move, { passive: false });
    host.addEventListener("touchend", end);
    host.addEventListener("touchcancel", end);
    return () => {
      host.removeEventListener("touchstart", start);
      host.removeEventListener("touchmove", move);
      host.removeEventListener("touchend", end);
      host.removeEventListener("touchcancel", end);
      // The gist changed under the finger: don't leave its page half turned.
      if (drag.current?.axis === "page") {
        drag.current = null;
        if (page) {
          page.style.transform = "";
          delete page.dataset.turning;
        }
      }
    };
  }, [enabled, hostRef, pageRef, current, totalPages, finish, slideTo]);

  return slideTo;
}
