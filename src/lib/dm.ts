import { Types } from "mongoose";
import connectDB from "@/lib/db";
import User from "@/models/User";
import Conversation from "@/models/Conversation";
import Message from "@/models/Message";
import {
  getFriendIds,
  getRelationship,
  pairKey,
  type RelationshipStatus,
} from "@/lib/friends";
import {
  ADMIN_DISPLAY_NAME,
  getAdminUsername,
  isAdminUsername,
} from "@/lib/admin";

type ID = string | Types.ObjectId;

function toId(v: ID): Types.ObjectId {
  return v instanceof Types.ObjectId ? v : new Types.ObjectId(v);
}

/** Sorted participant pair — same order `pairKey` expects. */
export function sortedParticipants(a: ID, b: ID): [Types.ObjectId, Types.ObjectId] {
  const x = toId(a);
  const y = toId(b);
  return x.toString() < y.toString() ? [x, y] : [y, x];
}

export function trimPreview(text: string, max = 180): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export async function requireFriendship(
  viewerId: ID,
  otherId: ID
): Promise<RelationshipStatus> {
  if (await canMessage(viewerId, otherId)) {
    const status = await getRelationship(viewerId, otherId);
    return status === "friends" ? status : "none";
  }
  const status = await getRelationship(viewerId, otherId);
  if (status !== "friends") {
    throw new Error("NOT_FRIENDS");
  }
  return status;
}

/** Friends, or the site admin account — always messageable when signed in. */
export async function canMessage(viewerId: ID, otherId: ID): Promise<boolean> {
  if (toId(viewerId).equals(toId(otherId))) return false;
  await connectDB();
  const other = await User.findById(otherId).select("username role").lean<{
    username: string;
    role?: string;
  } | null>();
  if (!other) return false;
  if (other.role === "admin" || isAdminUsername(other.username)) return true;
  return (await getRelationship(viewerId, otherId)) === "friends";
}

export async function resolveUserByUsername(username: string) {
  await connectDB();
  const u = await User.findOne({ username: username.toLowerCase() })
    .select("username name image bio")
    .lean<{
      _id: Types.ObjectId;
      username: string;
      name?: string;
      image?: string;
      bio?: string;
    } | null>();
  return u;
}

export async function getOrCreateConversation(viewerId: ID, otherId: ID) {
  await connectDB();
  const allowed = await canMessage(viewerId, otherId);
  if (!allowed) throw new Error("NOT_FRIENDS");

  const key = pairKey(viewerId, otherId);
  let conv = await Conversation.findOne({ pairKey: key });
  if (!conv) {
    const participants = sortedParticipants(viewerId, otherId);
    conv = await Conversation.create({
      pairKey: key,
      participants,
      unread: new Map(),
    });
  }
  return conv;
}

export async function loadConversationForViewer(
  conversationId: ID,
  viewerId: ID
) {
  if (!Types.ObjectId.isValid(conversationId)) return null;
  await connectDB();
  const conv = await Conversation.findById(conversationId);
  if (!conv) return null;
  const me = toId(viewerId);
  const isParticipant = conv.participants.some((p: Types.ObjectId) =>
    toId(p).equals(me)
  );
  if (!isParticipant) return null;
  return conv;
}

export function otherParticipantId(
  conv: { participants: Types.ObjectId[] },
  viewerId: ID
): Types.ObjectId {
  const me = toId(viewerId);
  const other = conv.participants.find((p) => !toId(p).equals(me));
  if (!other) throw new Error("INVALID_CONVERSATION");
  return toId(other);
}

type UnreadField = Map<string, number> | Record<string, number> | undefined;

export function unreadForUser(
  conv: { unread?: UnreadField },
  userId: ID
): number {
  const key = toId(userId).toString();
  const unread = conv.unread;
  if (!unread) return 0;
  if (unread instanceof Map) return unread.get(key) ?? 0;
  return unread[key] ?? 0;
}

export async function clearUnread(convId: ID, viewerId: ID) {
  await connectDB();
  await Conversation.updateOne(
    { _id: toId(convId) },
    { $set: { [`unread.${toId(viewerId)}`]: 0 } }
  );
}

/** Adds a line to a chat and marks it unread for everyone else in it. */
export async function postMessage(
  conv: { _id: Types.ObjectId; participants: Types.ObjectId[] },
  senderId: ID,
  content: string,
  kind: "text" | "system" = "text"
) {
  await connectDB();
  const sender = toId(senderId);
  const msg = await Message.create({ conversation: conv._id, sender, content, kind });
  const others = conv.participants.filter((p) => !toId(p).equals(sender));
  await Conversation.updateOne(
    { _id: conv._id },
    {
      $set: {
        lastMessageAt: msg.createdAt,
        lastPreview: trimPreview(content),
        // A system line already names whoever did it.
        lastSender: kind === "text" ? sender : null,
      },
      // Counted in the database, so two people writing at once both count.
      ...(others.length
        ? { $inc: Object.fromEntries(others.map((p) => [`unread.${p}`, 1])) }
        : {}),
    }
  );
  return msg;
}

// ── Groups ──────────────────────────────────────────────────────────────────

/** Looks people up by handle, refusing anyone who isn't the viewer's friend. */
export async function friendsByUsername(viewerId: ID, usernames: string[]) {
  await connectDB();
  const wanted = [...new Set(usernames.map((u) => u.toLowerCase()))];
  const [users, friendIds] = await Promise.all([
    User.find({ username: { $in: wanted } })
      .select("username name")
      .lean<{ _id: Types.ObjectId; username: string; name?: string }[]>(),
    getFriendIds(viewerId),
  ]);
  const friends = new Set(friendIds.map((id) => id.toString()));
  if (users.length !== wanted.length || users.some((u) => !friends.has(u._id.toString()))) {
    throw new Error("NOT_FRIENDS");
  }
  return users;
}

export async function createGroup(viewerId: ID, name: string, memberIds: Types.ObjectId[]) {
  await connectDB();
  const _id = new Types.ObjectId();
  const owner = toId(viewerId);
  return Conversation.create({
    _id,
    pairKey: `group:${_id}`,
    isGroup: true,
    name,
    owner,
    participants: [owner, ...memberIds],
    unread: new Map(),
  });
}

/**
 * Takes someone out of a group. The longest-standing member inherits it if the
 * owner goes, and an empty group is deleted. Returns what is left of it.
 */
export async function leaveGroup(convId: ID, userId: ID) {
  await connectDB();
  const user = toId(userId);
  const left = await Conversation.findOneAndUpdate(
    { _id: toId(convId), isGroup: true, participants: user },
    { $pull: { participants: user }, $unset: { [`unread.${user}`]: 1 } },
    { returnDocument: "after" }
  );
  if (!left) return null;
  if (!left.participants.length) {
    await Message.deleteMany({ conversation: left._id });
    await Conversation.deleteOne({ _id: left._id });
    return null;
  }
  if (left.owner?.equals(user)) {
    await Conversation.updateOne(
      { _id: left._id },
      { $set: { owner: left.participants[0] } }
    );
  }
  return left;
}

export type ChatPerson = ReturnType<typeof serializeUserLite>;

export type ChatInfo = {
  id: string;
  isGroup: boolean;
  /** The group's name, or who is in it; the other person's name for a pair. */
  title: string;
  /** The name as set, so an unnamed group's field can start empty. */
  name: string;
  ownerId: string | null;
  /** Everyone but the viewer. */
  people: ChatPerson[];
  memberCount: number;
};

export type ChatLine = {
  id: string;
  content: string;
  createdAt: string;
  fromMe: boolean;
  kind: "text" | "system";
  senderId: string;
};

export type InboxRow = ChatInfo & {
  lastPreview: string;
  lastMessageAt: string | null;
  unread: number;
  fromMe: boolean;
  /** First name of whoever wrote last, for a group's preview. */
  lastSenderName: string;
};

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

/** "Sam", "Sam and Alex", "Sam, Alex and 2 more". */
export function listNames(names: string[]) {
  if (names.length < 3) return names.join(" and ");
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export async function loadPeople(ids: Types.ObjectId[]) {
  const unique = [...new Set(ids.map(String))];
  if (!unique.length) return new Map<string, ChatPerson>();
  await connectDB();
  const users = await User.find({ _id: { $in: unique } })
    .select("username name image bio role")
    .lean<Parameters<typeof serializeUserLite>[0][]>();
  return new Map(users.map((u) => [u._id.toString(), serializeUserLite(u)]));
}

/** A chat as one of its members sees it. */
export function describeChat(
  conv: {
    _id: Types.ObjectId;
    participants: Types.ObjectId[];
    isGroup?: boolean | null;
    name?: string | null;
    owner?: Types.ObjectId | null;
  },
  people: Map<string, ChatPerson>,
  viewerId: ID
): ChatInfo {
  const me = toId(viewerId);
  const others = conv.participants
    .filter((p) => !toId(p).equals(me))
    .flatMap((p) => people.get(p.toString()) ?? []);
  const isGroup = Boolean(conv.isGroup);
  const name = conv.name ?? "";
  return {
    id: conv._id.toString(),
    isGroup,
    title: isGroup
      ? name || listNames(others.map((p) => firstName(p.name))) || "Just you"
      : (others[0]?.name ?? "Unknown"),
    name,
    ownerId: conv.owner?.toString() ?? null,
    people: others,
    memberCount: conv.participants.length,
  };
}

export function serializeUserLite(u: {
  _id: Types.ObjectId;
  username: string;
  name?: string;
  image?: string;
  bio?: string;
  role?: string;
}) {
  return {
    id: u._id.toString(),
    username: u.username,
    name: u.name || u.username,
    image: u.image ?? null,
    bio: u.bio ?? "",
    isAdmin: u.role === "admin" || isAdminUsername(u.username),
  };
}

/** Public admin contact card for chat UI. */
export async function getAdminContact() {
  await connectDB();
  const u = await User.findOne({ username: getAdminUsername() })
    .select("username name image bio role")
    .lean<{
      _id: Types.ObjectId;
      username: string;
      name?: string;
      image?: string;
      bio?: string;
      role?: string;
    } | null>();
  if (!u) return null;
  return {
    ...serializeUserLite(u),
    displayName: ADMIN_DISPLAY_NAME,
  };
}
