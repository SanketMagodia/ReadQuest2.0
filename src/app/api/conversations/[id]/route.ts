import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { getAppSession } from "@/lib/session";
import User from "@/models/User";
import Conversation, { MAX_GROUP_SIZE } from "@/models/Conversation";
import {
  friendsByUsername,
  leaveGroup,
  listNames,
  loadConversationForViewer,
  postMessage,
} from "@/lib/dm";
import { groupUpdateSchema } from "@/lib/validators";
import { notifyAddedToGroup } from "@/lib/notifications";

type Ctx = { params: Promise<{ id: string }> };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

/**
 * Change a group: `{ name }`, `{ add: usernames }` or `{ remove: username }`.
 * Any member can rename it or bring in their own friends; only the owner can
 * remove someone.
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const session = await getAppSession();
  if (!session?.user?.id) return fail("Unauthorized", 401);
  const me = session.user.id;

  const group = await loadConversationForViewer((await params).id, me);
  if (!group?.isGroup) return fail("Not found", 404);

  const parsed = groupUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Invalid change", 400);
  const change = parsed.data;
  const actorName = session.user.name || session.user.username || "Someone";

  if ("name" in change) {
    if (change.name === (group.name ?? "")) return NextResponse.json({ ok: true });
    await Conversation.updateOne({ _id: group._id }, { $set: { name: change.name } });
    await postMessage(
      group,
      me,
      change.name
        ? `${actorName} named the group “${change.name}”`
        : `${actorName} removed the group name`,
      "system"
    );
    return NextResponse.json({ ok: true });
  }

  if ("add" in change) {
    let friends;
    try {
      friends = await friendsByUsername(me, change.add);
    } catch (e) {
      if (e instanceof Error && e.message === "NOT_FRIENDS") {
        return fail("You can only add your friends", 403);
      }
      throw e;
    }
    const already = new Set(group.participants.map(String));
    const added = friends.filter((f) => !already.has(f._id.toString()));
    if (!added.length) return NextResponse.json({ ok: true });
    // Checked in the write itself, so two people adding at once can't overfill.
    const updated = await Conversation.findOneAndUpdate(
      {
        _id: group._id,
        [`participants.${MAX_GROUP_SIZE - added.length}`]: { $exists: false },
      },
      { $addToSet: { participants: { $each: added.map((f) => f._id) } } },
      { returnDocument: "after" }
    );
    if (!updated) return fail(`A group can have up to ${MAX_GROUP_SIZE} people`, 400);
    await postMessage(
      updated,
      me,
      `${actorName} added ${listNames(added.map((f) => f.name || f.username))}`,
      "system"
    );
    for (const friend of added) {
      void notifyAddedToGroup({
        recipientId: friend._id,
        actorId: me,
        actorName,
        groupName: group.name ?? "",
        conversationId: group._id,
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (!group.owner?.equals(me)) return fail("Only the group's owner can remove people", 403);
  const target = await User.findOne({ username: change.remove })
    .select("username name")
    .lean<{ _id: Types.ObjectId; username: string; name?: string } | null>();
  if (!target || target._id.equals(me)) return fail("Not found", 404);
  const left = await leaveGroup(group._id, target._id);
  if (left) {
    await postMessage(
      left,
      me,
      `${actorName} removed ${target.name || target.username}`,
      "system"
    );
  }
  return NextResponse.json({ ok: true });
}

/** Leave a group. */
export async function DELETE(_req: Request, { params }: Ctx) {
  const session = await getAppSession();
  if (!session?.user?.id) return fail("Unauthorized", 401);
  const me = session.user.id;

  const group = await loadConversationForViewer((await params).id, me);
  if (!group?.isGroup) return fail("Not found", 404);

  const left = await leaveGroup(group._id, me);
  if (left) {
    const actorName = session.user.name || session.user.username || "Someone";
    await postMessage(left, me, `${actorName} left`, "system");
  }
  return NextResponse.json({ ok: true });
}
