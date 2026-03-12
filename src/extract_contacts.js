const fs = require('fs');
const path = require('path');

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (!inQuotes && ch === ',') {
      row.push(cur);
      cur = '';
      continue;
    }
    if (!inQuotes && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur !== '' || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

function csvEscape(s) {
  if (s == null) return '';
  s = String(s);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const csvPath = path.join(process.cwd(), 'contact.csv');
const outPath = path.join(process.cwd(), 'extracted_contacts.txt');

if (!fs.existsSync(csvPath)) {
  console.error('contact.csv not found at', csvPath);
  process.exit(1);
}

const raw = fs.readFileSync(csvPath, 'utf8');
const rows = parseCSV(raw);
if (!rows.length) {
  console.error('No rows parsed from CSV');
  process.exit(1);
}

const header = rows[0].map(h => (h || '').trim());
const idxFirst = header.findIndex(h => /first\s*name/i.test(h));
const idxCompany = header.findIndex(h => /company/i.test(h));

const emailRegex = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const outputRows = [];
let maxEmails = 0;

for (let r = 1; r < rows.length; r++) {
  const row = rows[r];
  // join entire row text to find emails anywhere in the row
  const rowText = row.join(' ');
  const emails = (rowText.match(emailRegex) || []).map(e => e.trim());
  // dedupe while preserving order
  const seen = new Set();
  const unique = [];
  for (const e of emails) if (!seen.has(e)) { seen.add(e); unique.push(e); }

  // Skip if no emails
  if (unique.length === 0) continue;

  if (unique.length > maxEmails) maxEmails = unique.length;

  const firstName = (idxFirst >= 0 ? row[idxFirst] : '') || '';
  const company = (idxCompany >= 0 ? row[idxCompany] : '') || '';

  outputRows.push({ firstName: firstName.trim(), company: company.trim(), emails: unique });
}

// build header with dynamic number of email columns
const emailCols = [];
for (let i = 1; i <= Math.max(1, maxEmails); i++) emailCols.push('Email' + i);
const outHeader = ['First Name', 'Company', ...emailCols].join(',') + '\n';

const lines = [outHeader];
for (const r of outputRows) {
  const cells = [csvEscape(r.firstName), csvEscape(r.company)];
  // Only add email cells for the emails this person actually has
  for (let i = 0; i < r.emails.length; i++) cells.push(csvEscape(r.emails[i]));
  lines.push(cells.join(',') + '\n');
}


fs.writeFileSync(outPath, lines.join(''), 'utf8');
console.log('Wrote', outPath);
