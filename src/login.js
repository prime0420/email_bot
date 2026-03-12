require('dotenv').config();
const fs = require('fs');
const puppeteer = require('puppeteer');

const CONTACTOUT_EMAIL = process.env.CONTACTOUT_EMAIL || '';
const CONTACTOUT_PASSWORD = process.env.CONTACTOUT_PASSWORD || '';
const CHROME_USER_DATA_DIR = process.env.CHROME_USER_DATA_DIR || '';
const HEADLESS = (process.env.HEADLESS || 'false') === 'true';
const SEARCH_URL = process.env.SEARCH_URL || '';
const PAGE_LIMIT = parseInt(process.env.PAGE_LIMIT || '3', 10);
const OUTPUT_TXT = process.env.OUTPUT_TXT || 'found_emails.txt';
const DELAY_MIN = parseInt(2000);
const DELAY_MAX = parseInt(5000);
const MAX_EMAILS = parseInt(process.env.MAX_EMAILS || '0', 10) || 0;
const KEEP_BROWSER_OPEN = (process.env.KEEP_BROWSER_OPEN || 'true') === 'true';

function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }
function randDelay() { return Math.floor(Math.random() * (DELAY_MAX - DELAY_MIN + 1)) + DELAY_MIN; }

function extractEmailsFromText(text){
  const emailRegex = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
  const matches = text.match(emailRegex) || [];
  return matches.map(m => m.trim()).filter(m => !m.includes('*'));
}

async function run() {
  const launchOptions = { headless: !HEADLESS, args: ['--no-sandbox'] };
  if (CHROME_USER_DATA_DIR) launchOptions.userDataDir = CHROME_USER_DATA_DIR;
  const browser = await puppeteer.launch(launchOptions);
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 800 });

  console.log('Opening ContactOut login:', 'https://contactout.com/login');
  await page.goto('https://contactout.com/login', { waitUntil: 'networkidle2', timeout: 12000 }).catch(() => {});

  // Try to autofill credentials if present
  if (CONTACTOUT_EMAIL && CONTACTOUT_PASSWORD) {
    try {
      const emailSel = await page.evaluate(() => {
        const candidates = ['input[type=email]', 'input[name=email]', '#email', 'input[name=username]'];
        for (const s of candidates) if (document.querySelector(s)) return s;
        return null;
      });
      if (emailSel) {
        await page.focus(emailSel);
        await page.click(emailSel, { clickCount: 3 });
        await page.type(emailSel, CONTACTOUT_EMAIL, { delay: 50 });
      }

      const passSel = await page.evaluate(() => {
        const candidates = ['input[type=password]', 'input[name=password]', '#password'];
        for (const s of candidates) if (document.querySelector(s)) return s;
        return null;
      });
      if (passSel) {
        await page.focus(passSel);
        await page.type(passSel, CONTACTOUT_PASSWORD, { delay: 50 });
      }

      // Attempt to submit
      await Promise.all([
        page.click('button[type=submit]').catch(() => {}),
        page.click('button:has-text("Log in")').catch(() => {}),
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 5000 }).catch(() => {})
      ]);
    } catch (e) {
      console.warn('Autofill/submit attempt failed:', e.message);
    }
  }

  // If a SEARCH_URL is provided, crawl search results and collect gmail addresses
  console.log('Search URL results for email addresses...', SEARCH_URL);
  // load any previously found emails to avoid duplicates and append new ones as discovered
  const found = new Set();
  let initialCount = 0;
  if (fs.existsSync(OUTPUT_TXT)) {
    try {
      const prev = fs.readFileSync(OUTPUT_TXT, 'utf8')
        .split(/\r?\n/)
        .map(x => x.trim())
        .filter(Boolean);
      for (const line of prev) {
        // each line may contain multiple emails separated by commas/semicolons
        const parts = line.split(/[,;\s]+/).map(p => p.trim().replace(/[.,]+$/g, ''));
        for (const p of parts) {
          if (p && p.includes('@')) found.add(p.toLowerCase());
        }
      }
      initialCount = found.size;
    } catch (e) {
      // ignore read errors
    }
  }

  function addFound(email) {
    const e = (email || '').toLowerCase().trim();
    if (!e) return;
    if (found.has(e)) return;
    try {
      fs.appendFileSync(OUTPUT_TXT, e + '\n', 'utf8');
      console.log(`Saved ${e} to ${OUTPUT_TXT}`);
      found.add(e);
    } catch (err) {
      console.warn('Failed to save found email:', err?.message || err);
      found.add(e);
    }
  }

  function addFoundProfile(emails, name) {
    if (!emails || !emails.length) return;
    const cleaned = emails
      .map(e => (e || '').toLowerCase().trim().replace(/[.,]+$/g, ''))
      .filter(e => e && e.includes('@'));
    const newOnes = cleaned.filter(e => !found.has(e));
    if (!newOnes.length) return;
    const line = name ? `${name}, ${newOnes.join(', ')}` : newOnes.join(', ');
    try {
      fs.appendFileSync(OUTPUT_TXT, line + '\n', 'utf8');
      console.log(`Saved ${line} to ${OUTPUT_TXT}`);
      for (const e of newOnes) found.add(e);
    } catch (err) {
      console.warn('Failed to save found emails:', err?.message || err);
      for (const e of newOnes) found.add(e);
    }
  }
  if (SEARCH_URL) {
    console.log('Starting search crawl from:', SEARCH_URL);
    try {
      let nextUrl = SEARCH_URL;
      let pageNum = 1;

      while (nextUrl && (PAGE_LIMIT <= 0 || pageNum <= PAGE_LIMIT)) {
        console.log(`Visiting search page ${pageNum}: ${nextUrl}`);
        await page.goto(nextUrl, { waitUntil: 'networkidle2', timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(1000 + Math.floor(Math.random() * 1000));

        const viewButtons = await page.$x("//button[contains(translate(., 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'abcdefghijklmnopqrstuvwxyz'), 'view email') or contains(., 'View email')]").catch(() => []);

        for (const btn of viewButtons) {
          if (MAX_EMAILS > 0 && found.size >= MAX_EMAILS) break;
          try {
            await btn.click().catch(() => {});
            await page.waitForTimeout(300);
            const info = await page.evaluate(el => {
              const anc = el.closest('div') || el.closest('li') || el.parentElement;
              const text = (anc && anc.innerText) || (el.parentElement && el.parentElement.innerText) || document.body.innerText;
              const nameEl = anc && (anc.querySelector('h4, h3, strong, [data-testid="profile-name"]') || anc.querySelector('a') || anc.querySelector('header'));
              const name = nameEl && nameEl.textContent ? nameEl.textContent.trim() : '';
              return { text, name };
            }, btn);

            const emails = extractEmailsFromText(info.text || '');
            if (emails && emails.length) addFoundProfile(emails, info.name);
          } catch (err) {
            // ignore individual button errors
          }
        }

        const nextAnchor = await page.$('a[rel="next"]').catch(() => null);
        if (nextAnchor) {
          const href = await page.evaluate(a => a.href, nextAnchor).catch(() => null);
          nextUrl = href || null;
        } else {
          try {
            const u = new URL(nextUrl);
            const qp = u.searchParams.get('page');
            const nextPageNum = qp ? String(Number(qp) + 1) : String(pageNum + 1);
            u.searchParams.set('page', nextPageNum);
            nextUrl = u.toString();
          } catch (e) {
            nextUrl = null;
          }
        }

        pageNum++;
        if (MAX_EMAILS > 0 && found.size >= MAX_EMAILS) break;
      }
    } catch (e) {
      console.warn('Search crawl failed:', e.message);
    }

    const finalCount = found.size;
    const newCount = finalCount - initialCount;
    if (newCount > 0) {
      console.log(`Added ${newCount} new email address(es) to ${OUTPUT_TXT} (total ${finalCount})`);
    } else {
      console.log('No new email addresses found.');
    }
  }

  console.log('Collecting cookies...');
  const cookies = await page.cookies();
  const cookieString = cookies.map(c => `${c.name}=${c.value}`).join('; ');
  fs.writeFileSync('cookie.txt', cookieString, 'utf8');
  console.log('Wrote cookie.txt — paste its contents into COOKIE_CONTACTOUT in .env if desired.');

  if (!KEEP_BROWSER_OPEN) {
    await browser.close();
  } else {
    console.log('Keeping browser open (KEEP_BROWSER_OPEN=true) — not calling browser.close()');
  }
  return cookieString;
}

if (require.main === module) {
  run().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
}

module.exports = { run };
