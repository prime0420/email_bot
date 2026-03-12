// collabFollowUpTemplatesV1.js
// Follow-up templates for "collaboration / partnership" outreach
// Returns { subject, body }
// meta: { firstName, recipientEmail, company, senderName, followUpStep, lastSubject }

function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function chance(p) { return Math.random() < p; }
function join(parts, sep = "\n\n") { return parts.filter(Boolean).join(sep); }
function cleanSpaces(s) {
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function normalizeKey(s) { return (s || "").toLowerCase().trim(); }

// ---- Anti-repeat memory (in-process) ----
const usedByRecipient = new Map(); // key -> Set(fingerprint)

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function step(meta = {}) {
  const n = Number(meta.followUpStep || 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function greet({ firstName } = {}) {
  if (chance(0.18)) return "";
  const hi = pick(["Hi", "Hey", "Hey there", "Hello"]);
  if (firstName && chance(0.82)) return `${hi} ${firstName}${chance(0.55) ? "," : ""}`;
  return `${hi}${chance(0.7) ? "," : ""}`;
}

function signoff(meta = {}) {
  const name = meta.senderName || "Dennis";
  return pick([
    `Best,\n${name}`,
    `Thanks,\n${name}`,
    `Cheers,\n${name}`,
    `— ${name}`,
    `Regards,\n${name}`,
  ]);
}

// ---- SUBJECTS (collab follow-up) ----
const subjPool = [
  "Quick follow-up",
  "Just checking back",
  "Circling back",
  "Bumping this",
  "Following up",
  "Quick note",
  "Close the loop",
];

function makeSubject(meta = {}) {
  const s = step(meta);
  const options = [
    meta.lastSubject ? `Re: ${meta.lastSubject}` : null,
    pick(subjPool),
    s >= 3 ? "Last note from me" : null,
    "Partnership question",
    "Quick collaboration question",
  ].filter(Boolean);

  return pick(options);
}

// ---- FOLLOW-UP OPENERS ----
const bumps = [
  () => "Just bumping this in case it got buried.",
  () => "Quick check back — not sure if you saw my last message.",
  () => "Circling back briefly in case timing is better now.",
  () => "Small nudge here — totally understand if you’re busy.",
  () => "Following up (promise I’ll keep it short).",
];

const closeLoop = [
  () => "Last note from me here — didn’t want to spam you.",
  () => "I’ll make this my last follow-up — just closing the loop.",
  () => "Final quick ping from me, then I’ll leave you alone 🙂",
];

// ---- REMIND CONTEXT ----
const reminders = [
  () => "I reached out about possibly teaming up on client projects.",
  () => "This was about a simple collaboration setup (you on client comms, me on delivery).",
  () => "I was asking if you’d be open to partnering: you handle client calls/coordination, I handle build + shipping.",
  () => "Just checking if you’re open to a lightweight partnership (client side + dev side split).",
];

const splitLines = [
  "You handle the client comms (calls, alignment, follow-ups), and I handle the engineering + delivery.",
  "Clean split: you run the client relationship, I run the build + shipping.",
  "Basically: you take calls/coordination, I take architecture/coding/delivery.",
  "You own the communication side, I own the technical side.",
];

const lowFriction = [
  "We can start super small (one project) and see if it clicks.",
  "If you prefer, we can keep it async first and only hop on calls when needed.",
  "Happy to do one small trial and keep it low-pressure.",
  "No big commitment — just seeing if there’s a fit.",
];

const asks = [
  "Would you be open to a quick intro chat sometime?",
  "Is this something you’d be interested in?",
  "Want to try a small collaboration and see how it goes?",
  "If you’re not into it, no worries — just wanted to ask.",
  "If you already have clients and need a strong builder, that’s basically me — open to chat?",
];

const ctas = [
  "If yes, I can share my resume + a couple quick examples.",
  "Even a one-line reply helps — yes/no is totally fine.",
  "If it’s easier, just tell me whether it’s a “maybe later” or “not for you.”",
  "If you’re open, I’ll send my background and we can do a quick 10–15 min chat.",
];

const permissions = [
  "",
  "If outreach like this isn’t welcome, just tell me and I won’t follow up again.",
  "If I’m off-base, feel free to ignore — no hard feelings.",
];

function maybeCasualTweaks(text) {
  if (chance(0.22)) text = text.replace("I reached out", "I’d reached out");
  if (chance(0.18)) text = text.replace("you’re", "you're");
  if (chance(0.12)) text = text.replace("communication", "comms");
  if (chance(0.14)) text = text.replace(/\.\n\n/g, ".\n"); // tighten sometimes
  return text;
}

// ---- BODY BUILDERS ----
function buildTiny(meta) {
  const s = step(meta);
  return cleanSpaces(join([
    greet(meta),
    s >= 3 ? pick(closeLoop)() : pick(bumps)(),
    chance(0.75) ? pick(reminders)() : "",
    chance(0.7) ? pick(asks) : "Open to teaming up on projects?",
    chance(0.6) ? pick(ctas) : "",
    chance(0.35) ? pick(permissions) : "",
    signoff(meta),
  ]));
}

function buildShort(meta) {
  const s = step(meta);
  return cleanSpaces(join([
    greet(meta),
    s >= 3 ? pick(closeLoop)() : pick(bumps)(),
    pick(reminders)(),
    chance(0.75) ? pick(splitLines) : "",
    chance(0.55) ? pick(lowFriction) : "",
    pick(asks),
    chance(0.8) ? pick(ctas) : "",
    chance(0.45) ? pick(permissions) : "",
    signoff(meta),
  ]));
}

function buildMedium(meta) {
  const s = step(meta);
  const p1 = cleanSpaces(join([
    greet(meta),
    s >= 3 ? pick(closeLoop)() : pick(bumps)(),
    pick(reminders)(),
  ], "\n"));

  const p2 = cleanSpaces(join([
    pick(splitLines),
    chance(0.75) ? pick(lowFriction) : "",
  ]));

  const p3 = cleanSpaces(join([
    pick(asks),
    pick(ctas),
    chance(0.45) ? pick(permissions) : "",
    signoff(meta),
  ], "\n"));

  return cleanSpaces(join([p1, p2, p3]));
}

function makeBody(meta) {
  const s = step(meta);
  const mode = s >= 3 ? pick(["tiny", "tiny", "short"]) : pick(["tiny", "short", "short", "medium"]);
  if (mode === "medium") return buildMedium(meta);
  if (mode === "tiny") return buildTiny(meta);
  return buildShort(meta);
}

// ---- DEDUPE per recipient ----
function generateCollabFollowUpTemplate() {
  return (meta = {}) => {
    const key = normalizeKey(meta.recipientEmail) || normalizeKey(meta.company) || "default";
    if (!usedByRecipient.has(key)) usedByRecipient.set(key, new Set());

    for (let i = 0; i < 10; i++) {
      const subject = makeSubject(meta);
      const body = maybeCasualTweaks(makeBody(meta));
      const fp = hashStr(subject + "\n" + body);

      const seen = usedByRecipient.get(key);
      if (!seen.has(fp)) {
        seen.add(fp);
        return { subject, body };
      }
    }

    return { subject: makeSubject(meta), body: maybeCasualTweaks(makeBody(meta)) };
  };
}

module.exports = { generateCollabFollowUpTemplate };
