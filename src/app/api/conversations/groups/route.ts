import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/session";
import { createGroup, friendsByUsername, postMessage } from "@/lib/dm";
import { groupCreateSchema } from "@/lib/validators";
import { notifyAddedToGroup } from "@/lib/notifications";

/** Start a group chat with some of your friends. */
export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = groupCreateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid group" },
      { status: 400 }
    );
  }

  const me = session.user.id;
  let friends;
  try {
    friends = await friendsByUsername(me, parsed.data.members);
  } catch (e) {
    if (e instanceof Error && e.message === "NOT_FRIENDS") {
      return NextResponse.json({ error: "You can only add your friends" }, { status: 403 });
    }
    throw e;
  }
  // The same friend sent twice still counts once.
  if (friends.length < 2) {
    return NextResponse.json({ error: "Pick at least 2 friends" }, { status: 400 });
  }

  const group = await createGroup(me, parsed.data.name, friends.map((f) => f._id));
  const actorName = session.user.name || session.user.username || "Someone";
  await postMessage(group, me, `${actorName} started the group`, "system");

  for (const friend of friends) {
    void notifyAddedToGroup({
      recipientId: friend._id,
      actorId: me,
      actorName,
      groupName: parsed.data.name,
      conversationId: group._id,
    });
  }

  return NextResponse.json({ conversationId: group._id.toString() }, { status: 201 });
}
