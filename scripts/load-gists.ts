/**
 * Load the hand-checked gists in scripts/gists/*.md as shared book summaries.
 *
 *   npx tsx scripts/load-gists.ts           check files + show what would change
 *   npx tsx scripts/load-gists.ts --check   check the files only (no database)
 *   npx tsx scripts/load-gists.ts --write   back up, then write
 *
 * Existing shared summaries are replaced; the old documents are saved first to
 * .gist-backups/. Readers' personal summaries are never touched.
 */
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });
dotenv.config({ path: path.join(process.cwd(), ".env") });

import mongoose, { Types } from "mongoose";
import connectDB from "../src/lib/db";
import Book from "../src/models/Book";
import BookSummary from "../src/models/BookSummary";
import { upsertSharedSummary, wordCount } from "../src/lib/book-summary";
import { parseMarkdown } from "../src/components/reader/markdown";

const DIR = path.join(process.cwd(), "scripts/gists");
const BACKUP_DIR = path.join(process.cwd(), ".gist-backups");
const MODEL = "claude-opus-5-6";
const PROMPT = "Idea-led gist: hidden ideas, each with a concrete example.";
/** The reader re-splits anything longer than this. */
const MAX_BLOCK_WORDS = 45;

type Gist = { file: string; book: string; title: string; content: string };

function readGist(file: string): Gist {
  const raw = fs.readFileSync(path.join(DIR, file), "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const field = (k: string) =>
    m[1].match(new RegExp(`^${k}:\\s*(.+)$`, "m"))?.[1].trim() ?? "";
  const gist = {
    file,
    book: field("book"),
    title: field("title"),
    content: m[2].trim(),
  };
  if (!/^[a-f0-9]{24}$/.test(gist.book)) throw new Error(`${file}: bad book id`);
  if (!field("sources")) throw new Error(`${file}: no sources listed`);
  if (!gist.content.startsWith("## ")) throw new Error(`${file}: must open on a heading`);
  for (const b of parseMarkdown(gist.content)) {
    if (b.type !== "rule" && wordCount(b.text) > MAX_BLOCK_WORDS) {
      throw new Error(`${file}: block over ${MAX_BLOCK_WORDS} words: "${b.text.slice(0, 60)}…"`);
    }
  }
  return gist;
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => a !== "--write" && a !== "--check");
  if (unknown.length) throw new Error(`Unknown argument ${unknown.join(" ")}`);
  const write = args.includes("--write");

  const gists = fs.readdirSync(DIR).filter((f) => f.endsWith(".md")).sort().map(readGist);
  if (new Set(gists.map((g) => g.book)).size !== gists.length) {
    throw new Error("Two files target the same book");
  }
  for (const g of gists) console.log(`ok  ${g.file} (${wordCount(g.content)} words)`);
  if (args.includes("--check")) return;

  await connectDB();
  const ids = gists.map((g) => new Types.ObjectId(g.book));
  const books = await Book.find({ _id: { $in: ids } }).select("title description").lean();
  const byId = new Map(books.map((b) => [String(b._id), b]));
  const existing = await BookSummary.find({ book: { $in: ids } }).lean();
  const had = new Set(existing.map((s) => String(s.book)));

  // Every id must resolve to the expected title before anything is written.
  for (const g of gists) {
    const book = byId.get(g.book);
    if (!book) throw new Error(`${g.file}: book ${g.book} not in database`);
    if (book.title !== g.title) {
      throw new Error(`${g.file}: expected "${g.title}", database has "${book.title}"`);
    }
    const hidden = book.description ? "" : "  (no description: won't appear in the reel)";
    console.log(`${had.has(g.book) ? "replace" : "add    "} ${g.title}${hidden}`);
  }
  if (!write) {
    console.log("\nNothing written. Re-run with --write to save.");
    return;
  }

  if (existing.length) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const out = path.join(BACKUP_DIR, `summaries-${Date.now()}.json`);
    fs.writeFileSync(out, JSON.stringify(existing, null, 2));
    console.log(`Backed up ${existing.length} to ${out}`);
  }
  for (const g of gists) {
    await upsertSharedSummary({
      book: new Types.ObjectId(g.book),
      content: g.content,
      prompt: PROMPT,
      model: MODEL,
      wordCount: wordCount(g.content),
    });
  }
  console.log(`Saved ${gists.length} gists.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
