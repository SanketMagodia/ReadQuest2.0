import { Types } from "mongoose";
import connectDB from "@/lib/db";
import Notification from "@/models/Notification";
import User from "@/models/User";

type ID = string | Types.ObjectId;

function toId(v: ID): Types.ObjectId {
  return v instanceof Types.ObjectId ? v : new Types.ObjectId(v);
}

function eq(a: ID, b: ID): boolean {
  return toId(a).equals(toId(b));
}

function trim(text: string, max = 140): string {
  const s = text.replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/** Pulls a recipient's `isBot` flag without leaking the rest. */
async function isBotRecipient(recipientId: ID): Promise<boolean> {
  const u = await User.findById(recipientId).select("isBot").lean();
  return !!(u as { isBot?: boolean } | null)?.isBot;
}

type CreateOpts = {
  recipient: ID;
  actor?: ID;
  type: string;
  link: string;
  message: string;
  preview?: string;
  book?: ID;
};

/**
 * Create one notification, skipping self-actions and bot recipients.
 * Idempotent-ish: if we already wrote the same (recipient, actor, type, link)
 * in the last 5 minutes we just bump its `createdAt` and clear `read` so it
 * resurfaces, which is what users actually want — no spam from rapid toggles.
 */
export async function createNotification(opts: CreateOpts): Promise<void> {
  try {
    if (opts.actor && eq(opts.recipient, opts.actor)) return;
    await connectDB();
    if (await isBotRecipient(opts.recipient)) return;

    const fiveMinAgo = new Date(Date.now() - 5 * 60_000);
    const existing = await Notification.findOne({
      recipient: toId(opts.recipient),
      actor: opts.actor ? toId(opts.actor) : null,
      type: opts.type,
      link: opts.link,
      createdAt: { $gte: fiveMinAgo },
    });

    if (existing) {
      existing.read = false;
      existing.message = opts.message;
      existing.preview = opts.preview ?? existing.preview;
      existing.createdAt = new Date();
      await existing.save();
      return;
    }

    await Notification.create({
      recipient: toId(opts.recipient),
      actor: opts.actor ? toId(opts.actor) : undefined,
      type: opts.type,
      link: opts.link,
      message: opts.message,
      preview: opts.preview ?? "",
      book: opts.book ? toId(opts.book) : undefined,
    });
  } catch (err) {
    // Notifications are never critical — log and move on so the request
    // that triggered them still succeeds.
    console.warn("[notifications] create failed", err);
  }
}

/**
 * Fan out a single event to many recipients in one insertMany. Kept for
 * broadcast-shaped events where one action notifies a whole audience.
 */
export async function fanOutNotification(opts: {
  recipients: ID[];
  actor?: ID;
  type: string;
  link: string;
  message: string;
  preview?: string;
  book?: ID;
}): Promise<void> {
  try {
    if (!opts.recipients.length) return;
    await connectDB();
    const actor = opts.actor ? toId(opts.actor) : undefined;

    // Strip out actor + dupes.
    const unique = Array.from(
      new Set(
        opts.recipients.map((r) => toId(r).toString())
      )
    )
      .map((s) => new Types.ObjectId(s))
      .filter((id) => !actor || !id.equals(actor));

    if (!unique.length) return;

    // Drop bot recipients.
    const bots = await User.find({
      _id: { $in: unique },
      isBot: true,
    })
      .select("_id")
      .lean();
    const botSet = new Set(
      bots.map((b) => (b as { _id: Types.ObjectId })._id.toString())
    );
    const finalRecipients = unique.filter(
      (id) => !botSet.has(id.toString())
    );
    if (!finalRecipients.length) return;

    const now = new Date();
    const docs = finalRecipients.map((recipient) => ({
      recipient,
      actor,
      type: opts.type,
      link: opts.link,
      message: opts.message,
      preview: opts.preview ?? "",
      book: opts.book ? toId(opts.book) : undefined,
      read: false,
      createdAt: now,
      updatedAt: now,
    }));

    await Notification.insertMany(docs, { ordered: false }).catch((err) => {
      // ordered:false continues past individual errors (e.g. validation).
      console.warn("[notifications] fanOut partial failure", err);
    });
  } catch (err) {
    console.warn("[notifications] fanOut failed", err);
  }
}

// ─── high-level helpers used by the trigger sites ──────────────────────────

export async function notifyFriendRequest(args: {
  recipientId: ID;
  actorId: ID;
  actorName: string;
  actorUsername: string;
}) {
  return createNotification({
    recipient: args.recipientId,
    actor: args.actorId,
    type: "friend_request",
    link: "/friends?tab=requests",
    message: `${args.actorName} sent you a friend request`,
    preview: `@${args.actorUsername}`,
  });
}

export async function notifyFriendAccepted(args: {
  recipientId: ID;
  actorId: ID;
  actorName: string;
  actorUsername: string;
}) {
  return createNotification({
    recipient: args.recipientId,
    actor: args.actorId,
    type: "friend_accept",
    link: `/profile/${args.actorUsername}`,
    message: `${args.actorName} accepted your friend request`,
    preview: `@${args.actorUsername}`,
  });
}

export async function notifyDirectMessage(args: {
  recipientId: ID;
  actorId: ID;
  actorName: string;
  actorUsername: string;
  conversationId: ID;
  preview: string;
}) {
  return createNotification({
    recipient: args.recipientId,
    actor: args.actorId,
    type: "dm_message",
    link: `/friends?dm=${args.actorUsername}`,
    message: `${args.actorName} sent you a message`,
    preview: trim(args.preview),
  });
}

/** Group messages only raise the chat badge; being added is worth a notice. */
export async function notifyAddedToGroup(args: {
  recipientId: ID;
  actorId: ID;
  actorName: string;
  groupName: string;
  conversationId: ID;
}) {
  return createNotification({
    recipient: args.recipientId,
    actor: args.actorId,
    type: "group_added",
    link: `/friends?chat=${args.conversationId}`,
    message: args.groupName
      ? `${args.actorName} added you to the group “${args.groupName}”`
      : `${args.actorName} added you to a group chat`,
  });
}
