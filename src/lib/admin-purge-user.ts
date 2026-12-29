import mongoose, { Types } from "mongoose";
import Book from "@/models/Book";
import BookFollow from "@/models/BookFollow";
import BookSummary from "@/models/BookSummary";
import Conversation from "@/models/Conversation";
import DailyBookPick from "@/models/DailyBookPick";
import Friendship from "@/models/Friendship";
import Memory from "@/models/Memory";
import Message from "@/models/Message";
import Notification from "@/models/Notification";
import ReadList from "@/models/ReadList";
import ReelImpression from "@/models/ReelImpression";
import User from "@/models/User";
import UserBookSummary from "@/models/UserBookSummary";
import UserFollow from "@/models/UserFollow";
import UserRecommendation from "@/models/UserRecommendation";
import UserStreak from "@/models/UserStreak";
import { leaveGroup } from "@/lib/dm";

export type PurgeCounts = Record<string, number>;

function n(result: { deletedCount?: number } | null | undefined) {
  return result?.deletedCount ?? 0;
}

/**
 * Reading clubs are gone from the app but their rows are still stored, so an
 * erased account has to be erased there too. Drop this with those collections.
 */
async function purgeOldClubRows(uid: Types.ObjectId) {
  const rows = (name: string) => mongoose.connection.collection(name);
  const owned = await rows("clubs").find({ owner: uid }).project({ _id: 1 }).toArray();
  const club = { $in: owned.map((c) => c._id) };
  const results = await Promise.all([
    rows("clubmessages").deleteMany({ $or: [{ sender: uid }, { club }] }),
    rows("clubmemberships").deleteMany({ $or: [{ user: uid }, { club }] }),
    rows("clubshelfentries").deleteMany({ club }),
    rows("clubs").deleteMany({ owner: uid }),
  ]);
  return results.reduce((sum, r) => sum + n(r), 0);
}

/**
 * Erase a reader and everything they left in the product.
 *
 * Shared catalog rows stay: books they imported keep their metadata, and
 * community gists they triggered keep the text (we only drop the `generatedBy`
 * pointer). Group chats they were in carry on without them or their messages.
 */
export async function purgeUser(userId: string): Promise<PurgeCounts> {
  const uid = new Types.ObjectId(userId);

  const [pairs, groups] = await Promise.all([
    Conversation.find({ participants: uid, isGroup: { $ne: true } }).select("_id").lean(),
    Conversation.find({ participants: uid, isGroup: true }).select("_id").lean(),
  ]);
  const conversationIds = pairs.map((c) => c._id);
  // Other people's group chats outlive the account; only a pair goes with it.
  for (const group of groups) await leaveGroup(group._id, uid);

  const [
    memories,
    shelves,
    streaks,
    personalSummaries,
    recommendations,
    quests,
    bookFollows,
    impressions,
    notifications,
    follows,
    friendships,
    dmMessages,
    conversationsDeleted,
    oldClubRows,
    userDeleted,
  ] = await Promise.all([
    Memory.deleteMany({ user: uid }),
    ReadList.deleteMany({ user: uid }),
    UserStreak.deleteMany({ user: uid }),
    UserBookSummary.deleteMany({ user: uid }),
    UserRecommendation.deleteMany({ user: uid }),
    DailyBookPick.deleteMany({ user: uid }),
    BookFollow.deleteMany({ user: uid }),
    ReelImpression.deleteMany({ user: uid }),
    Notification.deleteMany({ $or: [{ recipient: uid }, { actor: uid }] }),
    UserFollow.deleteMany({ $or: [{ follower: uid }, { following: uid }] }),
    Friendship.deleteMany({ $or: [{ requester: uid }, { recipient: uid }] }),
    Message.deleteMany({
      $or: [{ conversation: { $in: conversationIds } }, { sender: uid }],
    }),
    Conversation.deleteMany({ _id: { $in: conversationIds } }),
    purgeOldClubRows(uid),
    User.deleteOne({ _id: uid }),
  ]);

  await Promise.all([
    Book.updateMany({ addedBy: uid }, { $unset: { addedBy: 1 } }),
    BookSummary.updateMany({ generatedBy: uid }, { $unset: { generatedBy: 1 } }),
  ]);

  return {
    user: n(userDeleted),
    memories: n(memories),
    shelves: n(shelves),
    streaks: n(streaks),
    personalSummaries: n(personalSummaries),
    recommendations: n(recommendations),
    quests: n(quests),
    bookFollows: n(bookFollows),
    impressions: n(impressions),
    notifications: n(notifications),
    follows: n(follows),
    friendships: n(friendships),
    oldClubRows,
    messages: n(dmMessages),
    conversations: n(conversationsDeleted),
  };
}
