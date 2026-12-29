/**
 * Spots accounts made by sign-up bots. The ones we get have a random string for
 * a name ("pKZoWzqZtpCpNGGfc") and a Gmail address broken up with dots
 * ("m.u.r.i.ha.r19.8.0@gmail.com"), which Gmail ignores and bots use to make
 * one inbox look like many.
 */

/**
 * Letters that almost never follow each other inside a word, counted from an
 * English dictionary. Pairs that are normal in Indian and Polish names (jh, jy,
 * sz, zc…) are left out, and so are double letters.
 */
const ODD_PAIRS: Record<string, string> = {
  b: "fgknqvwxz",
  c: "bdfgjmpqvwx",
  d: "ckpqtxz",
  f: "bcdghjmnpqsvwxz",
  g: "cdfjkpqvxz",
  h: "cdgkqxz",
  i: "jwy",
  j: "bcdfglmnpqrstxz",
  k: "cdgjpqxz",
  l: "jqxz",
  m: "cdghjkqrtvwxz",
  n: "x",
  p: "cdfgjkqvxz",
  q: "bcdefghjklmnoprstvwxyz",
  r: "qxz",
  s: "jvx",
  t: "djkqvx",
  u: "hjqwy",
  v: "bcfghmpqtwxz",
  w: "cfgjmpqtuvxz",
  x: "bdfgjklmnqrsvwz",
  y: "jkqv",
  z: "bdfghjmnpqrsvwx",
};

function oddPairs(text: string) {
  const s = text.toLowerCase();
  let count = 0;
  for (let i = 1; i < s.length; i++) {
    if (ODD_PAIRS[s[i - 1]]?.includes(s[i])) count += 1;
  }
  return count;
}

/** "McDonald" has one of these jumps from small to capital; random text has many. */
function capitalJumps(text: string) {
  return text.match(/[a-z][A-Z]/g)?.length ?? 0;
}

export function looksScrambled(text: string) {
  return oddPairs(text) >= 3 || capitalJumps(text) >= 4;
}

export function hasDottedGmail(email: string) {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  if (domain !== "gmail.com" && domain !== "googlemail.com") return false;
  return local.split(".").length > 3;
}

/** Why an account looks fake, in words for the admin. Empty when it looks fine. */
export function spamReasons(account: {
  username: string;
  name?: string | null;
  email?: string | null;
}): string[] {
  const reasons: string[] = [];
  if (looksScrambled(account.username) || looksScrambled(account.name ?? "")) {
    reasons.push("Random letters");
  }
  if (hasDottedGmail(account.email ?? "")) reasons.push("Dotted Gmail");
  return reasons;
}
