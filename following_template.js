// followUpTemplatesV1.js
// Follow-up outreach generator (high variation)
// Returns { subject, body }
// meta: { firstName, company, topic, role, pain, recipientEmail, senderName, followUpStep, lastSubject }

function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function chance(p) { return Math.random() < p; }
function join(parts, sep = "\n\n") { return parts.filter(Boolean).join(sep); }
function cleanSpaces(s) {
  return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function normalizeKey(s) {
  return (s || "").toLowerCase().trim();
}

// ---- Anti-repeat memory (in-process) ----
const usedByRecipient = new Map(); // key: email/company, val: Set(hashStr)

// Simple string hash
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function greet({ firstName } = {}) {
  if (chance(0.18)) return "";
  const hi = pick(["Hi", "Hello", "Hey"]);
  if (firstName && chance(0.9)) return `${hi} ${firstName},`;
  return `${hi},`;
}

function signoff(meta = {}) {
  const name = meta.senderName || "Dennis";
  return pick([`Best,\n${name}`, `Thanks,\n${name}`, `Cheers,\n${name}`, `— ${name}`]);
}

function followUpStep(meta = {}) {
  // 1,2,3... (default 1)
  const n = Number(meta.followUpStep || 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

// ---- SUBJECTS (follow-up style) ----
const subjBump = [
  "Quick follow-up",
  "Just checking back",
  "Bumping this",
  "Following up",
  "Circling back",
  "Quick nudge",
];

function makeFollowUpSubject(meta = {}) {
  const step = followUpStep(meta);
  const company = meta.company;

  const options = [
    pick(subjBump),
    company ? `Quick follow-up — ${company}` : null,
    company ? `Circling back on ${company}` : null,
    meta.topic ? `Following up on ${meta.topic}` : null,
    meta.lastSubject ? `Re: ${meta.lastSubject}` : null,
    step >= 3 ? "Close the loop" : null,
  ].filter(Boolean);

  return pick(options);
}

// ---- “BUMP” LINES ----
const bumpLines = [
  () => "Just bumping this in case it got buried.",
  () => "Quick check back — not sure if you saw my last note.",
  () => "Following up briefly in case the timing’s better now.",
  () => "Just resurfacing this — totally understand if you’re swamped.",
  () => "Small nudge here — no rush at all.",
];

// ---- CONTEXT REMINDERS (very short) ----
const contextReminders = [
  ({ company }) => company ? `I’d reached out about possibly helping ${company} with dev work when things get busy.` : "I’d reached out about possibly helping with dev work if you ever need an extra hand.",
  ({ topic }) => topic ? `It was about ${topic} work / product help on your side.` : "",
  () => "Just wanted to see if it’s worth a quick chat.",
];

// ---- WHO / VALUE (short + non-salesy) ----
const who = [
  "I’m Dennis — full-stack (React/Next.js, Node, and Python when it fits).",
  "I’m Dennis. I ship product work end-to-end (UI → APIs → DB → deploy).",
  "I’m Dennis — I help teams move tickets forward without a lot of overhead.",
];

const value = [
  "If you ever need help, I can take on feature delivery, bug fixes, or integrations.",
  "Happy to jump into the backlog: UI work, backend endpoints, data flows, and release support.",
  "If you’ve got a small task you want off your plate, I can pick it up end-to-end.",
  "I can also help with Next.js/Vercel build issues, routing, SSR/CSR edge cases, and general glue work.",
];

// ---- ASKS / CTAs (follow-up specific) ----
const ask1 = [
  "Any chance you need an extra dev right now (or soon)?",
  "Is there anything you’d like a hand with over the next couple weeks?",
  "Would it make sense to connect briefly and see if there’s a fit?",
  "If you’re not the right person, who should I reach out to?",
];

const ctasSoft = [
  "If it’s not relevant, no worries at all — a quick “no” is totally fine.",
  "Even a one-line reply helps — yes/no is perfect.",
  "If you want, I can send a couple quick examples of similar work.",
  "Open to a short 10-minute chat next week?",
];

const permission = [
  "",
  "If outreach like this isn’t welcome, just tell me and I won’t follow up again.",
  "If I’m off-base, feel free to ignore — no hard feelings.",
];

// ---- STEP-BASED FLAVORS ----
function stepTone(step) {
  if (step === 1) return "light";
  if (step === 2) return "direct";
  return "close";
}

function closeTheLoopLine() {
  return pick([
    "Last note from me here — just closing the loop.",
    "I’ll make this my last follow-up — didn’t want to spam you.",
    "I’ll stop after this — just wanted to check one more time.",
  ]);
}

// ---- BODY MODES ----
function buildTiny(meta) {
  const step = followUpStep(meta);
  const tone = stepTone(step);

  return cleanSpaces(join([
    greet(meta),
    tone === "close" ? closeTheLoopLine() : pick(bumpLines)(),
    chance(0.55) ? pick(contextReminders)(meta) : "",
    chance(0.7) ? pick(ask1) : "Worth a quick chat sometime?",
    chance(0.6) ? pick(ctasSoft) : "",
    chance(0.35) ? pick(permission) : "",
    signoff(meta),
  ]));
}

function buildShort(meta) {
  const step = followUpStep(meta);
  const tone = stepTone(step);

  return cleanSpaces(join([
    greet(meta),
    tone === "close" ? closeTheLoopLine() : pick(bumpLines)(),
    chance(0.7) ? pick(contextReminders)(meta) : "",
    chance(0.75) ? pick(who) : "",
    chance(0.65) ? pick(value) : "",
    pick(ask1),
    chance(0.8) ? pick(ctasSoft) : "",
    chance(0.45) ? pick(permission) : "",
    signoff(meta),
  ]));
}

function buildMedium(meta) {
  const step = followUpStep(meta);
  const tone = stepTone(step);

  const p1 = cleanSpaces(join([
    greet(meta),
    tone === "close" ? closeTheLoopLine() : pick(bumpLines)(),
    chance(0.75) ? pick(contextReminders)(meta) : "",
  ], "\n"));

  const p2 = cleanSpaces(join([
    pick(who),
    chance(0.85) ? pick(value) : "",
  ]));

  const p3 = cleanSpaces(join([
    pick(ask1),
    pick(ctasSoft),
    chance(0.5) ? pick(permission) : "",
    signoff(meta),
  ], "\n"));

  return cleanSpaces(join([p1, p2, p3]));
}

function makeBody(meta) {
  const step = followUpStep(meta);
  // later steps shorter on average
  const mode = step >= 3
    ? pick(["tiny", "tiny", "short"])
    : pick(["tiny", "short", "short", "medium"]);

  if (mode === "tiny") return buildTiny(meta);
  if (mode === "medium") return buildMedium(meta);
  return buildShort(meta);
}

// ---- DEDUPE per recipient ----
function generateFollowUpTemplate() {
  return (meta = {}) => {
    const key = normalizeKey(meta.recipientEmail) || normalizeKey(meta.company) || "default";
    if (!usedByRecipient.has(key)) usedByRecipient.set(key, new Set());

    for (let i = 0; i < 10; i++) {
      const subject = makeFollowUpSubject(meta);
      const body = makeBody(meta);
      const fp = hashStr(subject + "\n" + body);

      const seen = usedByRecipient.get(key);
      if (!seen.has(fp)) {
        seen.add(fp);
        return { subject, body };
      }
    }

    // fallback
    return { subject: makeFollowUpSubject(meta), body: makeBody(meta) };
  };
}

module.exports = { generateFollowUpTemplate };
