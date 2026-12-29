"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  UserMinus,
  UserPlus,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { ChatAvatar } from "@/components/dm/ChatAvatar";
import { useDm } from "@/components/dm/DmProvider";
import { previewOf } from "@/components/dm/MessagesBubble";
import { ago } from "@/lib/ago";
import { trackFriendAction } from "@/lib/analytics-events";
import { readCache, writeCache } from "@/lib/client-cache";
import type { InboxRow } from "@/lib/dm";
import type { RelationshipStatus } from "@/lib/friends";
import { cn } from "@/lib/utils";

type UserLite = {
  id: string;
  username: string;
  name: string;
  image?: string | null;
  bio?: string;
};

type Friend = {
  friendshipId: string;
  user: UserLite;
  since: string;
  /** The last book they put on a shelf. */
  reading: {
    status: "want" | "read";
    at: string;
    book: { id: string; slug: string; title: string; authors: string; thumbnail?: string };
  } | null;
};

type FriendRequest = { id: string; createdAt: string; user: UserLite };
type RequestLists = { incoming: FriendRequest[]; outgoing: FriendRequest[] };
type Reader = UserLite & { relationship: RelationshipStatus };

const BRAND = { background: "var(--gradient-brand)" };
const CARD = "rounded-2xl border border-border bg-card";
const SOLID =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60";
const QUIET =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-pill px-4 py-2 text-[13px] font-semibold transition hover:bg-hover disabled:opacity-60";

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Sends a change; hands back the reply, or the error to show. */
async function send<T>(url: string, method: string, body?: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (res.ok) return { data, error: null };
    return { data: null, error: data.error ?? "That didn't work. Try again." };
  } catch {
    return { data: null, error: "You seem to be offline. Try again." };
  }
}

export function FriendsClient() {
  const params = useSearchParams();
  const { openWithUser, openConversation, openNewGroup, inboxRev } = useDm();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const requestsRef = useRef<HTMLElement | null>(null);

  // Lists this visit already loaded show at once and are refreshed quietly.
  const [friends, setFriends] = useState(() => readCache<Friend[]>("friends:list") ?? null);
  const [requests, setRequests] = useState(
    () => readCache<RequestLists>("friends:requests") ?? null
  );
  const [groups, setGroups] = useState<InboxRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [text, setText] = useState("");
  const [found, setFound] = useState<{ q: string; users: Reader[] } | null>(null);
  const term = text.trim().toLowerCase().replace(/^@/, "");

  const refresh = useCallback(async () => {
    const [list, pending] = await Promise.all([
      getJson<{ friends: Friend[] }>("/api/friends"),
      getJson<RequestLists>("/api/friends/requests"),
    ]);
    setFailed(!list);
    if (list) {
      writeCache("friends:list", list.friends);
      setFriends(list.friends);
    }
    if (pending) {
      writeCache("friends:requests", pending);
      setRequests(pending);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
  }, [refresh]);

  useEffect(() => {
    void getJson<{ conversations: InboxRow[] }>("/api/conversations?groups=1").then((d) =>
      setGroups((prev) => d?.conversations ?? prev ?? [])
    );
  }, [inboxRev]);

  // Links from notifications and the chat bubble land on the right thing.
  useEffect(() => {
    const dm = params?.get("dm")?.trim().toLowerCase();
    const chat = params?.get("chat")?.trim();
    if (dm) openWithUser(dm);
    else if (chat) openConversation(chat);
    if (params?.get("tab") === "find") searchRef.current?.focus();
  }, [params, openWithUser, openConversation]);

  const wantsRequests = params?.get("tab") === "requests";
  const hasRequests = Boolean(requests?.incoming.length);
  useEffect(() => {
    if (wantsRequests && hasRequests) requestsRef.current?.scrollIntoView({ block: "center" });
  }, [wantsRequests, hasRequests]);

  useEffect(() => {
    if (term.length < 2) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const d = await getJson<{ users: Reader[] }>(
        `/api/users/search?q=${encodeURIComponent(term)}`
      );
      if (!stale) setFound({ q: term, users: d?.users ?? [] });
    }, 220);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [term]);

  async function answer(id: string, action: "accept" | "decline" | "cancel") {
    setBusy(id);
    setError(null);
    const result = await send(`/api/friends/requests/${id}`, "POST", { action });
    if (result.error) setError(result.error);
    else {
      trackFriendAction(action);
      await refresh();
    }
    setBusy(null);
  }

  async function add(username: string) {
    setBusy(username);
    setError(null);
    const result = await send<{ status: RelationshipStatus }>("/api/friends/requests", "POST", {
      username,
    });
    setBusy(null);
    if (!result.data) return setError(result.error);
    const { status } = result.data;
    trackFriendAction("request");
    setFound((prev) =>
      prev && {
        ...prev,
        users: prev.users.map((u) => (u.username === username ? { ...u, relationship: status } : u)),
      }
    );
    void refresh();
  }

  async function remove(username: string) {
    setBusy(username);
    setError(null);
    const result = await send(`/api/friends/${encodeURIComponent(username)}`, "DELETE");
    if (result.error) setError(result.error);
    else {
      trackFriendAction("remove");
      await refresh();
    }
    setBusy(null);
  }

  const has = (...words: (string | undefined)[]) =>
    words.some((w) => w?.toLowerCase().includes(term));
  // Whoever touched a shelf last comes first; the rest keep their order.
  const shownFriends = (friends ?? [])
    .filter((f) => has(f.user.name, f.user.username, f.reading?.book.title))
    .sort((a, b) => (b.reading?.at ?? "").localeCompare(a.reading?.at ?? ""));
  const shownGroups = (groups ?? []).filter((g) => has(g.title));
  const friendIds = new Set(friends?.map((f) => f.user.id));
  const readers = found?.q === term ? found.users.filter((u) => !friendIds.has(u.id)) : null;
  const searching = term.length >= 2 && !readers;
  const nothing =
    term && !searching && !shownFriends.length && !shownGroups.length && !readers?.length;

  return (
    <div className="@container">
      <form
        role="search"
        onSubmit={(e) => e.preventDefault()}
        className="rq-search group mt-5 flex items-center gap-3 pl-4 pr-2 sm:pl-5"
      >
        <Search
          size={19}
          aria-hidden
          className="shrink-0 text-muted transition-colors group-focus-within:text-foreground"
        />
        <input
          ref={searchRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
          placeholder="Search friends or find new readers"
          aria-label="Search friends or find new readers"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          // 16px minimum: anything smaller makes iOS zoom in on focus.
          className="min-w-0 flex-1 bg-transparent py-3.5 text-base outline-none placeholder:text-muted"
        />
        {text ? (
          <button
            type="button"
            onClick={() => {
              setText("");
              searchRef.current?.focus();
            }}
            aria-label="Clear search"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-hover hover:text-foreground"
          >
            <X size={17} aria-hidden />
          </button>
        ) : null}
      </form>

      {error ? (
        <p role="alert" className="mt-3 text-[13px] font-medium text-rose-600 dark:text-rose-300">
          {error}
        </p>
      ) : null}

      {!term && requests?.incoming.length ? (
        <Section title="Friend requests" count={requests.incoming.length} innerRef={requestsRef}>
          <ul className={cn(CARD, "divide-y divide-border/70")}>
            {requests.incoming.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-3 p-4">
                <Person user={r.user} note={`Asked ${when(r.createdAt)}`} />
                <div className="flex w-full gap-2 @md:w-auto">
                  <button
                    type="button"
                    onClick={() => void answer(r.id, "accept")}
                    disabled={busy === r.id}
                    className={cn(SOLID, "flex-1")}
                    style={BRAND}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void answer(r.id, "decline")}
                    disabled={busy === r.id}
                    className={cn(QUIET, "flex-1")}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {(friends?.length || groups?.length) && (!term || shownGroups.length) ? (
        <Section
          title="Groups"
          action={
            term ? null : (
              <button type="button" onClick={openNewGroup} className={QUIET}>
                <Plus size={15} aria-hidden />
                New group
              </button>
            )
          }
        >
          {!groups ? (
            <div className="skeleton-shimmer h-[76px] rounded-2xl" />
          ) : shownGroups.length ? (
            <ul className="grid gap-3 @lg:grid-cols-2">
              {shownGroups.map((g) => (
                <li key={g.id} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => openConversation(g.id)}
                    className={cn(
                      CARD,
                      "flex w-full items-center gap-3 p-3.5 text-left transition hover:shadow-[var(--shadow-soft)]"
                    )}
                  >
                    <ChatAvatar people={g.people} isGroup size={48} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold leading-tight">
                        {g.title}
                      </span>
                      <span
                        className={cn(
                          "mt-0.5 block truncate text-[13px]",
                          g.unread ? "font-semibold text-foreground" : "text-muted"
                        )}
                      >
                        {previewOf(g)}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-muted">
                        {g.memberCount} {g.memberCount === 1 ? "person" : "people"}
                        {g.lastMessageAt ? ` · ${ago(g.lastMessageAt)}` : ""}
                      </span>
                    </span>
                    {g.unread ? (
                      <span
                        aria-label={`${g.unread} unread`}
                        className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--brand-1)] px-1.5 text-[11px] font-bold text-white"
                      >
                        {g.unread > 99 ? "99+" : g.unread}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <button
              type="button"
              onClick={openNewGroup}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-dashed border-border p-4 text-left transition hover:bg-hover"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pill text-muted">
                <UsersRound size={20} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[14.5px] font-semibold">Start your first group</span>
                <span className="block text-[13px] text-muted">
                  Pick a few friends and talk books together.
                </span>
              </span>
            </button>
          )}
        </Section>
      ) : null}

      {!friends && !failed ? (
        <div aria-label="Loading friends" className="mt-8 grid gap-3 @lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton-shimmer h-32 rounded-2xl" />
          ))}
        </div>
      ) : null}

      {!friends && failed ? (
        <div className="mt-8 rounded-3xl border border-dashed border-border p-10 text-center">
          <p className="text-base font-semibold">Couldn&apos;t load your friends</p>
          <button type="button" onClick={() => void refresh()} className={cn(QUIET, "mt-4")}>
            Try again
          </button>
        </div>
      ) : null}

      {friends && !friends.length && !term ? (
        <div className="mt-8 rounded-3xl border border-dashed border-border p-10 text-center">
          <p className="text-base font-semibold">No friends here yet</p>
          <p className="mt-1 text-sm text-muted">
            Search a name or username above and send a request.
          </p>
          <button
            type="button"
            onClick={() => searchRef.current?.focus()}
            className={cn(SOLID, "mt-5")}
            style={BRAND}
          >
            Find readers
          </button>
        </div>
      ) : null}

      {shownFriends.length ? (
        <Section title={term ? "Your friends" : "Friends"} count={shownFriends.length}>
          <ul className="grid gap-3 @lg:grid-cols-2">
            {shownFriends.map((f) => (
              <FriendCard
                key={f.friendshipId}
                friend={f}
                busy={busy === f.user.username}
                onMessage={() => openWithUser(f.user.username)}
                onRemove={() => void remove(f.user.username)}
              />
            ))}
          </ul>
        </Section>
      ) : null}

      {searching ? (
        <p className="mt-8 flex items-center justify-center gap-2 text-[13px] text-muted">
          <Loader2 size={15} aria-hidden className="animate-spin" />
          Looking for readers…
        </p>
      ) : null}

      {term && readers?.length ? (
        <Section title="Readers you can add">
          <ul className={cn(CARD, "divide-y divide-border/70")}>
            {readers.map((u) => {
              const asked = requests?.incoming.find((r) => r.user.id === u.id);
              return (
                <li key={u.id} className="flex items-center gap-3 p-4">
                  <Person user={u} note={`@${u.username}`} />
                  {u.relationship === "friends" ? (
                    <button
                      type="button"
                      onClick={() => openWithUser(u.username)}
                      className={QUIET}
                    >
                      <MessageCircle size={15} aria-hidden />
                      Message
                    </button>
                  ) : u.relationship === "outgoing_request" ? (
                    <span className="shrink-0 px-2 text-[13px] font-medium text-muted">
                      Request sent
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void (asked ? answer(asked.id, "accept").then(() => setText("")) : add(u.username))
                      }
                      disabled={busy === u.username || busy === asked?.id}
                      className={SOLID}
                      style={BRAND}
                    >
                      {asked || u.relationship === "incoming_request" ? (
                        "Accept"
                      ) : (
                        <>
                          <UserPlus size={15} aria-hidden />
                          Add
                        </>
                      )}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      ) : null}

      {nothing ? (
        <p className="mt-10 text-center text-sm text-muted">
          {term.length < 2 ? "Type one more letter to find readers." : `No one called “${text.trim()}”.`}
        </p>
      ) : null}

      {!term && requests?.outgoing.length ? (
        <Section title="Waiting for a reply" count={requests.outgoing.length}>
          <ul className={cn(CARD, "divide-y divide-border/70")}>
            {requests.outgoing.map((r) => (
              <li key={r.id} className="flex items-center gap-3 p-4">
                <Person user={r.user} note={`Sent ${when(r.createdAt)}`} />
                <button
                  type="button"
                  onClick={() => void answer(r.id, "cancel")}
                  disabled={busy === r.id}
                  className={QUIET}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

/** "just now", "3h ago", or "on Dec 4". */
function when(iso: string) {
  const short = ago(iso);
  if (short === "now") return "just now";
  return /^\d+[mhd]$/.test(short) ? `${short} ago` : `on ${short}`;
}

function Section({
  title,
  count,
  action,
  innerRef,
  children,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  innerRef?: React.Ref<HTMLElement>;
  children: ReactNode;
}) {
  return (
    <section ref={innerRef} className="mt-8">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h2 className="font-display text-[19px] font-bold leading-none">
          {title}
          {count ? <span className="ml-2 text-[15px] font-medium text-muted">{count}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Person({ user, note }: { user: UserLite; note: string }) {
  return (
    <Link href={`/profile/${user.username}`} className="flex min-w-0 flex-1 items-center gap-3">
      <ChatAvatar people={[user]} size={46} />
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold leading-tight">{user.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted">{note}</span>
      </span>
    </Link>
  );
}

function FriendCard({
  friend,
  busy,
  onMessage,
  onRemove,
}: {
  friend: Friend;
  busy: boolean;
  onMessage: () => void;
  onRemove: () => void;
}) {
  const { user, reading } = friend;
  return (
    <li className={cn(CARD, "flex min-w-0 flex-col p-4")}>
      <div className="flex items-center gap-1">
        <Person user={user} note={`@${user.username}`} />
        <FriendMenu user={user} busy={busy} onRemove={onRemove} />
      </div>

      {reading ? (
        <Link
          href={`/book/${reading.book.slug || reading.book.id}`}
          className="group/book mt-4 flex items-center gap-3"
        >
          {reading.book.thumbnail ? (
            <Image
              src={reading.book.thumbnail}
              alt=""
              width={44}
              height={66}
              className="h-[66px] w-[44px] shrink-0 rounded-md object-cover shadow-[var(--shadow-soft)]"
            />
          ) : (
            <span className="flex h-[66px] w-[44px] shrink-0 items-center justify-center rounded-md bg-pill text-muted">
              <BookOpen size={17} aria-hidden />
            </span>
          )}
          <span className="min-w-0">
            <span className="block text-[12px] text-muted">
              {reading.status === "read" ? "Finished" : "Wants to read"} · {ago(reading.at)}
            </span>
            <span className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug group-hover/book:underline">
              {reading.book.title}
            </span>
          </span>
        </Link>
      ) : null}

      <div className="mt-auto pt-4">
        <button type="button" onClick={onMessage} className={cn(QUIET, "w-full")}>
          <MessageCircle size={15} aria-hidden />
          Message
        </button>
      </div>
    </li>
  );
}

function FriendMenu({
  user,
  busy,
  onRemove,
}: {
  user: UserLite;
  busy: boolean;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key !== "Escape" : boxRef.current?.contains(e.target as Node))
        return;
      setOpen(false);
      setSure(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const item =
    "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-medium transition hover:bg-hover";

  return (
    <div ref={boxRef} className="relative -mr-1.5 shrink-0">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setSure(false);
        }}
        aria-label={`More about ${user.name}`}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:bg-hover hover:text-foreground"
      >
        {busy ? (
          <Loader2 size={17} aria-hidden className="animate-spin" />
        ) : (
          <MoreHorizontal size={18} aria-hidden />
        )}
      </button>
      {open ? (
        <div className="absolute right-0 top-[calc(100%+4px)] z-20 w-52 rounded-2xl border border-border bg-card p-1.5 shadow-[var(--shadow-pop)]">
          <Link href={`/profile/${user.username}`} className={item}>
            <UserRound size={16} aria-hidden className="text-muted" />
            View profile
          </Link>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!sure) return setSure(true);
              setOpen(false);
              onRemove();
            }}
            className={cn(item, "text-rose-600 dark:text-rose-300", sure && "font-bold")}
          >
            <UserMinus size={16} aria-hidden />
            {sure ? "Tap again to remove" : "Remove friend"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
