import { Types } from "mongoose";
import { NextResponse } from "next/server";
import { getAppSession } from "@/lib/session";
import connectDB from "@/lib/db";
import Memory from "@/models/Memory";
import Book from "@/models/Book";
import { memoryCreateSchema } from "@/lib/validators";
import { serializeMemory } from "@/lib/memories";

const PAGE_SIZE = 20;
const BOOK_FIELDS = "title authors thumbnail slug";

/** One search word as a pattern. Typed quotes match the curly ones in books. */
function wordPattern(word: string) {
  const safe = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(safe.replace(/['’‘]/g, "['’‘]").replace(/["“”]/g, '["“”]'), "i");
}

/** Every word has to turn up somewhere: the line, the note, or the book. */
async function searchFilter(user: Types.ObjectId, q: string) {
  const words = q.slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 8).map(wordPattern);
  if (!words.length) return {};
  const mine = await Memory.distinct("book", { user, book: { $ne: null } });
  const books = await Book.find({ _id: { $in: mine } }, "title authors").lean();
  return {
    $and: words.map((rx) => ({
      $or: [
        { quote: rx },
        { note: rx },
        {
          book: {
            $in: books
              .filter((b) => rx.test(b.title) || rx.test(b.authors ?? ""))
              .map((b) => b._id),
          },
        },
      ],
    })),
  };
}

/** The books a reader has kept something from, fullest first. */
async function keptBooks(user: Types.ObjectId) {
  const rows = await Memory.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { user, book: { $ne: null } } },
    { $group: { _id: "$book", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const books = await Book.find({ _id: { $in: rows.map((r) => r._id) } }, "title").lean();
  const titles = new Map(books.map((b) => [b._id.toString(), b.title]));
  return rows.flatMap((r) => {
    const id = r._id.toString();
    const title = titles.get(id);
    return title ? [{ id, title, count: r.count }] : [];
  });
}

/**
 * Memories are private. There is deliberately no `?username=` parameter here —
 * the only readable set is the caller's own, so a profile visitor can never
 * pull someone else's saved lines.
 *
 * `q`, `bookId`, `sort=oldest`, `limit` and `cursor` shape the list;
 * `view=books` lists the books kept from, and `view=random` picks one memory.
 */
export async function GET(req: Request) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const cursor = url.searchParams.get("cursor");
  const bookId = url.searchParams.get("bookId");
  const view = url.searchParams.get("view");
  const oldest = url.searchParams.get("sort") === "oldest";
  const limit = Math.min(
    PAGE_SIZE,
    Math.max(1, Math.floor(Number(url.searchParams.get("limit"))) || PAGE_SIZE)
  );
  const user = new Types.ObjectId(session.user.id);

  await connectDB();

  if (view === "books") {
    return NextResponse.json({ books: await keptBooks(user) });
  }
  if (view === "random") {
    const [pick] = await Memory.aggregate<{ _id: Types.ObjectId }>([
      { $match: { user } },
      { $sample: { size: 1 } },
      { $project: { _id: 1 } },
    ]);
    const row = pick
      ? await Memory.findOne({ _id: pick._id, user }).populate("book", BOOK_FIELDS).lean()
      : null;
    return NextResponse.json({ memory: row ? serializeMemory(row) : null });
  }

  const filter: Record<string, unknown> = {
    user,
    ...(await searchFilter(user, url.searchParams.get("q") ?? "")),
  };
  if (bookId && Types.ObjectId.isValid(bookId)) {
    filter.book = new Types.ObjectId(bookId);
  }
  // Counted before the cursor narrows it, so it stays the full number.
  const total = await Memory.countDocuments(filter);
  if (cursor && Types.ObjectId.isValid(cursor)) {
    filter._id = { [oldest ? "$gt" : "$lt"]: new Types.ObjectId(cursor) };
  }

  const rows = await Memory.find(filter)
    .sort({ _id: oldest ? 1 : -1 })
    .limit(limit + 1)
    .populate("book", BOOK_FIELDS)
    .lean();

  const page = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? page[page.length - 1]?._id.toString() : null;

  return NextResponse.json({
    memories: page.map((r) => serializeMemory(r)),
    nextCursor,
    total,
  });
}

export async function POST(req: Request) {
  const session = await getAppSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = memoryCreateSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid memory" },
      { status: 400 }
    );
  }

  await connectDB();

  const { bookId, quote, note, page } = parsed.data;
  if (bookId && !(await Book.exists({ _id: bookId }))) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const created = await Memory.create({
    user: new Types.ObjectId(session.user.id),
    book: bookId ? new Types.ObjectId(bookId) : null,
    kind: quote ? "quote" : "note",
    quote,
    note,
    page: page ?? null,
  });

  const row = await Memory.findById(created._id)
    .populate("book", BOOK_FIELDS)
    .lean();

  return NextResponse.json(
    { memory: row ? serializeMemory(row) : null },
    { status: 201 }
  );
}
