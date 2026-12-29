import { Types } from "mongoose";
import { isAdminUsername } from "@/lib/admin";
import { humanUserFilter } from "@/lib/human-users";
import { spamReasons } from "@/lib/spam-account";
import User from "@/models/User";

export type SuspiciousAccount = {
  _id: Types.ObjectId;
  username: string;
  name?: string;
  email?: string;
  createdAt: Date;
  reasons: string[];
};

/**
 * Accounts that look bot-made, newest first. Admins never count, nor does
 * anyone who signed in with Google, since Google has already checked them.
 */
export async function findSuspiciousAccounts(
  ids?: string[]
): Promise<SuspiciousAccount[]> {
  const rows = await User.find({
    ...humanUserFilter(),
    ...(ids ? { _id: { $in: ids.map((id) => new Types.ObjectId(id)) } } : {}),
    role: { $ne: "admin" },
    googleId: { $exists: false },
  })
    .sort({ _id: -1 })
    .select("username name email createdAt")
    .lean<Omit<SuspiciousAccount, "reasons">[]>();

  return rows
    .filter((u) => !isAdminUsername(u.username))
    .map((u) => ({ ...u, reasons: spamReasons(u) }))
    .filter((u) => u.reasons.length > 0);
}
