"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Loader2, MessageCircle, Plus, Shield, UsersRound, X } from "lucide-react";
import { ChatAvatar } from "@/components/dm/ChatAvatar";
import { ChatThread } from "@/components/dm/ChatThread";
import { useDm } from "@/components/dm/DmProvider";
import { NewGroupPanel, PANEL_ICON } from "@/components/dm/GroupPanels";
import { ago } from "@/lib/ago";
import type { ChatPerson, InboxRow } from "@/lib/dm";
import { isGistPage } from "@/lib/keep-line";
import { cn } from "@/lib/utils";

type View = { at: "list" } | { at: "new" } | { at: "chat"; id: string };

type AdminContact = ChatPerson & { displayName: string };

async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** What the last line says, and who said it when that isn't obvious. */
export function previewOf(row: InboxRow) {
  if (row.fromMe) return `You: ${row.lastPreview}`;
  if (row.isGroup && row.lastSenderName) return `${row.lastSenderName}: ${row.lastPreview}`;
  return row.lastPreview;
}

/** The chat bubble: every conversation, one to one or in a group. */
export function MessagesBubble() {
  const { data: session } = useSession();
  const pathname = usePathname();
  const { open, setOpen, target, clearTarget, inboxRev, touchInbox } = useDm();

  const [unread, setUnread] = useState(0);
  const [view, setView] = useState<View>({ at: "list" });
  const [friends, setFriends] = useState<ChatPerson[] | null>(null);
  const [inbox, setInbox] = useState<InboxRow[] | null>(null);
  const [admin, setAdmin] = useState<AdminContact | null>(null);
  const [error, setError] = useState<string | null>(null);

  const user = session?.user;
  const userId = user?.id;

  // Refreshed on load, on every page change and after activity in a chat. No
  // timer, so a tab left open costs nothing.
  useEffect(() => {
    if (!userId) return;
    void getJson<{ unread: number }>("/api/conversations/unread").then((d) => {
      if (d) setUnread(d.unread);
    });
  }, [userId, pathname, inboxRev]);

  useEffect(() => {
    if (!open || !userId) return;
    void getJson<{ friends: { user: ChatPerson }[] }>("/api/friends").then((d) =>
      setFriends(d?.friends.map((f) => f.user) ?? [])
    );
    void getJson<{ admin: AdminContact }>("/api/conversations/admin").then((d) =>
      setAdmin(d?.admin ?? null)
    );
  }, [open, userId]);

  useEffect(() => {
    if (!open || !userId) return;
    void getJson<{ conversations: InboxRow[] }>("/api/conversations").then((d) => {
      if (d) setInbox(d.conversations);
      else setError("Couldn't load your messages.");
    });
  }, [open, userId, inboxRev]);

  const openWith = useCallback(async (username: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/conversations/with/${encodeURIComponent(username)}`, {
        method: "POST",
      });
      const data = (await res.json()) as { conversationId?: string; error?: string };
      if (data.conversationId) setView({ at: "chat", id: data.conversationId });
      else setError(data.error ?? "Couldn't open that chat.");
    } catch {
      setError("Couldn't open that chat.");
    }
  }, []);

  // Asked for from elsewhere: a friend's Message button, a group, a link.
  useEffect(() => {
    if (!open || !userId || !target) return;
    void Promise.resolve().then(() => {
      if (target.newGroup) setView({ at: "new" });
      else if (target.conversationId) setView({ at: "chat", id: target.conversationId });
      else if (target.username) void openWith(target.username);
      clearTarget();
    });
  }, [open, userId, target, openWith, clearTarget]);

  const close = useCallback(() => {
    setOpen(false);
    setView({ at: "list" });
    setError(null);
  }, [setOpen]);

  if (!user || !userId) return null;

  const me: ChatPerson = {
    id: userId,
    username: user.username ?? "",
    name: user.name || user.username || "You",
    image: user.image ?? null,
    bio: "",
    isAdmin: user.role === "admin",
  };
  const backToList = () => setView({ at: "list" });
  // Once there's a chat with the team it is in the list like any other.
  const showAdmin =
    admin &&
    admin.id !== userId &&
    !inbox?.some((c) => !c.isGroup && c.people[0]?.id === admin.id);

  return (
    <>
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? "Close messages" : "Open messages"}
        aria-expanded={open}
        className={cn(
          "fixed right-4 z-50 flex items-center justify-center rounded-full text-white shadow-[var(--shadow-pop)] transition hover:scale-[1.03] active:scale-[0.98] layout-wide:bottom-6 layout-wide:right-6 layout-wide:h-14 layout-wide:w-14",
          // A gist fills the phone screen, so there the button keeps to the
          // page-count row instead of covering the end of the last line.
          isGistPage(pathname)
            ? "bottom-[calc(3.85rem+env(safe-area-inset-bottom,0px))] h-10 w-10"
            : "bottom-[5.5rem] h-14 w-14"
        )}
        style={{ background: "var(--gradient-brand)" }}
      >
        {open ? <X size={22} aria-hidden /> : <MessageCircle size={24} aria-hidden />}
        {!open && unread > 0 ? (
          <span
            aria-label={`${unread} unread messages`}
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Messages"
          onKeyDown={(e) => {
            if (e.key === "Escape") close();
          }}
          className={cn(
            // The whole screen on a phone; a card above the bubble on a desktop.
            "fixed inset-0 z-[60] flex flex-col overflow-hidden bg-card pt-[env(safe-area-inset-top,0px)]",
            "layout-wide:inset-auto layout-wide:bottom-24 layout-wide:right-6 layout-wide:h-[min(38rem,calc(100dvh-8rem))] layout-wide:w-[25rem] layout-wide:rounded-3xl layout-wide:border layout-wide:border-border layout-wide:pt-0 layout-wide:shadow-[var(--shadow-pop)]"
          )}
        >
          {view.at === "chat" ? (
            <ChatThread
              key={view.id}
              id={view.id}
              me={me}
              friends={friends ?? []}
              onBack={backToList}
              onClose={close}
              onActivity={touchInbox}
            />
          ) : view.at === "new" && friends ? (
            <NewGroupPanel
              friends={friends}
              onBack={backToList}
              onClose={close}
              onCreated={(id) => {
                touchInbox();
                setView({ at: "chat", id });
              }}
            />
          ) : (
            <>
              <header className="flex shrink-0 items-center justify-between gap-2 py-3 pl-5 pr-3">
                <h3 className="font-display text-[20px] font-bold leading-none">Messages</h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setView({ at: "new" })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-pill px-3.5 text-[13px] font-semibold transition hover:bg-hover"
                  >
                    <UsersRound size={15} aria-hidden />
                    New group
                  </button>
                  <button type="button" onClick={close} aria-label="Close" className={PANEL_ICON}>
                    <X size={18} aria-hidden />
                  </button>
                </div>
              </header>

              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
                {friends?.length ? (
                  <ul
                    aria-label="Friends"
                    className="flex gap-1 overflow-x-auto px-3 pb-3 pt-1 [scrollbar-width:none]"
                  >
                    {friends.map((f) => (
                      <li key={f.id} className="shrink-0">
                        <button
                          type="button"
                          onClick={() => void openWith(f.username)}
                          aria-label={`Message ${f.name}`}
                          className="flex w-[68px] flex-col items-center gap-1.5 rounded-xl py-1.5 transition hover:bg-hover"
                        >
                          <ChatAvatar people={[f]} size={50} />
                          <span className="w-full truncate px-1 text-center text-[11.5px]">
                            {f.name.split(" ")[0]}
                          </span>
                        </button>
                      </li>
                    ))}
                    <li className="shrink-0">
                      <Link
                        href="/friends?tab=find"
                        onClick={close}
                        className="flex w-[68px] flex-col items-center gap-1.5 rounded-xl py-1.5 text-muted transition hover:bg-hover hover:text-foreground"
                      >
                        <span className="flex h-[50px] w-[50px] items-center justify-center rounded-full border border-dashed border-border">
                          <Plus size={19} aria-hidden />
                        </span>
                        <span className="text-[11.5px]">Add</span>
                      </Link>
                    </li>
                  </ul>
                ) : null}

                {error ? (
                  <p role="alert" className="px-5 py-2 text-[12.5px] font-medium text-rose-600 dark:text-rose-300">
                    {error}
                  </p>
                ) : null}

                {!inbox && !error ? (
                  <div className="flex justify-center py-12 text-muted">
                    <Loader2 className="animate-spin" size={20} aria-label="Loading" />
                  </div>
                ) : null}

                {inbox?.length ? (
                  <ul className="px-2">
                    {inbox.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setView({ at: "chat", id: c.id })}
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-hover"
                        >
                          <ChatAvatar people={c.people} isGroup={c.isGroup} size={48} />
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block truncate text-[14.5px] leading-tight",
                                c.unread ? "font-bold" : "font-semibold"
                              )}
                            >
                              {c.title}
                            </span>
                            <span className="mt-0.5 flex text-[13px] text-muted">
                              <span
                                className={cn(
                                  "truncate",
                                  c.unread && "font-semibold text-foreground"
                                )}
                              >
                                {previewOf(c)}
                              </span>
                              {c.lastMessageAt ? (
                                <span className="shrink-0 whitespace-pre"> · {ago(c.lastMessageAt)}</span>
                              ) : null}
                            </span>
                          </span>
                          {c.unread ? (
                            <span
                              aria-label={`${c.unread} unread`}
                              className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--brand-1)]"
                            />
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : inbox && friends ? (
                  <div className="px-8 py-10 text-center">
                    <p className="text-[15px] font-semibold">
                      {friends.length ? "No messages yet" : "Add friends to start chatting"}
                    </p>
                    <p className="mt-1 text-[13px] text-muted">
                      {friends.length
                        ? "Tap a friend above, or start a group."
                        : "Find readers you know by their username."}
                    </p>
                    {friends.length ? null : (
                      <Link
                        href="/friends?tab=find"
                        onClick={close}
                        className="mt-4 inline-flex rounded-full px-4 py-2 text-[13px] font-semibold text-white"
                        style={{ background: "var(--gradient-brand)" }}
                      >
                        Find friends
                      </Link>
                    )}
                  </div>
                ) : null}

                {showAdmin ? (
                  <div className="px-2">
                    <button
                      type="button"
                      onClick={() => void openWith(admin.username)}
                      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-hover"
                    >
                      <span
                        aria-hidden
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pill text-muted"
                      >
                        <Shield size={19} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[14.5px] font-semibold leading-tight">
                          {admin.displayName}
                        </span>
                        <span className="mt-0.5 block truncate text-[13px] text-muted">
                          Questions and feedback
                        </span>
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
