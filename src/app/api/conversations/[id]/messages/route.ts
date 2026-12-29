import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/session";
import Message from "@/models/Message";
import {
  describeChat,
  loadConversationForViewer,
  loadPeople,
  otherParticipantId,
  postMessage,
  trimPreview,
  type ChatLine,
} from "@/lib/dm";
import { dmMessageSchema } from "@/lib/validators";
import { notifyDirectMessage } from "@/lib/notifications";

const PAGE = 40;
/** Re-sent on each check, so a line saved out of order is never skipped. */
const OVERLAP_MS = 5_000;

type Row = {
  _id: Types.ObjectId;
  sender: Types.ObjectId;
  content: string;
  createdAt: Date;
  kind?: "text" | "system";
};

function toLine(m: Row, me: string): ChatLine {
  return {
    id: m._id.toString(),
    content: m.content,
    createdAt: m.createdAt.toISOString(),
    fromMe: m.sender.equals(me),
    kind: m.kind ?? "text",
    senderId: m.sender.toString(),
  };
}

/**
 * The latest page of a chat, or the one before `cursor`. `?since=<time>` is the
 * light check an open chat keeps making: only the new lines, nothing else.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const me = session.user.id;

  const { id } = await params;
  const conv = await loadConversationForViewer(id, me);
  if (!conv) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const url = new URL(req.url);
  const since = Date.parse(url.searchParams.get("since") ?? "");
  if (Number.isFinite(since)) {
    const fresh = await Message.find({
      conversation: conv._id,
      createdAt: { $gt: new Date(since - OVERLAP_MS) },
    })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean<Row[]>();
    return NextResponse.json({ messages: fresh.map((m) => toLine(m, me)) });
  }

  const filter: Record<string, unknown> = { conversation: conv._id };
  const cursor = url.searchParams.get("cursor");
  if (cursor && Types.ObjectId.isValid(cursor)) {
    filter._id = { $lt: new Types.ObjectId(cursor) };
  }
  const rows = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(PAGE + 1)
    .lean<Row[]>();
  const slice = rows.slice(0, PAGE);

  // People who have left still have a name above what they wrote.
  const people = await loadPeople([...conv.participants, ...slice.map((m) => m.sender)]);
  const chat = describeChat(conv, people, me);
  const here = new Set([me, ...chat.people.map((p) => p.id)]);

  return NextResponse.json({
    chat,
    former: [...people.values()].filter((p) => !here.has(p.id)),
    messages: slice.reverse().map((m) => toLine(m, me)),
    nextCursor: rows.length > PAGE ? slice[0]._id.toString() : null,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const me = session.user.id;

  const { id } = await params;
  const conv = await loadConversationForViewer(id, me);
  if (!conv) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = dmMessageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message" },
      { status: 400 }
    );
  }

  const msg = await postMessage(conv, me, parsed.data.content);

  if (!conv.isGroup) {
    void notifyDirectMessage({
      recipientId: otherParticipantId(conv, me),
      actorId: me,
      actorName: session.user.name || session.user.username || "Someone",
      actorUsername: session.user.username,
      conversationId: conv._id,
      preview: trimPreview(parsed.data.content),
    });
  }

  return NextResponse.json({ message: toLine(msg, me) });
}
