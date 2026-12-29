"use client";

import { useState } from "react";
import { Check, Search } from "lucide-react";
import { ChatAvatar } from "@/components/dm/ChatAvatar";
import type { ChatPerson } from "@/lib/dm";
import { cn } from "@/lib/utils";

/** Tick off friends from a list. Used to start a group and to add to one. */
export function PeoplePicker({
  people,
  picked,
  onToggle,
}: {
  people: ChatPerson[];
  picked: string[];
  onToggle: (username: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const term = filter.trim().toLowerCase();
  const shown = people.filter(
    (p) => p.name.toLowerCase().includes(term) || p.username.includes(term)
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="mx-4 flex items-center gap-2 rounded-full bg-pill px-3.5">
        <Search size={15} aria-hidden className="shrink-0 text-muted" />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search friends"
          aria-label="Search friends"
          className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted layout-wide:text-[13.5px]"
        />
      </label>
      <ul className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {shown.map((p) => {
          const on = picked.includes(p.username);
          return (
            <li key={p.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onToggle(p.username)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-hover"
              >
                <ChatAvatar people={[p]} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold leading-tight">
                    {p.name}
                  </span>
                  <span className="block truncate text-[12px] text-muted">@{p.username}</span>
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition",
                    on
                      ? "border-transparent bg-[var(--brand-1)] text-white"
                      : "border-[color-mix(in_srgb,var(--fg)_32%,transparent)] text-transparent"
                  )}
                >
                  <Check size={14} strokeWidth={3} />
                </span>
              </button>
            </li>
          );
        })}
        {shown.length ? null : (
          <li className="px-4 py-8 text-center text-[13px] text-muted">
            {term ? "No friend by that name." : "No one left to add."}
          </li>
        )}
      </ul>
    </div>
  );
}
