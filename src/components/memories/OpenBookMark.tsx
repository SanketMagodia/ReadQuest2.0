"use client";

import { useEffect } from "react";
import { setOpenBook } from "@/lib/keep-line";

/** Renders nothing: it only tells the "Keep a line" button which book is open. */
export function OpenBookMark({ id, title }: { id: string; title: string }) {
  useEffect(() => setOpenBook({ id, title }), [id, title]);
  return null;
}
