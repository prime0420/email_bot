// templates.js
// Human-style collaboration email generator

function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function chance(p) { return Math.random() < p; }
function join(parts) { return parts.filter(Boolean).join("\n\n"); }

// SUBJECT LINES
const subjects = [
  "Quick question about collaboration",
  "Small idea — developer partnership",
  "Random question",
  "Possible collaboration?",
  "Developer looking for a partner",
  "Quick intro"
];

// GREETING
function greet({ firstName }) {
  const hi = pick(["Hi", "Hello", "Hey"]);
  if (firstName && chance(0.8)) {
    return `${hi} ${firstName},`;
  }
  return `${hi},`;
}

// OPENERS
const openers = [
  "Hope you're doing well.",
  "Hope your week is going well.",
  "Just a quick message.",
  "I’ll keep this short.",
  ""
];

// CONTEXT
const contextLines = [
  "I came across your profile and noticed you have experience working with clients.",
  "I saw your background and it looks like you've handled communication with clients or teams.",
  "Your profile suggests you’ve been involved in the coordination side of projects.",
  "Looks like you’re comfortable talking with clients and managing discussions."
];

// INTRO
const selfIntro = [
  "I'm Dennis — a full-stack developer.",
  "I'm Dennis, mostly focused on building and shipping software.",
  "I'm Dennis, a developer who enjoys the technical side of projects."
];

// HONEST CONTEXT
const honestyLines = [
  "To be honest, I enjoy building products much more than doing meetings.",
  "I’m comfortable with the technical work, but meetings and interviews aren't really my thing.",
  "Most of my focus is on coding and delivery."
];

// COLLAB IDEA
const collaborationLines = [
  "So I’ve been thinking about finding someone who prefers handling meetings and communication.",
  "It might make sense to collaborate with someone who enjoys the people side more.",
  "I thought it could be interesting to team up with someone who handles conversations."
];

// ROLE SPLIT
const roleSplit = [
  "You could handle meetings/interviews and communication, and I focus on building the product.",
  "You take care of discussions and coordination, while I handle the technical work.",
  "Simple idea: you manage conversations, I build the software."
];

// SOFT ASK
const asks = [
  "Not sure if that's something you'd ever consider, but thought I'd ask.",
  "If that sounds interesting, maybe we could chat briefly.",
  "Just exploring the idea — no pressure at all.",
  "Curious if this would interest you at all."
];

// CLOSE
const closes = [
  "Either way, thanks for reading.",
  "Appreciate your time.",
  ""
];

// SIGNATURES
const signatures = [
  "Best,\nDennis",
  "Thanks,\nDennis",
  "Dennis",
  "— Dennis"
];

// SMALL HUMAN IMPERFECTIONS
function humanize(text) {
  if (chance(0.3)) text = text.replace("I am", "I'm");
  if (chance(0.2)) text = text.replace("full-stack", "full stack");
  if (chance(0.2)) text = text.replace(/\.\n\n/g, ".\n");
  return text.trim();
}

function generateTemplate() {
  return ({ firstName } = {}) => {

    const body = join([
      greet({ firstName }),
      pick(openers),
      pick(contextLines),
      pick(selfIntro),
      chance(0.7) ? pick(honestyLines) : "",
      pick(collaborationLines),
      pick(roleSplit),
      pick(asks),
      chance(0.6) ? pick(closes) : "",
      pick(signatures)
    ]);

    return {
      subject: pick(subjects),
      body: humanize(body)
    };
  };
}

module.exports = { generateTemplate };