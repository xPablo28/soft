/**
 * Contact-detail screening for anything one person writes to another.
 *
 * The platform exists so that students and hostel managers can transact without
 * handing out personal contact details: payments, the record of the booking and
 * any dispute all stay on-platform, and a manager never learns a student's phone
 * number until a booking is confirmed through us. That promise is only worth
 * something if the product actually enforces it, so every free-text field that
 * travels between two parties is screened here before it is stored.
 *
 * The screen runs server-side (client checks are only a courtesy) and returns
 * the list of things it caught so the caller can say exactly what to remove.
 * It is deliberately conservative about *what* counts as a contact: a Nigerian
 * or Ghanaian phone number, an email address, a chat handle, or a pattern that
 * spells a number out. Room counts and prices must still pass, so bare numbers
 * of every length are allowed — only numbers that are presented as a way to make
 * contact are refused.
 */

export type ContactKind = "phone" | "email" | "handle" | "social";

export type ContactFinding = { kind: ContactKind; detail: string };

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/** Words that, near a number, mean "this is how you reach me". */
const CONTACT_WORDS = [
  "call", "calls", "called", "calling", "ring", "phone", "phones", "mobile", "mob",
  "telephone", "tel", "cell", "cellphone", "whatsapp", "whatsap", "watsapp", "wa",
  "contact", "contacts", "reach", "text", "sms", "dial", "line", "number", "num",
  "digits", "handset", "sim", "telegram", "signal", "imo", "viber", "snap",
  "dm", "inbox", "email", "mail", "gmail", "yahoo", "hotmail", "outlook",
  "phone", "phoneno", "phon nunber", "nunber", "nuber",
];

/**
 * Reduce text to something a regex can work on without losing digits:
 * lowercase, every non-alphanumeric reduced to a space, and runs of "0" read as
 * "o" / "1" as "i" / "5" as "s" so "oh two four" cannot slip past as words.
 */
/**
 * Reference numbers the platform itself issues (BK-2026-000033, RSV-…, SET-…)
 * and ordinary labelled years are not contact details, however many digits
 * they contain. They are stripped before the digit scan.
 */
const PLATFORM_REFERENCE = /\b(?:[A-Z]{2,4}-\d{4}-\d{3,6}|(?:19|20)\d{2})\b/g;

/** A ten-digit run that reads as a phone prefix we recognise as dialable. */
function isDialable(digits: string): boolean {
  const value = digits.replace(/^00/, "").replace(/^\+/, "");
  if (/^233\d{9}$/.test(value)) return true; // Ghana, international form
  if (/^234[789]\d{9}$/.test(value)) return true; // Nigeria
  if (/^254\d{9}$/.test(value)) return true; // Kenya
  if (/^27\d{9}$/.test(value)) return true; // South Africa
  if (/^0(?:2|5)\d{8}$/.test(value)) return true; // Ghanaian mobile: 024…, 059…
  if (/^0(?:7|8|9)\d{9}$/.test(value)) return true; // Nigerian mobile
  if (/^0(?:7)\d{10}$/.test(value)) return true; // Kenyan mobile
  return false;
}

function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every maximal digit run in the raw text, with its offsets, so we can inspect context. */
function digitRuns(text: string): { digits: string; start: number; end: number }[] {
  const runs: { digits: string; start: number; end: number }[] = [];
  const pattern = /\d[\d\s().-]*\d|\d/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const digits = match[0].replace(/\D/g, "");
    if (digits.length > 0) runs.push({ digits, start: match.index, end: match.index + match[0].length });
  }
  return runs;
}

/** Letters that can stand in for digits when someone spells a number out. */
const SPOKEN_DIGITS: Record<string, string> = {
  zero: "0", oh: "0", o: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  double: "double", triple: "triple",
};

/** Read a spelled-out number ("oh two four, five five one") as digits. */
function spokenDigits(normalised: string): string {
  const tokens = normalised.split(" ");
  let out = "";
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const repeat = SPOKEN_DIGITS[token];
    if (repeat === "double" || repeat === "triple") {
      const next = tokens[index + 1];
      const digit = next ? SPOKEN_DIGITS[next] : undefined;
      if (digit && /^\d$/.test(digit)) {
        out += digit.repeat(repeat === "double" ? 2 : 3);
        index += 1;
      }
      continue;
    }
    if (repeat && /^\d+$/.test(repeat)) out += repeat;
  }
  return out;
}

/** Does this digit string look like a reachable phone number? */
function looksLikePhone(digits: string): boolean {
  let value = digits;
  if (value.startsWith("00")) value = value.slice(2);
  // Ghana, Nigeria, Kenya, South Africa and the wider +2xx block, with or
  // without the trunk zero that local numbers carry.
  if (/^(233|234|254|27)\d{9}$/.test(value)) return true;
  if (/^0\d{9}$/.test(value)) return true; // Ghanaian: 024…, 059…
  if (/^0\d{10}$/.test(value)) return true; // Nigerian and Kenyan: 0803…
  if (/^[1-9]\d{9,11}$/.test(value)) return true; // bare international numbers
  return false;
}

// --- Patterns ---------------------------------------------------------------

const EMAIL = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\]|\bat\b)\s*[a-z0-9.-]+\s*(?:\.|\(dot\)|\[dot\]|\bdot\b)\s*[a-z]{2,}/i;

const HANDLE = /(?:^|\s)@[a-z0-9._]{3,}|\bhandle\b/i;

const SOCIAL = /\b(?:whatsapp|telegram|snapchat|instagram|facebook|tiktok|twitter|x\.com|linkedin|imo|viber)\b/i;

const MARKUP = /\b(?:whats?app\s*\[?\+?\s*\d|wa\s*\[?\+?\s*\d|\+\d{1,3}\s*\(?0?\d{2,3}\)?[\d\s]{6,})/i;

function withinDistance(text: string, index: number, length: number, word: string, window: number): boolean {
  const before = normalise(text.slice(Math.max(0, index - window), index));
  const after = normalise(text.slice(index + length, index + length + window));
  const tokens = `${before} ${after}`.split(" ");
  return tokens.includes(word);
}

/**
 * Screen a message, ticket, review or description for contact details.
 * Returns an empty array when the text is clean.
 */
export function findContactDetails(input: string): ContactFinding[] {
  const text = String(input ?? "");
  if (!text.trim()) return [];
  const findings: ContactFinding[] = [];

  // "five five one twenty seven" style spelling has to be read as a whole
  // string, so the raw words are reduced first.
  const normalised = normalise(text);
  const spelled = spokenDigits(normalised);
  if (spelled.length >= 9) {
    findings.push({ kind: "phone", detail: "a phone number written out in words" });
  }

  // References the platform issued are never contact details.
  const scan = text.replace(PLATFORM_REFERENCE, (match) => " ".repeat(match.length));

  // Digits smeared between words ("zero5nine2502876") do not form one run for
  // the scanner above. Rewriting the digit-words as digits and then taking every
  // digit in the string catches them.
  const everyDigit = normalise(scan)
    // Lookarounds test letters only, so "zero5nine…" still reads as digits.
    .replace(/(?<![a-z])(zero|oh|one|two|three|four|five|six|seven|eight|nine)(?![a-z])/g, (word) => SPOKEN_DIGITS[word])
    .replace(/[a-z]/g, "")
    .replace(/\D/g, "");
  if (everyDigit.length >= 9 && isDialable(everyDigit)) {
    findings.push({ kind: "phone", detail: "a phone number" });
  }

  // Any digit run that reads as a phone number, whether or not it has a label.
  for (const run of digitRuns(scan)) {
    const digits = run.digits;
    if (digits.length < 7) continue;
    const labelled = CONTACT_WORDS.some((word) => withinDistance(scan, run.start, run.end - run.start, word, 28));
    // Unlabelled runs are only phone numbers when the prefix is a mobile code:
    // that keeps ordinary document and account numbers out of the net.
    if (labelled ? looksLikePhone(digits) || digits.length >= 7 : isDialable(digits.replace(/^\+/, ""))) {
      findings.push({ kind: "phone", detail: "a phone number" });
      break;
    }
  }

  // Numbers broken up by punctuation ("059-250-2876", "059.250.2876") present
  // as one run above, but "059 250 2876" is also caught by the run pattern.
  // A short number next to "call" or "whatsapp" is still a contact route.
  for (const run of digitRuns(text)) {
    if (run.digits.length < 5) continue;
    if (CONTACT_WORDS.some((word) => withinDistance(text, run.start, run.end - run.start, word, 28))) {
      if (!findings.some((finding) => finding.kind === "phone")) {
        findings.push({ kind: "phone", detail: "a phone number" });
      }
      break;
    }
  }

  if (EMAIL.test(text)) findings.push({ kind: "email", detail: "an email address" });
  else if (/\b[a-z0-9._%+-]+\s+at\s+[a-z0-9.-]+\s+dot\s+[a-z]{2,}\b/i.test(text)) {
    findings.push({ kind: "email", detail: "an email address" });
  }

  if (SOCIAL.test(text) && /\d{5,}/.test(text)) {
    findings.push({ kind: "social", detail: "a social-media or chat handle" });
  }
  if (HANDLE.test(text)) findings.push({ kind: "handle", detail: "a chat handle" });
  if (MARKUP.test(text)) {
    if (!findings.some((finding) => finding.kind === "phone")) {
      findings.push({ kind: "phone", detail: "a phone number" });
    }
  }

  // Deduplicate by aspect while keeping the most specific description.
  const seen = new Set<ContactKind>();
  return findings.filter((finding) => {
    if (seen.has(finding.kind)) return false;
    seen.add(finding.kind);
    return true;
  });
}

/** A single, consistent message for every caller that refuses to store text. */
export function contactBlockedMessage(findings: ContactFinding[]): string {
  const kinds = findings.map((finding) => finding.detail);
  const list =
    kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} and ${kinds[kinds.length - 1]}` : kinds[0];
  return `For everyone's safety, messages on this platform cannot contain ${list}. Keep the conversation here — staff can see it if there is a dispute.`;
}

/**
 * Guard helper for API routes: returns the refusal response body when the text
 * carries contact details, or null when it is safe to store.
 */
export function screenContactDetails(text: string): { error: string; findings: ContactFinding[] } | null {
  const findings = findContactDetails(text);
  if (findings.length === 0) return null;
  return { error: contactBlockedMessage(findings), findings };
}

/** True when any of the given fields carries contact details. */
export function containsContactDetails(...fields: (string | null | undefined)[]): boolean {
  return fields.some((field) => (field ? findContactDetails(field).length > 0 : false));
}
