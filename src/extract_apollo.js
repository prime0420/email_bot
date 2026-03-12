require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { parse } = require("csv-parse/sync");

/**
 * Extracts First Name, Company and Email from Contactout/ContactOut CSV export
 * - auto-detects common header names (e.g. "First Name", "Company Name", "Email")
 * - picks the first valid email from common email columns
 * - writes `extracted_contacts.txt` (CSV) and `extracted_contacts.json`
 * Usage: node src/extract_contactout.js <csv_file_path>
 */
function extractContactoutData(csvFilePath) {
  try {
    // Read the CSV file
    const csvContent = fs.readFileSync(csvFilePath, "utf-8");

    // Parse CSV with headers
    const records = parse(csvContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const firstNameKeys = ["First Name", "First", "Given Name", "Given", "Name"];
    const companyKeys = ["Company Name for Emails", "Company Name", "Company", "Organization"];
    const emailKeys = [
      "Email",
      "email",
      "Personal Email",
      "Work Email",
      "Primary Email",
      "Secondary Email",
      "Tertiary Email",
      "Secondary Email",
    ];

    function getFirst(record, keys) {
      for (const k of keys) {
        if (Object.prototype.hasOwnProperty.call(record, k)) {
          const v = (record[k] || "").toString();
          if (v && v.trim()) return v.trim();
        }
      }
      return "";
    }

    function pickEmail(record) {
      // Check known email fields in order and also split on common separators
      for (const k of emailKeys) {
        if (Object.prototype.hasOwnProperty.call(record, k)) {
          const raw = (record[k] || "").toString();
          if (!raw) continue;
          // split by ; or , and spaces
          const parts = raw.split(/[;,\s]+/).map((p) => p.trim()).filter(Boolean);
          for (const p of parts) {
            if (p.includes("@")) return p;
          }
        }
      }
      // Fallback: look through all values for something that looks like an email
      for (const v of Object.values(record)) {
        const s = (v || "").toString();
        if (s.includes("@")) {
          const parts = s.split(/[;,\s]+/).map((p) => p.trim()).filter(Boolean);
          for (const p of parts) if (p.includes("@")) return p;
        }
      }
      return "";
    }

    const extracted = [];

    for (const record of records) {
      const firstName = getFirst(record, firstNameKeys);
      const company = getFirst(record, companyKeys);
      const email = pickEmail(record);

      // include if we have first name and an email
      if (firstName && email) {
        extracted.push({ firstName, company, email });
      }
    }

    return extracted;
  } catch (error) {
    console.error("Error processing CSV file:", error.message);
    throw error;
  }
}

function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log("Usage: node src/extract_contactout.js <csv_file_path>");
    console.log("\nExample: node src/extract_contactout.js contacts.csv");
    process.exit(1);
  }

  const csvFilePath = args[0];
  
  // Check if file exists
  if (!fs.existsSync(csvFilePath)) {
    console.error(`Error: File not found: ${csvFilePath}`);
    process.exit(1);
  }

  console.log(`Processing CSV file: ${csvFilePath}\n`);

  try {
    const extracted = extractContactoutData(csvFilePath);
    
    console.log(`Found ${extracted.length} records with First Name and Email:\n`);
    
    // Display results
    console.log("First Name | Company | Email");
    console.log("-".repeat(80));
    
    extracted.forEach((record) => {
      const company = record.company || "(empty)";
      console.log(`${record.firstName.padEnd(15)} | ${company.padEnd(20)} | ${record.email}`);
    });

    // Save to recipients.txt (backwards compatibility) — simple comma+space format
    const recipientsFile = path.join(__dirname, "..", "recipients.txt");
    const recipientsContent = extracted
      .map((record) => {
        const parts = [record.firstName];
        if (record.company) parts.push(record.company);
        parts.push(record.email);
        return parts.join(", ");
      })
      .join("\n");

    fs.writeFileSync(recipientsFile, recipientsContent, "utf-8");
    console.log(`\n✓ Results saved to: ${recipientsFile}`);

    // Save CSV-style extracted_contacts.txt with header and proper quoting
    function csvEscape(s) {
      if (!s) return "";
      const str = s.toString();
      if (str.includes('"')) return '"' + str.replace(/"/g, '""') + '"';
      if (str.includes(",") || str.includes("\n")) return '"' + str + '"';
      return str;
    }

    const extractedCsvFile = path.join(__dirname, "..", "extracted_contacts.txt");
    const extractedCsvContent = [
      "First Name,Company,Email",
      ...extracted.map((r) => `${csvEscape(r.firstName)},${csvEscape(r.company)},${csvEscape(r.email)}`),
    ].join("\n");

    fs.writeFileSync(extractedCsvFile, extractedCsvContent, "utf-8");
    console.log(`✓ CSV results saved to: ${extractedCsvFile}`);

    // Also save as JSON for easier programmatic use
    const jsonOutputFile = path.join(__dirname, "..", "extracted_contacts.json");
    fs.writeFileSync(jsonOutputFile, JSON.stringify(extracted, null, 2), "utf-8");
    console.log(`✓ JSON results saved to: ${jsonOutputFile}`);

    // Statistics
    const withCompany = extracted.filter((r) => r.company).length;
    const withoutCompany = extracted.length - withCompany;
    console.log(`\nStatistics:`);
    console.log(`  Total records: ${extracted.length}`);
    console.log(`  With company name: ${withCompany}`);
    console.log(`  Without company name: ${withoutCompany}`);
  } catch (error) {
    console.error("Error:", error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { extractContactoutData };

