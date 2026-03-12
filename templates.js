// roleTemplatesV7.js
// Human-style outreach generator (founders/CEOs/CTOs) — medium-short bias
// Returns { subject, body }
// meta: { firstName, company, topic, role, pain, recipientEmail, senderName, city, product }

function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function chance(p) { return Math.random() < p; }
function join(parts, sep = "\n\n") { return parts.filter(Boolean).join(sep); }

function cleanSpaces(s) {
  return (s || "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeKey(s) { return (s || "").toLowerCase().trim(); }

// ---- Anti-repeat memory (in-process) ----
// Keep a small rolling set of fingerprints per recipient (prevents unbounded growth)
const usedByRecipient = new Map(); // key -> { set:Set, queue:Array }
const MAX_FP_PER_RECIPIENT = 120;

function rememberFP(key, fp) {
  if (!usedByRecipient.has(key)) usedByRecipient.set(key, { set: new Set(), queue: [] });
  const box = usedByRecipient.get(key);
  if (box.set.has(fp)) return false;
  box.set.add(fp);
  box.queue.push(fp);
  if (box.queue.length > MAX_FP_PER_RECIPIENT) {
    const old = box.queue.shift();
    box.set.delete(old);
  }
  return true;
}

// Simple string hash (FNV-ish)
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// ---- Greeting (more variability) ----
function greet(meta = {}) {
  if (chance(0.16)) return ""; // skip greeting sometimes
  const hi = pick(["Hi", "Hey", "Hello", "Hey there"]);
  if (meta.firstName && chance(0.88)) return `${hi} ${meta.firstName}${chance(0.55) ? "," : ""}`;
  return `${hi}${chance(0.65) ? "," : ""}`;
}

// ---- Subjects (founder-friendly, less spammy) ----
const subjectPool = [
  "Quick question",
  "Can I ask something?",
  "Not sure who owns this",
  "Short note",
  "Two-minute intro",
  "One small thing",
  "Worth a quick chat?",
  "Could use your pointer",
  "Fast question re: dev help",
  "Sanity check",
  "Probably not your job 😅",
  "Small handoff?"
];

function makeSubject(meta = {}) {
  const company = meta.company ? String(meta.company).trim() : "";
  const topic = meta.topic ? String(meta.topic).trim() : "";

  const options = [
    pick(subjectPool),
    company ? `${company} — quick question` : null,
    company ? `Question about ${company}` : null,
    topic ? `About ${topic}` : null,
    topic && company ? `${topic} at ${company}` : null,
    company ? `Dev help @ ${company}?` : null,
  ].filter(Boolean);

  const s = pick(options);
  return chance(0.08) ? `${s} 👋` : s;
}

// ---- Openers / hooks ----
const hooks = [
  ({ company }) => (company ? `I came across ${company} and wanted to reach out.` : "I came across what you’re building and wanted to reach out."),
  ({ company }) => (company ? `Not sure if you’re the right person at ${company} — happy to be redirected.` : "Not sure if you’re the right person — happy to be redirected."),
  ({ topic }) => (topic ? `The ${topic} angle caught my attention.` : "Something about your work caught my attention."),
  () => "I’ll keep this short.",
  ({ company }) => (company ? `This is a cold email, but I’ll be brief — promise.` : "This is a cold email — I’ll be brief, promise."),
];

// Optional personalization line (only if meta has signals)
function personalLine(meta = {}) {
  const bits = [];
  if (meta.topic && chance(0.7)) bits.push(`I’m especially curious about what you’re doing around ${meta.topic}.`);
  if (meta.pain && chance(0.8)) bits.push(`I’ve helped with similar “${meta.pain}” problems before.`);
  if (meta.product && chance(0.6)) bits.push(`(${meta.product} looks genuinely useful.)`);
  if (!bits.length) return "";
  return pick(bits);
}

// ---- Who ----
const who = [
  "I’m Dennis — full-stack (React/Next.js, Node, and Python when it helps).",
  "I’m Dennis. I do end-to-end product work: UI → APIs → DB → deploy.",
  "I’m Dennis — I usually help small teams ship features and untangle messy bits.",
  "I’m Dennis — full-stack engineer, mostly product + integrations.",
];

// ---- Value ----
const value = [
  "If you ever pull in contract dev help, I can take a small slice and ship it end-to-end.",
  "I’m useful for UI tickets, backend endpoints, integrations, and fixing weird production bugs.",
  "If you’ve got a backlog that keeps sliding, I can help knock out a chunk of it.",
  "Happy to jump in on Next.js/Vercel issues, API wiring, data flows, and cleanup work.",
  "I can also help with automation scripts, internal tools, and dashboards if that’s relevant.",
];

const proof = [
  "",
  "I’m easy to work with and keep updates simple.",
  "Happy to start with one small task so it’s low-risk.",
  "No drama — just clean shipping and clear communication.",
  "I can work async and give you tight, predictable updates.",
];

// ---- Asks / CTAs ----
const asks = [
  "Do you ever bring in an extra dev when things get busy?",
  "Is there anything you’d happily hand off right now?",
  "Would it help to have someone pick up a few tickets over the next 1–2 weeks?",
  "If it’s not you — who’s the right person to talk to?",
  "Are you open to a small pilot task to see if it’s a fit?",
];

const ctas = [
  "If you want, I can send 2–3 relevant examples.",
  "A quick “yes/no” reply is totally fine.",
  "Open to a short 10–15 min chat next week?",
  "If now isn’t the time, no worries — I can check back later.",
  "Even a pointer to the right person would help.",
];

const permission = [
  "",
  "If cold emails are annoying, tell me and I’ll stop.",
  "If this is off-timing, feel free to ignore.",
  "If you don’t use contractors at all, all good.",
];

const closes = [
  "Thanks for reading.",
  "Appreciate it.",
  "Thanks — I know you’re busy.",
  "Thanks for the quick look.",
];

function signoff(meta = {}) {
  const name = meta.senderName || "Dennis";
  return pick([`Best,\n${name}`, `Thanks,\n${name}`, `Cheers,\n${name}`, `— ${name}`]);
}

function psLine(meta = {}) {
  if (!chance(0.22)) return "";
  const ps = [
    meta.company ? `P.S. If there’s someone else at ${meta.company} who owns vendors/contractors, I’m happy to reach out to them instead.` : "",
    meta.topic ? `P.S. If you tell me what’s top of mind in ${meta.topic} right now, I can suggest a couple quick wins.` : "",
    meta.pain ? `P.S. If “${meta.pain}” is a current headache, I can jump in and help stabilize it quickly.` : "",
    "P.S. Totally fine to start with one ticket and see how it goes.",
  ].filter(Boolean);
  return ps.length ? pick(ps) : "";
}

// ---- NEW: More human, grounded template (short but not empty) ----
const credibilityBits = [
  ({ product }) => (product ? `I skimmed ${product} and it made sense fast (which is rare).` : "I skimmed what you’re building and it made sense fast (rare)."),
  () => "I’m not trying to sell you anything — just seeing if I can be useful.",
  () => "I’m the boring kind of dev: ship the thing, fix the edge cases, keep it moving.",
  () => "I usually work best when there’s a slightly messy backlog and someone needs it unstuck.",
];

const specificHelp = [
  ({ pain }) => (pain ? `If "${pain}" is in the mix right now, I can take a pass and stabilize it.` : "If there’s anything flaky/half-finished, I can take a pass and stabilize it."),
  () => "Typical stuff I get pulled into: Next.js UI polish, API wiring, dashboards, scraping/automation, and annoying bug hunts.",
  () => "If you’ve got tickets like “small but annoying”, those are my favorite.",
  () => "I can grab one feature end-to-end (UI + API + DB) so it’s not death by handoff.",
];

const softAsk = [
  ({ company }) => (company ? `Do you ever bring in contract help at ${company} when things spike?` : "Do you ever bring in contract help when things spike?"),
  () => "Is there one thing on your list you’d happily not deal with this week?",
  () => "If you’ve got a backlog, can I take 1–2 tickets and ship them cleanly?",
  () => "If it’s not you — who actually owns dev resourcing on your side?",
];

function buildGroundedShort(meta = {}) {
  const p1 = cleanSpaces(join([
    greet(meta),
    pick([
      meta.company ? `Quick note — I ran into ${meta.company} and figured I’d reach out.` : "Quick note — I ran into your product and figured I’d reach out.",
      meta.company ? `Hey — not sure if you’re the right person at ${meta.company}, but I’ll try.` : "Hey — not sure if you’re the right person, but I’ll try.",
      "Quick one (promise):",
    ]),
    chance(0.7) ? pick(credibilityBits)(meta) : "",
  ], "\n"));

  const p2 = cleanSpaces(join([
    pick([
      "I’m Dennis. Full-stack, mostly React/Next + Node, and I can jump into Python when needed.",
      "I’m Dennis — full-stack product dev (React/Next, Node, SQL).",
      "I’m Dennis. I help small teams ship without adding process overhead.",
    ]),
    chance(0.9) ? pick(specificHelp)(meta) : "",
  ]));

  const p3 = cleanSpaces(join([
    pick(softAsk)(meta),
    chance(0.75) ? pick([
      "If you want, send me what’s most annoying right now and I’ll tell you if I’m a fit.",
      "A quick yes/no is totally fine.",
      "If now’s a bad time, no worries — I can circle back later.",
    ]) : "",
    signoff(meta),
    chance(0.18) ? "P.S. If you’d rather I talk to your CTO/lead dev, just point me there." : "",
  ]));

  return cleanSpaces(join([p1, p2, p3]));
}

// ---- Length modes ----
function buildMicro(meta) {
  return cleanSpaces(join([
    greet(meta),
    chance(0.6) ? "Quick one:" : "",
    pick(who),
    pick(asks),
    chance(0.65) ? pick(ctas) : "",
    signoff(meta),
  ]));
}

function buildShort(meta) {
  return cleanSpaces(join([
    greet(meta),
    pick(hooks)(meta),
    chance(0.75) ? personalLine(meta) : "",
    pick(who),
    chance(0.85) ? pick(value) : "",
    chance(0.45) ? pick(proof) : "",
    pick(asks),
    chance(0.75) ? pick(ctas) : "",
    chance(0.3) ? pick(permission) : "",
    chance(0.55) ? pick(closes) : "",
    signoff(meta),
    psLine(meta),
  ]));
}

function buildMedium(meta) {
  const p1 = cleanSpaces(join([
    greet(meta),
    pick(hooks)(meta),
    chance(0.55) ? "I know you get a ton of messages, so I’ll keep it brief." : "",
    chance(0.6) ? personalLine(meta) : "",
  ], "\n"));

  const p2 = cleanSpaces(join([
    pick(who),
    pick(value),
    chance(0.55) ? pick(proof) : "",
  ]));

  const p3 = cleanSpaces(join([
    pick(asks),
    chance(0.6) ? pick(["If you’re open to it, we can do a quick 10–15 min chat.", "If it’s easier, you can just point me to the right person."]) : "",
    pick(ctas),
    chance(0.3) ? pick(permission) : "",
    pick(closes),
    signoff(meta),
    psLine(meta),
  ], "\n"));

  return cleanSpaces(join([p1, p2, p3]));
}

function makeBody(meta = {}) {
  // Bias: medium-short, with occasional micro + grounded short
  const mode = pick(["medium", "short", "grounded", "short", "medium", "micro", "grounded"]);
  if (mode === "micro") return buildMicro(meta);
  if (mode === "short") return buildShort(meta);
  if (mode === "grounded") return buildGroundedShort(meta);
  return buildMedium(meta);
}

// ---- Generator with dedupe per recipient ----
function generateEmailTemplate() {
  return (meta = {}) => {
    const key =
      normalizeKey(meta.recipientEmail) ||
      normalizeKey(meta.company) ||
      "default";

    for (let i = 0; i < 12; i++) {
      const subject = makeSubject(meta);
      const body = makeBody(meta);
      const fp = hashStr(subject + "\n" + body);

      if (rememberFP(key, fp)) {
        return { subject, body };
      }
    }

    // fallback (still returns something)
    return { subject: makeSubject(meta), body: makeBody(meta) };
  };
}

module.exports = { generateEmailTemplate };
