require("dotenv").config();
const fs = require("fs");
const path = require("path");

const { sendBatch } = require("./send");
const tplMod = require("../templates_friend");
// const followTpl = require("../following_template");
const childProc = require("child_process");
const Imap = require("imap");
const { simpleParser } = require("mailparser");

// Parse time strings: "2d", "48h", "2880m", "172800s" or plain number (defaults to days)
function parseTimeToMs(timeStr) {
  if (!timeStr) return 0;
  const match = timeStr.match(/^(\d+)(d|h|m|s)?$/i);
  if (!match) return 0;

  const num = parseInt(match[1], 10);
  const unit = (match[2] || "d").toLowerCase();

  if (unit === "d") return num * 24 * 60 * 60 * 1000;
  if (unit === "h") return num * 60 * 60 * 1000;
  if (unit === "m") return num * 60 * 1000;
  if (unit === "s") return num * 1000;
  return 0;
}

// Check mailbox for replies via IMAP and append senders to `repliedFile`.
// Requires these env vars: REPLY_IMAP_HOST, REPLY_IMAP_PORT (optional), REPLY_IMAP_USER, REPLY_IMAP_PASS, REPLY_IMAP_TLS (optional, default true)
function checkRepliesAndUpdate(repliedFile, sinceDate) {
  return new Promise((resolve) => {
    const host = process.env.REPLY_IMAP_HOST;
    const user = process.env.REPLY_IMAP_USER;
    const pass = process.env.REPLY_IMAP_PASS;
    const port = Number(process.env.REPLY_IMAP_PORT || 993);
    const tls = process.env.REPLY_IMAP_TLS !== "false";

    if (!host || !user || !pass) {
      console.log("IMAP reply-check skipped (missing REPLY_IMAP_* env vars).");
      return resolve(new Set());
    }

    const imap = new Imap({ user, password: pass, host, port, tls });

    function formatSince(d) {
      const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      return `${d.getDate()}-${months[d.getMonth()]}-${d.getFullYear()}`;
    }

    const found = new Set();

    imap.once("ready", () => {
      imap.openBox("INBOX", true, (err, box) => {
        if (err) { imap.end(); return resolve(found); }
        const since = formatSince(sinceDate || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
        imap.search(["SINCE", since], (err, results) => {
          if (err || !results || results.length === 0) { imap.end(); return resolve(found); }

          const f = imap.fetch(results, { bodies: "HEADER.FIELDS (FROM)", struct: false });
          f.on("message", (msg) => {
            msg.on("body", (stream) => {
              let buffer = "";
              stream.on("data", (chunk) => buffer += chunk.toString("utf8"));
              stream.on("end", () => {
                // try to extract email address from header
                const m = buffer.match(/<([^>]+)>/);
                let email = null;
                if (m) email = m[1];
                else {
                  const e2 = buffer.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
                  if (e2) email = e2[1];
                }
                if (email) found.add(email.toLowerCase());
              });
            });
          });

          f.once("error", () => { imap.end(); resolve(found); });
          f.once("end", () => { imap.end(); resolve(found); });
        });
      });
    });

    imap.once("error", () => resolve(found));
    imap.connect();
  }).then((found) => {
    if (!found || found.size === 0) return found;
    const existing = new Set();
    if (fs.existsSync(repliedFile)) {
      for (const ln of fs.readFileSync(repliedFile, "utf8").split(/\r?\n/).filter(Boolean)) existing.add(ln.trim().toLowerCase());
    }
    const toAppend = [];
    for (const e of found) if (!existing.has(e)) toAppend.push(e);
    if (toAppend.length) fs.appendFileSync(repliedFile, toAppend.join("\n") + "\n", "utf8");
    return found;
  });
}

function makeTemplateFactory() {
  if (typeof tplMod.generateTemplate === "function") {
    return tplMod.generateTemplate;
  }
  if (typeof tplMod.generateEmailTemplate === "function") {
    // preserve generateEmailTemplate (returns {subject, body})
    return tplMod.generateEmailTemplate;
  }
  // fallback no-op
  return function () {
    return function () {
      return "";
    };
  };
}

// function pickRandom(arr) {
//   return arr[Math.floor(Math.random() * arr.length)];
// }

function loadSenders() {
  const raw = fs.readFileSync(path.join(__dirname, "..", "senders.json"), "utf8");
  return JSON.parse(raw);
}

function loadRecipients() {
  const raw = fs.readFileSync(path.join(__dirname, "..", "recipients.txt"), "utf8");
  // Return array of { firstName, company, emails: [...] }
  return raw
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((line) => {
      let name = "";
      let company = "";
      let emailPart = line;

      if (line.includes(",")) {
        const parts = line.split(",").map((p) => p.trim()).filter(Boolean);
        name = parts[0] || "";
        // If there's a second column, treat it as company if it doesn't look like an email
        if (parts[1] && !parts[1].includes("@")) {
          company = parts[1];
          emailPart = parts.slice(2).join(",").trim();
        } else {
          // no company column, everything after name is email(s)
          emailPart = parts.slice(1).join(",").trim();
        }
      } else if (line.includes("<") && line.includes(">")) {
        const m = line.match(/(.*)<([^>]+)>/);
        if (m) {
          name = m[1].trim();
          emailPart = m[2].trim();
        }
      } else {
        const parts = line.split(/\s+/);
        if (parts.length > 1 && parts[parts.length - 1].includes("@")) {
          emailPart = parts[parts.length - 1];
          name = parts.slice(0, parts.length - 1).join(" ");
        }
      }

      const firstName = name ? name.split(/\s+/)[0] : "";

      // Split possible multiple emails and clean them
      const emails = emailPart
        .split(/[,;\s]+/) // split on commas, semicolons or spaces
        .map((e) => e.trim().replace(/[.,]+$/g, ""))
        .filter((e) => e && e.includes("@"))
        .map((e) => e.toLowerCase());

      return { firstName, company, emails };
    });
}

async function main() {
  const senders = loadSenders();
  const recipients = loadRecipients();

  const recipientsFile = path.join(__dirname, "..", "recipients.txt");

  function extractEmailFromLine(line) {
    let email = line;
    if (line.includes(",")) {
      email = line.split(",").slice(1).join(",").trim();
    } else if (line.includes("<") && line.includes(">")) {
      const m = line.match(/<([^>]+)>/);
      if (m) email = m[1].trim();
    } else {
      const parts = line.split(/\s+/);
      if (parts.length > 1 && parts[parts.length - 1].includes("@")) {
        email = parts[parts.length - 1];
      }
    }
    return email.toLowerCase();
  }

  function removeRecipient(email) {
    try {
      const raw = fs.readFileSync(recipientsFile, "utf8");
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const sentLower = email.toLowerCase();

      const updated = [];
      for (const ln of lines) {
        // parse line into name + company + emailPart
        let name = "";
        let company = "";
        let emailPart = ln;

        if (ln.includes(",")) {
          const parts = ln.split(",").map((p) => p.trim()).filter(Boolean);
          name = parts[0] || "";
          if (parts[1] && !parts[1].includes("@")) {
            company = parts[1];
            emailPart = parts.slice(2).join(",").trim();
          } else {
            emailPart = parts.slice(1).join(",").trim();
          }
        } else if (ln.includes("<") && ln.includes(">")) {
          const m = ln.match(/(.*)<([^>]+)>/);
          if (m) {
            name = m[1].trim();
            emailPart = m[2].trim();
          }
        } else {
          const parts = ln.split(/\s+/);
          if (parts.length > 1 && parts[parts.length - 1].includes("@")) {
            emailPart = parts[parts.length - 1];
            name = parts.slice(0, parts.length - 1).join(" ");
          }
        }

        const emails = emailPart
          .split(/[,;\s]+/)
          .map((e) => e.trim().replace(/[.,]+$/g, ""))
          .filter((e) => e && e.includes("@"))
          .map((e) => e.toLowerCase());

        // If the sent email is present, remove it from this line's emails
        if (emails.includes(sentLower)) {
          const remainingEmails = emails.filter((e) => e !== sentLower);
          if (remainingEmails.length > 0) {
            // rebuild line: keep original name and company if present
            const cols = [];
            if (name) cols.push(name);
            if (company) cols.push(company);
            cols.push(remainingEmails.join(", "));
            updated.push(cols.join(", "));
          } else {
            // all emails for this line were sent; drop the line
          }
        } else {
          // keep original line as-is
          updated.push(ln);
        }
      }

      fs.writeFileSync(recipientsFile, updated.join("\n") + (updated.length ? "\n" : ""), "utf8");
      console.log(`Removed sent recipient ${email} from recipients.txt`);
    } catch (err) {
      console.error("Failed to remove recipient:", err?.message || err);
    }
  }

  // Build jobs such that all emails for a person use the same sender index
  const jobs = [];
  let senderIdx = 0;
  const bodyFactory = makeTemplateFactory();
  for (const person of recipients) {
    const bodyFn = bodyFactory();
    const r = bodyFn({ firstName: person.firstName || "", company: person.company || "" });

    // Normalize result: can be a string (body) or { subject, body }
    let text = "";
    let subject = "";
    if (typeof r === "string") {
      text = r;
    } else if (r && typeof r === "object") {
      subject = r.subject || "";
      text = r.body || r.text || "";
    } else {
      text = String(r || "");
    }

    // If no emails parsed, skip
    if (!person.emails || person.emails.length === 0) continue;

    const assignedSenderIndex = senderIdx % senders.length;
    senderIdx++;

    for (const toEmail of person.emails) {
      jobs.push({
        to: toEmail,
        subject,
        text,
        senderIndex: assignedSenderIndex,
        meta: { firstName: person.firstName || "", company: person.company || "" },
      });
    }
  }

  if (process.argv.includes("--dry-run") && !process.argv.includes("--followup")) {
    console.log("DRY-RUN: prepared jobs (no SMTP calls):");
    jobs.forEach((job, idx) => {
      const senderCfg = senders[job.senderIndex % senders.length];
      const senderUser = process.env[senderCfg.fromEmailEnv] || `<env:${senderCfg.fromEmailEnv}>`;
      console.log(`${idx + 1}. to=${job.to}, sender=${senderUser} (${senderCfg.fromEmailEnv}), subject=${job.subject}`);
    });
    return;
  }

  // Parse delay from command-line argument (e.g., --delay=2h or --delay=120m)
  function parseDelay() {
    const delayArg = process.argv.find(arg => arg.startsWith("--delay="));
    if (!delayArg) return 0;

    const delayStr = delayArg.replace("--delay=", "").trim();
    if (delayStr.endsWith("h")) {
      return parseInt(delayStr) * 60 * 60 * 1000; // hours to milliseconds
    } else if (delayStr.endsWith("m")) {
      return parseInt(delayStr) * 60 * 1000; // minutes to milliseconds
    } else if (delayStr.endsWith("s")) {
      return parseInt(delayStr) * 1000; // seconds to milliseconds
    } else {
      return parseInt(delayStr) * 1000; // default to seconds
    }
  }

  const delayMs = parseDelay();
  if (delayMs > 0) {
    const delaySeconds = Math.round(delayMs / 1000);
    const sendTime = new Date(Date.now() + delayMs);
    console.log(`⏰ Scheduling email send in ${delaySeconds} seconds (at ${sendTime.toLocaleString()})`);
    console.log(`📧 Will send ${jobs.length} email(s)...`);
    await new Promise(resolve => setTimeout(resolve, delayMs));
    console.log(`✉️ Now sending emails...`);
  }

  // If follow-up mode requested, send follow-ups for previously sent recipients
  if (process.argv.includes("--followup")) {
    const followupDaysArg = process.argv.find((a) => a.startsWith("--followup-days="));
    const followupTimeStr = followupDaysArg ? followupDaysArg.replace("--followup-days=", "") : "2d";
    const minAgeMs = parseTimeToMs(followupTimeStr) || (2 * 24 * 60 * 60 * 1000);

    const sentLogFile = path.join(__dirname, "..", "logs", "sent.log");
    const followLogFile = path.join(__dirname, "..", "logs", "followups.log");
    const repliedFile = path.join(__dirname, "..", "logs", "replied.log");

    const alreadyFollowed = new Set();
    if (fs.existsSync(followLogFile)) {
      for (const ln of fs.readFileSync(followLogFile, "utf8").split(/\r?\n/).filter(Boolean)) {
        try { alreadyFollowed.add(JSON.parse(ln).to); } catch (e) {}
      }
    }

    const replied = new Set();
    if (fs.existsSync(repliedFile)) {
      for (const ln of fs.readFileSync(repliedFile, "utf8").split(/\r?\n/).filter(Boolean)) {
        replied.add(ln.trim().toLowerCase());
      }
    }

    if (process.argv.includes("--check-replies")) {
      console.log("Checking mailbox for replies via IMAP...");
      try {
        const sinceDate = new Date(Date.now() - Math.max(minAgeMs, 7 * 24 * 60 * 60 * 1000));
        const found = await checkRepliesAndUpdate(repliedFile, sinceDate);
        if (found && found.size) console.log(`Detected ${found.size} replied address(es) and appended to ${repliedFile}`);
      } catch (e) {
        console.error("IMAP check failed:", e?.message || e);
      }

      // reload replied set after IMAP check
      replied.clear();
      if (fs.existsSync(repliedFile)) {
        for (const ln of fs.readFileSync(repliedFile, "utf8").split(/\r?\n/).filter(Boolean)) {
          replied.add(ln.trim().toLowerCase());
        }
      }
    }

    // Build a map of sender email -> senderIndex
    const senderEmailToIdx = {};
    for (let i = 0; i < senders.length; i++) {
      const envVar = senders[i].fromEmailEnv;
      const email = process.env[envVar];
      if (email) senderEmailToIdx[email.toLowerCase()] = i;
    }

    // Build follow-up jobs, but deduplicate by recipient keeping the most recent send
    const followJobs = [];
    const latestByTo = new Map();
    if (fs.existsSync(sentLogFile)) {
      for (const ln of fs.readFileSync(sentLogFile, "utf8").split(/\r?\n/).filter(Boolean)) {
        try {
          const obj = JSON.parse(ln);
          const to = (obj.to || "").toLowerCase();
          const ts = new Date(obj.ts).getTime();
          if (!to) continue;
          if (alreadyFollowed.has(to)) continue;
          if (replied.has(to)) continue;
          if (!process.argv.includes("--force-followup") && Date.now() - ts < minAgeMs) continue; // not old enough (unless forced)

          // build follow-up template
          const gen = followTpl.generateFollowUpTemplate();
          const meta = Object.assign({}, obj.meta || {}, { recipientEmail: to, senderName: obj.sender || "" });
          const tpl = gen(meta);

          // Reuse the same sender from original send
          const origSenderEmail = (obj.sender || "").toLowerCase();
          const senderIdx = senderEmailToIdx[origSenderEmail];

          const entry = {
            to,
            ts,
            subject: tpl.subject || "",
            text: tpl.body || "",
            meta,
            senderIndex: senderIdx !== undefined ? senderIdx : 0,
          };

          const prev = latestByTo.get(to);
          if (!prev || entry.ts > prev.ts) {
            latestByTo.set(to, entry);
          }
        } catch (e) {
          // ignore parse errors
        }
      }
    }

    // Convert map to array, sorted by original send time ascending
    for (const v of Array.from(latestByTo.values()).sort((a, b) => a.ts - b.ts)) {
      // remove ts from job object before sending
      const { ts, ...job } = v;
      followJobs.push(job);
    }

    if (followJobs.length === 0) {
      console.log("No follow-ups to send (none older than specified threshold or already followed/replied).\n");
      return;
    }

    if (process.argv.includes("--dry-run")) {
      console.log("DRY-RUN: prepared follow-up jobs (no SMTP calls):");
      followJobs.forEach((job, idx) => {
        console.log(`${idx + 1}. to=${job.to}, subject=${job.subject}`);
      });
      return;
    }

    console.log(`Preparing to send ${followJobs.length} follow-up(s) (follow-up-days=${followupTimeStr}).`);
    const followResult = await sendBatch({ senders, jobs: followJobs, onSent: null });

    // append followup log
    const logsDir = path.join(__dirname, "..", "logs");
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
    for (const s of followResult.sent) {
      fs.appendFileSync(followLogFile, JSON.stringify({ ts: new Date().toISOString(), to: s }) + "\n", "utf8");
    }

    if (followResult.failed && followResult.failed.length) {
      console.log(`Some follow-ups failed: ${followResult.failed.length}`);
    }

    return;
  }

  const result = await sendBatch({ senders, jobs, onSent: removeRecipient });

  // Optionally schedule follow-up run via OS scheduler (Windows Task Scheduler)
  function parseScheduleFollowupDays() {
    const arg = process.argv.find(a => a.startsWith("--schedule-followup-days="));
    if (!arg) return 0;
    const timeStr = arg.replace("--schedule-followup-days=", "");
    const ms = parseTimeToMs(timeStr);
    return ms > 0 ? ms : 0;
  }

  const scheduleMs = parseScheduleFollowupDays();
  if (scheduleMs > 0) {
    if (process.platform !== "win32") {
      console.log("Scheduling follow-up is only automated for Windows via Task Scheduler. Please schedule manually on your platform.");
    } else {
      try {
        const runAt = new Date(Date.now() + scheduleMs);
        // Format using local time (not UTC)
        const hh = String(runAt.getHours()).padStart(2, "0");
        const mm = String(runAt.getMinutes()).padStart(2, "0");
        const ss = String(runAt.getSeconds()).padStart(2, "0");
        const sd = String(runAt.getMonth() + 1).padStart(2, "0") + "/" + String(runAt.getDate()).padStart(2, "0") + "/" + runAt.getFullYear();

        const taskName = `Finder-Followup-${Date.now()}`;
        // Preserve the original follow-up time string (e.g. "1m", "2h") so the follow-up
        // run uses the intended minimum age/threshold parsing, instead of coercing to days.
        const scheduleArg = process.argv.find(a => a.startsWith("--schedule-followup-days="));
        const followupArgStr = scheduleArg ? scheduleArg.replace("--schedule-followup-days=", "") : `${Math.ceil(scheduleMs / (24 * 60 * 60 * 1000))}d`;
        // Use batch wrapper to ensure correct working directory and env loading
        const batchFile = path.join(__dirname, "..", "run_followup.bat");
        
        // Generate/update batch file with the correct followup-days value
        const batchContent = `@echo off\ncd /d D:\\work\\finder\nnode src/run_send.js --followup --followup-days=${followupArgStr} --check-replies\nexit /b %errorlevel%\n`;
        fs.writeFileSync(batchFile, batchContent, "utf8");

        // Build the /TR argument with proper escaping for cmd.exe, pointing to batch wrapper
        const cmd = `cmd /c "schtasks /Create /SC ONCE /TN "${taskName}" /TR "\\"${batchFile}\\"" /ST ${hh}:${mm}:${ss} /SD ${sd} /F"`;

        childProc.execSync(cmd, { stdio: "inherit", shell: true });
        console.log(`✅ Scheduled Windows task '${taskName}' to run at ${runAt.toLocaleString()} (local time) to send follow-ups.`);
      } catch (err) {
        console.error("Failed to create scheduled task:", err?.message || err);
        console.error("Tip: Try running PowerShell as Administrator and retry.");
      }
    }
  }
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
