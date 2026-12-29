"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, Loader2, Send, X } from "lucide-react";
import { ChatAvatar } from "@/components/dm/ChatAvatar";
import { GroupInfoPanel, PANEL_ICON } from "@/components/dm/GroupPanels";
import type { ChatInfo, ChatLine, ChatPerson } from "@/lib/dm";
import { cn } from "@/lib/utils";

/** How often an open chat looks for new lines. */
const CHECK_MS = 4_000;
/** Lines closer together than this read as one burst. */
const BURST_MS = 5 * 60_000;
/** A longer silence than this gets a time stamp above what follows. */
const QUIET_MS = 60 * 60_000;

type Page = {
  chat: ChatInfo;
  former: ChatPerson[];
  messages: ChatLine[];
  nextCursor: string | null;
};

function merge(current: ChatLine[], incoming: ChatLine[]) {
  const known = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !known.has(m.id));
  if (!fresh.length) return current;
  return [...current, ...fresh].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function stamp(iso: string) {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (at.toDateString() === new Date().toDateString()) return time;
  const day = at.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return `${day}, ${time}`;
}

/** One open chat, with a friend or a group. Mount it with the chat's id as key. */
export function ChatThread({
  id,
  me,
  friends,
  onBack,
  onClose,
  onActivity,
}: {
  id: string;
  me: ChatPerson;
  friends: ChatPerson[];
  onBack: () => void;
  onClose: () => void;
  /** Something was read, sent or changed here. */
  onActivity: () => void;
}) {
  const [chat, setChat] = useState<ChatInfo | null>(null);
  const [former, setFormer] = useState<ChatPerson[]>([]);
  const [messages, setMessages] = useState<ChatLine[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showInfo, setShowInfo] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  /** Follow new lines only while the reader is at the bottom. */
  const stick = useRef(true);
  /** Height before earlier lines were added above, to hold the view still. */
  const heldHeight = useRef<number | null>(null);
  const latest = useRef<ChatLine[]>([]);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);

  const url = `/api/conversations/${id}`;

  const markRead = useCallback(async () => {
    await fetch(`${url}/read`, { method: "POST" }).catch(() => null);
    onActivity();
  }, [url, onActivity]);

  const load = useCallback(async () => {
    const res = await fetch(`${url}/messages`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setError(res?.status === 404 ? "You're no longer in this chat." : "Couldn't load this chat.");
      return;
    }
    const page = (await res.json()) as Page;
    setError(null);
    setChat(page.chat);
    setFormer(page.former);
    // Keeps any earlier lines already scrolled in.
    if (!latest.current.length) setNextCursor(page.nextCursor);
    setMessages((prev) => merge(prev, page.messages));
    void markRead();
  }, [url, markRead]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    let busy = false;
    const check = async () => {
      if (busy || document.hidden) return;
      const last = latest.current.at(-1);
      if (!last) return;
      busy = true;
      try {
        const res = await fetch(`${url}/messages?since=${encodeURIComponent(last.createdAt)}`, {
          cache: "no-store",
        });
        if (res.status === 404) {
          setError("You're no longer in this chat.");
          setChat(null);
          return;
        }
        if (!res.ok) return;
        const known = new Set(latest.current.map((m) => m.id));
        const { messages: incoming } = (await res.json()) as { messages: ChatLine[] };
        const fresh = incoming.filter((m) => !known.has(m.id));
        if (!fresh.length) return;
        // A system line means the name or the people changed, so reload it all.
        if (fresh.some((m) => m.kind === "system")) return void load();
        setMessages((prev) => merge(prev, fresh));
        if (fresh.some((m) => !m.fromMe)) void markRead();
      } catch {
        /* Offline; the next check picks it up. */
      } finally {
        busy = false;
      }
    };
    const timer = window.setInterval(() => void check(), CHECK_MS);
    return () => window.clearInterval(timer);
  }, [url, load, markRead]);

  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    if (heldHeight.current !== null) {
      box.scrollTop += box.scrollHeight - heldHeight.current;
      heldHeight.current = null;
    } else if (stick.current) {
      box.scrollTop = box.scrollHeight;
    }
  }, [messages, showInfo]);

  async function loadEarlier() {
    if (!nextCursor || loadingEarlier) return;
    setLoadingEarlier(true);
    const res = await fetch(`${url}/messages?cursor=${nextCursor}`, { cache: "no-store" }).catch(
      () => null
    );
    setLoadingEarlier(false);
    if (!res?.ok) return;
    const page = (await res.json()) as Page;
    heldHeight.current = scrollRef.current?.scrollHeight ?? null;
    setNextCursor(page.nextCursor);
    setFormer((prev) => [
      ...prev,
      ...page.former.filter((p) => !prev.some((known) => known.id === p.id)),
    ]);
    setMessages((prev) => merge(prev, page.messages));
  }

  async function sendDraft() {
    const text = draft.trim();
    if (!text || sending || !chat) return;
    setSending(true);
    setError(null);
    setDraft("");
    stick.current = true;
    try {
      const res = await fetch(`${url}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      if (!res.ok) throw new Error();
      const { message } = (await res.json()) as { message: ChatLine };
      setMessages((prev) => merge(prev, [message]));
      onActivity();
    } catch {
      setError("That didn't send. Try again.");
      // Unless they've already begun another.
      setDraft((now) => now || text);
    } finally {
      setSending(false);
    }
  }

  if (showInfo && chat) {
    return (
      <GroupInfoPanel
        key={chat.name}
        chat={chat}
        me={me}
        friends={friends}
        onBack={() => setShowInfo(false)}
        onClose={onClose}
        onChanged={() => void load()}
        onLeft={() => {
          onActivity();
          onBack();
        }}
      />
    );
  }

  const byId = new Map([...former, ...(chat?.people ?? [])].map((p) => [p.id, p]));
  const other = chat && !chat.isGroup ? chat.people[0] : undefined;
  const heading = chat ? (
    <>
      <ChatAvatar people={chat.people} isGroup={chat.isGroup} size={38} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14.5px] font-bold leading-tight">{chat.title}</span>
        <span className="block truncate text-[12px] text-muted">
          {chat.isGroup
            ? `${chat.memberCount} ${chat.memberCount === 1 ? "person" : "people"}`
            : other
              ? `@${other.username}`
              : ""}
        </span>
      </span>
    </>
  ) : null;
  const headingClass =
    "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1.5 py-1 text-left outline-none transition hover:bg-hover focus-visible:ring-2 focus-visible:ring-[var(--ring)]";

  return (
    <>
      <header className="flex shrink-0 items-center gap-1 border-b border-border/70 px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Back to messages" className={PANEL_ICON}>
          <ArrowLeft size={18} aria-hidden />
        </button>
        {chat?.isGroup ? (
          <button
            type="button"
            onClick={() => setShowInfo(true)}
            aria-label={`${chat.title}: group details`}
            className={headingClass}
          >
            {heading}
            <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
          </button>
        ) : other ? (
          <Link href={`/profile/${other.username}`} onClick={onClose} className={headingClass}>
            {heading}
          </Link>
        ) : (
          <span className="flex-1" />
        )}
        <button type="button" onClick={onClose} aria-label="Close" className={PANEL_ICON}>
          <X size={18} aria-hidden />
        </button>
      </header>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const box = e.currentTarget;
          stick.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
      >
        {!chat ? (
          <div className="flex h-full items-center justify-center text-center text-[13px] text-muted">
            {error ?? <Loader2 className="animate-spin" size={20} aria-label="Loading" />}
          </div>
        ) : (
          <>
            {nextCursor ? (
              <div className="pb-2 text-center">
                <button
                  type="button"
                  onClick={() => void loadEarlier()}
                  disabled={loadingEarlier}
                  className="rounded-full px-3 py-1.5 text-[12px] font-semibold text-muted transition hover:bg-hover hover:text-foreground"
                >
                  {loadingEarlier ? "Loading…" : "Earlier messages"}
                </button>
              </div>
            ) : null}
            {messages.length ? null : (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <ChatAvatar people={chat.people} isGroup={chat.isGroup} size={68} />
                <p className="mt-3 text-[15px] font-bold">{chat.title}</p>
                <p className="text-[13px] text-muted">Say hello.</p>
              </div>
            )}
            {messages.map((m, i) => {
              const before = messages[i - 1];
              const after = messages[i + 1];
              const gap = before ? Date.parse(m.createdAt) - Date.parse(before.createdAt) : Infinity;
              const joins = (a?: ChatLine, b?: ChatLine) =>
                Boolean(
                  a && b &&
                    a.kind === "text" &&
                    b.kind === "text" &&
                    a.senderId === b.senderId &&
                    Date.parse(b.createdAt) - Date.parse(a.createdAt) < BURST_MS
                );
              const first = !joins(before, m);
              const last = !joins(m, after);
              const sender = byId.get(m.senderId);
              return (
                <Fragment key={m.id}>
                  {gap > QUIET_MS ? (
                    <p className="pb-2 pt-4 text-center text-[11px] font-medium text-muted">
                      {stamp(m.createdAt)}
                    </p>
                  ) : null}
                  {m.kind === "system" ? (
                    <p className="px-6 py-1.5 text-center text-[12px] text-muted">{m.content}</p>
                  ) : (
                    <div
                      className={cn(
                        "flex items-end gap-2",
                        m.fromMe && "justify-end",
                        first ? "mt-2.5" : "mt-0.5"
                      )}
                    >
                      {m.fromMe || !chat.isGroup ? null : last ? (
                        <ChatAvatar
                          people={[sender ?? { name: "?", username: "unknown" }]}
                          size={26}
                        />
                      ) : (
                        <span aria-hidden className="w-[26px] shrink-0" />
                      )}
                      <div className="min-w-0 max-w-[78%]">
                        {chat.isGroup && !m.fromMe && first ? (
                          <p className="mb-0.5 truncate pl-3 text-[11.5px] text-muted">
                            {sender?.name ?? "Someone"}
                          </p>
                        ) : null}
                        <p
                          title={stamp(m.createdAt)}
                          className={cn(
                            "w-fit max-w-full whitespace-pre-wrap break-words rounded-[20px] px-3.5 py-2 text-[14px] leading-snug",
                            m.fromMe ? "ml-auto text-white" : "bg-pill text-foreground",
                            m.fromMe && !first && "rounded-tr-md",
                            m.fromMe && !last && "rounded-br-md",
                            !m.fromMe && !first && "rounded-tl-md",
                            !m.fromMe && !last && "rounded-bl-md"
                          )}
                          style={m.fromMe ? { background: "var(--gradient-brand)" } : undefined}
                        >
                          {m.content}
                        </p>
                      </div>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </>
        )}
      </div>

      {chat ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendDraft();
          }}
          className="shrink-0 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-1 layout-wide:pb-3"
        >
          {error ? (
            <p role="alert" className="pb-1.5 text-center text-[12px] font-medium text-rose-600 dark:text-rose-300">
              {error}
            </p>
          ) : null}
          <div className="flex items-end gap-1 rounded-[24px] border border-border bg-card py-1 pl-4 pr-1 focus-within:border-[var(--brand-1)]">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // `isComposing`: Enter is also how some keyboards confirm a word.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                e.preventDefault();
                void sendDraft();
              }}
              rows={1}
              maxLength={1500}
              placeholder="Message…"
              aria-label="Message"
              className="max-h-28 min-h-9 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-base leading-6 outline-none [field-sizing:content] placeholder:text-muted layout-wide:text-[14px]"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition disabled:opacity-35"
              style={{ background: "var(--gradient-brand)" }}
            >
              {sending ? (
                <Loader2 size={16} aria-hidden className="animate-spin" />
              ) : (
                <Send size={16} aria-hidden />
              )}
            </button>
          </div>
        </form>
      ) : null}
    </>
  );
}
