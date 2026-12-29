"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, LogOut, UserPlus, X } from "lucide-react";
import { ChatAvatar } from "@/components/dm/ChatAvatar";
import { PeoplePicker } from "@/components/dm/PeoplePicker";
import type { ChatInfo, ChatPerson } from "@/lib/dm";
import { cn } from "@/lib/utils";

export const PANEL_ICON =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted outline-none transition hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

const PRIMARY =
  "inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-semibold text-white transition disabled:opacity-45";

const FIELD =
  "w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-base outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] layout-wide:text-[14px]";

/** Sends a change and hands back the error to show, or null when it worked. */
async function send(url: string, method: string, body?: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      conversationId?: string;
    };
    if (res.ok) return { error: null, id: data.conversationId };
    return { error: data.error ?? "That didn't work. Try again." };
  } catch {
    return { error: "You seem to be offline. Try again." };
  }
}

export function PanelHeader({
  title,
  onBack,
  onClose,
}: {
  title: string;
  onBack: () => void;
  onClose: () => void;
}) {
  return (
    <header className="flex shrink-0 items-center gap-1.5 px-2 py-2.5">
      <button type="button" onClick={onBack} aria-label="Back" className={PANEL_ICON}>
        <ArrowLeft size={18} aria-hidden />
      </button>
      <h3 className="min-w-0 flex-1 truncate text-[15px] font-bold">{title}</h3>
      <button type="button" onClick={onClose} aria-label="Close" className={PANEL_ICON}>
        <X size={18} aria-hidden />
      </button>
    </header>
  );
}

function ErrorLine({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-center text-[12.5px] font-medium text-rose-600 dark:text-rose-300">
      {children}
    </p>
  ) : null;
}

function toggled(list: string[], item: string) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function NewGroupPanel({
  friends,
  onBack,
  onClose,
  onCreated,
}: {
  friends: ChatPerson[];
  onBack: () => void;
  onClose: () => void;
  onCreated: (conversationId: string) => void;
}) {
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    const result = await send("/api/conversations/groups", "POST", { name, members: picked });
    setBusy(false);
    if (result.id) onCreated(result.id);
    else setError(result.error ?? "That didn't work. Try again.");
  }

  return (
    <>
      <PanelHeader title="New group" onBack={onBack} onClose={onClose} />
      {friends.length < 2 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <p className="text-[15px] font-semibold">A group needs at least 2 friends</p>
          <p className="mt-1 text-[13px] text-muted">Add a few readers first, then come back.</p>
          <Link
            href="/friends?tab=find"
            onClick={onClose}
            className={cn(PRIMARY, "mt-4 w-auto")}
            style={{ background: "var(--gradient-brand)" }}
          >
            Find friends
          </Link>
        </div>
      ) : (
        <>
          <div className="shrink-0 px-4 pb-3 pt-1">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="Group name (optional)"
              aria-label="Group name"
              className={FIELD}
            />
          </div>
          <PeoplePicker
            people={friends}
            picked={picked}
            onToggle={(u) => setPicked((prev) => toggled(prev, u))}
          />
          <div className="shrink-0 space-y-2 border-t border-border/70 p-3">
            <ErrorLine>{error}</ErrorLine>
            <button
              type="button"
              onClick={() => void create()}
              disabled={busy || picked.length < 2}
              className={PRIMARY}
              style={{ background: "var(--gradient-brand)" }}
            >
              {busy ? <Loader2 size={15} aria-hidden className="animate-spin" /> : null}
              {picked.length < 2 ? "Pick at least 2 friends" : `Start group with ${picked.length}`}
            </button>
          </div>
        </>
      )}
    </>
  );
}

/** A group's details: its name, who is in it, adding, removing and leaving. */
export function GroupInfoPanel({
  chat,
  me,
  friends,
  onBack,
  onClose,
  onChanged,
  onLeft,
}: {
  chat: ChatInfo;
  me: ChatPerson;
  friends: ChatPerson[];
  onBack: () => void;
  onClose: () => void;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const [name, setName] = useState(chat.name);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Whose removal, or "leave", is waiting for a second tap. */
  const [confirming, setConfirming] = useState<string | null>(null);

  const url = `/api/conversations/${chat.id}`;
  const inGroup = new Set(chat.people.map((p) => p.id));
  const isOwner = chat.ownerId === me.id;

  async function change(body: unknown) {
    setBusy(true);
    setError(null);
    const result = await send(url, "PATCH", body);
    setBusy(false);
    setError(result.error);
    setConfirming(null);
    if (result.error) return false;
    onChanged();
    return true;
  }

  if (adding) {
    return (
      <>
        <PanelHeader title="Add people" onBack={() => setAdding(false)} onClose={onClose} />
        <PeoplePicker
          people={friends.filter((f) => !inGroup.has(f.id))}
          picked={picked}
          onToggle={(u) => setPicked((prev) => toggled(prev, u))}
        />
        <div className="shrink-0 space-y-2 border-t border-border/70 p-3">
          <ErrorLine>{error}</ErrorLine>
          <button
            type="button"
            disabled={busy || !picked.length}
            onClick={async () => {
              if (!(await change({ add: picked }))) return;
              setPicked([]);
              setAdding(false);
            }}
            className={PRIMARY}
            style={{ background: "var(--gradient-brand)" }}
          >
            {busy ? <Loader2 size={15} aria-hidden className="animate-spin" /> : null}
            {picked.length ? `Add ${picked.length}` : "Pick who to add"}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <PanelHeader title="Group details" onBack={onBack} onClose={onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
        <div className="flex flex-col items-center pt-2 text-center">
          <ChatAvatar people={chat.people} isGroup size={76} />
          <p className="mt-3 max-w-full truncate text-[17px] font-bold">{chat.title}</p>
          <p className="text-[12.5px] text-muted">
            {chat.memberCount} {chat.memberCount === 1 ? "person" : "people"}
          </p>
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void change({ name: name.trim() });
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Name this group"
            aria-label="Group name"
            className={FIELD}
          />
          {name.trim() !== chat.name ? (
            <button
              type="submit"
              disabled={busy}
              className="shrink-0 rounded-xl px-4 text-[13px] font-semibold text-white disabled:opacity-50"
              style={{ background: "var(--gradient-brand)" }}
            >
              Save
            </button>
          ) : null}
        </form>
        {error ? (
          <div className="mt-2">
            <ErrorLine>{error}</ErrorLine>
          </div>
        ) : null}

        <ul className="mt-4 space-y-0.5">
          <li>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setAdding(true);
              }}
              className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[14px] font-semibold transition hover:bg-hover"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-pill">
                <UserPlus size={17} aria-hidden />
              </span>
              Add people
            </button>
          </li>
          {[me, ...chat.people].map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
              <Link
                href={`/profile/${p.username}`}
                onClick={onClose}
                className="flex min-w-0 flex-1 items-center gap-3"
              >
                <ChatAvatar people={[p]} size={40} />
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold leading-tight">
                    {p.id === me.id ? "You" : p.name}
                  </span>
                  <span className="block truncate text-[12px] text-muted">
                    @{p.username}
                    {p.id === chat.ownerId ? " · Runs the group" : ""}
                  </span>
                </span>
              </Link>
              {isOwner && p.id !== me.id ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirming === p.id) void change({ remove: p.username });
                    else setConfirming(p.id);
                  }}
                  className={cn(
                    "shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold transition",
                    confirming === p.id
                      ? "bg-rose-600 text-white"
                      : "text-muted hover:bg-hover hover:text-foreground"
                  )}
                >
                  {confirming === p.id ? "Remove?" : "Remove"}
                </button>
              ) : null}
            </li>
          ))}
        </ul>

        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            if (confirming !== "leave") return setConfirming("leave");
            setBusy(true);
            const result = await send(url, "DELETE");
            setBusy(false);
            if (result.error) setError(result.error);
            else onLeft();
          }}
          className={cn(
            "mt-3 flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-[13.5px] font-semibold transition",
            confirming === "leave"
              ? "border-transparent bg-rose-600 text-white"
              : "border-border text-rose-600 hover:bg-hover dark:text-rose-300"
          )}
        >
          <LogOut size={15} aria-hidden />
          {confirming === "leave" ? "Tap again to leave" : "Leave group"}
        </button>
      </div>
    </>
  );
}
