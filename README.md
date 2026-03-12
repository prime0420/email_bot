# ContactOut Email Finder

Small utility to extract revealed email addresses from ContactOut profiles and save Gmail addresses to CSV.

Setup

1. Install dependencies:

```powershell
npm install
```

2. Copy `.env.example` to `.env` and fill in either `CONTACTOUT_EMAIL`/`CONTACTOUT_PASSWORD` for login, or `COOKIE_CONTACTOUT` to reuse an existing session.

3. Create a `profiles.txt` file listing ContactOut profile URLs (one per line), or set `INPUT_PROFILES` in `.env`.

Run

```powershell
npm run extract
```

Notes and safety

- Only use this tool with accounts you own and for recipients you are allowed to contact.
- Respect ContactOut terms of service and anti-spam laws.
- This script includes delays and simple rate limiting, but you should tune conservatively.
