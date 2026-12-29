import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { purgeUser } from "@/lib/admin-purge-user";
import connectDB from "@/lib/db";
import { findSuspiciousAccounts } from "@/lib/suspicious-accounts";
import Memory from "@/models/Memory";
import Message from "@/models/Message";
import ReadList from "@/models/ReadList";

/** Each account takes a couple of dozen queries to erase. */
export const maxDuration = 60;

const deleteSchema = z.object({
  ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(20),
});

/** GET /api/admin/users/suspicious: accounts that look bot-made. */
export async function GET() {
  const gate = await requireAdmin();
  if (gate.response) return gate.response;

  await connectDB();
  const accounts = await findSuspiciousAccounts();
  const ids = accounts.map((u) => u._id);

  // Anything they've made is worth a second look before deleting.
  const [books, lines, messages] = await Promise.all([
    ReadList.distinct("user", { user: { $in: ids } }),
    Memory.distinct("user", { user: { $in: ids } }),
    Message.distinct("sender", { sender: { $in: ids } }),
  ]);
  const active = new Set(
    [...books, ...lines, ...messages].map((id: Types.ObjectId) => id.toString())
  );

  return NextResponse.json({
    accounts: accounts.map((u) => ({
      id: u._id.toString(),
      username: u.username,
      name: u.name || u.username,
      email: u.email ?? "",
      createdAt: u.createdAt.toISOString(),
      reasons: u.reasons,
      active: active.has(u._id.toString()),
    })),
  });
}

/**
 * DELETE /api/admin/users/suspicious with { ids }, up to 20 at a time.
 *
 * Every id is checked again here, so this can only ever remove accounts that
 * look bot-made. Anyone else has to go through /api/admin/users/:id.
 */
export async function DELETE(req: Request) {
  const gate = await requireAdmin();
  if (gate.response) return gate.response;

  const parsed = deleteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  await connectDB();
  const accounts = await findSuspiciousAccounts(parsed.data.ids);
  const deleted: string[] = [];
  for (const account of accounts) {
    const id = account._id.toString();
    try {
      await purgeUser(id);
      deleted.push(id);
    } catch (e) {
      console.error("[admin] could not delete account", id, e);
    }
  }
  return NextResponse.json({ deleted });
}
