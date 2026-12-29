import type { MemoryDTO } from "@/lib/memories";

export type OpenBook = { id: string; title: string };

/**
 * The book on screen right now, if there is one. The floating "Keep a line"
 * button reads it when pressed, so it never needs to re-render as gists go by.
 */
let openBook: OpenBook | null = null;

export function getOpenBook() {
  return openBook;
}

/** Marks a book as on screen; returns the clean-up. */
export function setOpenBook(book: OpenBook) {
  openBook = book;
  return () => {
    if (openBook === book) openBook = null;
  };
}

const KEPT = "tgc:line-kept";

/** Tells any list of memories on screen about one saved from elsewhere. */
export function announceKept(memory: MemoryDTO) {
  window.dispatchEvent(new CustomEvent<MemoryDTO>(KEPT, { detail: memory }));
}

export function onKept(listener: (memory: MemoryDTO) => void) {
  const handle = (e: Event) => listener((e as CustomEvent<MemoryDTO>).detail);
  window.addEventListener(KEPT, handle);
  return () => window.removeEventListener(KEPT, handle);
}

const COMPOSE = "tgc:keep-line";

/** Opens the floating "Keep a line" form from anywhere on the page. */
export function openKeepLine() {
  window.dispatchEvent(new Event(COMPOSE));
}

export function onOpenKeepLine(listener: () => void) {
  window.addEventListener(COMPOSE, listener);
  return () => window.removeEventListener(COMPOSE, listener);
}

/** Pages where one gist fills the screen, down to the page-count row. */
export function isGistPage(pathname: string) {
  return pathname === "/" || /^\/book\/[^/]+\/summary$/.test(pathname);
}
