require("dotenv").config();
const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function appendLog(file, obj) {
  ensureDir(path.dirname(file));
  fs.appendFileSync(file, JSON.stringify(obj) + "\n", "utf8");
}

async function sendOne({ senderCfg, to, text, subject = "" }) {
  const user = process.env[senderCfg.fromEmailEnv];
  const pass = process.env[senderCfg.passEnv];

  if (!user || !pass) throw new Error(`Missing env for ${senderCfg.id}`);

  const transporter = nodemailer.createTransport({
    host: senderCfg.host,
    port: senderCfg.port,
    secure: senderCfg.secure,
    auth: { user, pass },
  });

  await transporter.verify();

  const info = await transporter.sendMail({
    from: `${senderCfg.fromName} <${user}>`,
    to,
    subject,
    text,
  });

  return info;
}

async function sendBatch({
  senders,
  jobs,
  delayMin = Number(process.env.DELAY_MIN || 15000),
  delayMax = Number(process.env.DELAY_MAX || 20000),
  maxPerRun = Number(process.env.MAX_SENDS_PER_RUN || 0), // 0 = no limit
  onSent,
}) {
  const sentLog = "logs/sent.log";
  const failLog = "logs/failed.log";

  let sentTotal = 0;
  let senderIdx = 0;
  const sentList = [];
  const failedList = [];

  for (const job of jobs) {
    if (maxPerRun > 0 && sentTotal >= maxPerRun) break;

    // If the job already specifies a senderIndex, use that sender for this job.
    // Otherwise fall back to round-robin and advance the sender index.
    let senderCfg;
    if (typeof job.senderIndex === "number") {
      senderCfg = senders[job.senderIndex % senders.length];
    } else {
      senderCfg = senders[senderIdx % senders.length];
      senderIdx++;
    }

    try {
      const info = await sendOne({ senderCfg, ...job });
      sentTotal++;
      sentList.push(job.to);

      appendLog(sentLog, {
        ts: new Date().toISOString(),
        sender: process.env[senderCfg.fromEmailEnv],
        to: job.to,
        messageId: info.messageId,
        subject: job.subject || "",
        meta: job.meta || null,
      });

      console.log(`✅ Sent -> ${job.to} via ${process.env[senderCfg.fromEmailEnv]}`);
      if (typeof onSent === "function") {
        try {
          onSent(job.to);
        } catch (cbErr) {
          console.error("onSent callback error:", cbErr?.message || cbErr);
        }
      }
    } catch (err) {
      appendLog(failLog, {
        ts: new Date().toISOString(),
        sender: process.env[senderCfg.fromEmailEnv],
        to: job.to,
        error: err?.message || String(err),
      });
      failedList.push({ to: job.to, error: err?.message || String(err) });
      console.log(`❌ Failed -> ${job.to}: ${err?.message || err}`);
    }

    await sleep(randInt(delayMin, delayMax));
  }

  console.log(`\nDone. Sent ${sentTotal}/${jobs.length}`);

  return { sent: sentList, failed: failedList };
}

module.exports = { sendBatch };
