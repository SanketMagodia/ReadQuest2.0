import { Types } from "mongoose";
import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import User from "@/models/User";
import { getFollowCounts } from "@/lib/follows";

export async function GET(
  _: Request,
  ctx: { params: Promise<{ username: string }> }
) {
  try {
    const { username } = await ctx.params;
    const handle = username?.trim().toLowerCase();
    if (!handle) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await connectDB();
    const user = await User.findOne({ username: handle }).lean();

    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const userId = (user._id as Types.ObjectId).toString();
    const follows = await getFollowCounts(userId);

    return NextResponse.json({
      user: {
        id: userId,
        username: user.username,
        name: user.name,
        image: user.image,
        bio: user.bio,
        mood: (user as { mood?: string }).mood ?? "",
        followerCount: follows.followers,
        followingCount: follows.following,
        createdAt: (user as { createdAt?: Date }).createdAt,
      },
    });
  } catch (err) {
    console.error("[GET /api/users/[username]]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
