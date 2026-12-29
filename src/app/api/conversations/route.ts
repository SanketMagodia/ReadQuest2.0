import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/session";
import connectDB from "@/lib/db";
import Conversation from "@/models/Conversation";
import {
  describeChat,
  firstName,
  loadPeople,
  unreadForUser,
  type InboxRow,
} from "@/lib/dm";

/**
 * Inbox — chats with at least one message, newest first. `?groups=1` keeps it
 * to group chats, for the Friends page.
 */
export async function GET(req: Request) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const me = new Types.ObjectId(session.user.id);
  const groupsOnly = new URL(req.url).searchParams.get("groups") === "1";

  const rows = await Conversation.find({
    participants: me,
    lastMessageAt: { $exists: true, $ne: null },
    ...(groupsOnly ? { isGroup: true } : {}),
  })
    .sort({ lastMessageAt: -1 })
    .limit(50)
    .lean<
      {
        _id: Types.ObjectId;
        participants: Types.ObjectId[];
        isGroup?: boolean;
        name?: string;
        owner?: Types.ObjectId;
        lastMessageAt?: Date;
        lastPreview?: string;
        lastSender?: Types.ObjectId | null;
        unread?: Record<string, number>;
      }[]
    >();

  const people = await loadPeople(rows.flatMap((r) => r.participants));

  let totalUnread = 0;
  const conversations = rows.map<InboxRow>((r) => {
    const chat = describeChat(r, people, me);
    const unread = unreadForUser(r, me);
    totalUnread += unread;
    const sender = r.lastSender ? people.get(r.lastSender.toString()) : undefined;
    return {
      ...chat,
      // A row only draws two faces, and photos are heavy.
      people: chat.people.slice(0, 2),
      lastPreview: r.lastPreview ?? "",
      lastMessageAt: r.lastMessageAt?.toISOString() ?? null,
      unread,
      fromMe: r.lastSender?.equals(me) ?? false,
      lastSenderName: sender ? firstName(sender.name) : "",
    };
  });

  return NextResponse.json({ conversations, unread: totalUnread });
}
