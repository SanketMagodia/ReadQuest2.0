import mongoose, { Schema, models, model, type InferSchemaType } from "mongoose";

/** The most people one group can hold, its maker included. */
export const MAX_GROUP_SIZE = 32;

/**
 * One row per chat: a friend pair, or a group.
 *
 * For a pair, `pairKey` is the sorted ObjectId tuple from `lib/friends.pairKey`
 * so lookups are deterministic regardless of who opened the thread first. A
 * group has no natural key, so it uses `group:<its own id>` to stay unique.
 */
const conversationSchema = new Schema(
  {
    pairKey: { type: String, required: true, unique: true, index: true },
    participants: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      required: true,
      validate: {
        validator(this: { isGroup?: boolean }, v: unknown[]) {
          if (!Array.isArray(v)) return false;
          return this.isGroup ? v.length >= 1 && v.length <= MAX_GROUP_SIZE : v.length === 2;
        },
        message: "Wrong number of people for this chat",
      },
    },
    isGroup: { type: Boolean, default: false },
    /** Groups only. Blank means it is titled with its members' names. */
    name: { type: String, default: "", maxlength: 60, trim: true },
    /** Groups only: who can remove people. Passed on when they leave. */
    owner: { type: Schema.Types.ObjectId, ref: "User" },
    lastMessageAt: { type: Date, index: true },
    lastPreview: { type: String, default: "", maxlength: 220, trim: true },
    lastSender: { type: Schema.Types.ObjectId, ref: "User" },
    /** Per-user unread counts — keys are user ObjectId strings. */
    unread: {
      type: Map,
      of: Number,
      default: () => new Map(),
    },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export type ConversationDoc = InferSchemaType<typeof conversationSchema> & {
  _id: mongoose.Types.ObjectId;
};

const ConversationModel =
  models.Conversation ?? model("Conversation", conversationSchema);

export default ConversationModel;
