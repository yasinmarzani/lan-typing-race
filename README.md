# LAN Typing Race

A bilingual (**Persian / فارسی** and **English**) multiplayer typing competition platform with a classic Windows 98 retro desktop interface, server-authoritative Socket.IO racing, local SQLite persistence, and effortless LAN or public internet play.

## Features

- **First-Class Bilingual Typing Engine (Persian RTL & English LTR)**
  - Native RTL layout (`dir="rtl"` + `unicode-bidi: isolate`) with intact Persian contextual cursive letter shaping.
  - Full **ZWNJ half-space (`U+200C`)** support with visual caret indicator and `Shift+Space` shortcut.
  - Automatic comparison normalization for Arabic/Persian Yeh (`ي`/`ی`) and Kaf (`ك`/`ک`), NFC normalization, and configurable numeral normalization (`۰-۹`, `٠-٩`, `0-9`) without altering displayed text.
  - Full IME / composition event support (`compositionstart`, `compositionend`, `input`), plus `Backspace` and `Ctrl+Backspace`.
  - Independent **UI language toggle** (English LTR / فارسی RTL) separate from the race passage language.
- **Server-Authoritative Multiplayer (Socket.IO)**
  - Configurable room capacity (default 8 players, supports 32+).
  - Public and Private rooms, 6-character cryptographic room codes, shareable invite links (`/?room=CODE`), public room browser, and quick public matchmaking.
  - Spectator mode for late joiners or watchers.
  - Server-side `TypingEngine` validation with sequence numbers, rate limiting, and anti-cheat checks (client-reported WPM/progress spoofing is rejected).
  - Reconnection resilience with secure guest session tokens and a configurable grace period (disconnecting does not abort the race for other players), automatic host migration, and one-click Rematch.
- **Game Modes**
  - Multiplayer Room, Public Matchmaking, Solo Practice, Time Trial (15s / 30s / 60s / 120s), Daily Challenge, Custom Passage, and Head-to-Head (1v1).
- **Statistics & Competitive Progression**
  - Live and post-race WPM (5 characters = 1 standard word), Raw WPM, language-neutral CPM, Accuracy, Error Rate, Consistency, Correct/Incorrect keystrokes, and Elapsed Time.
  - Global, Daily, and Weekly leaderboards persisted in SQLite.
  - Persistent guest profiles with XP, Levels, Elo Rating, Daily Streaks, Win/Loss records, Head-to-Head stats, Race History, and Unlockable Achievements.
- **Retro Windows 98 Aesthetics + Optional Dark Theme**
  - Crisp pixel-art race cars moving smoothly along checkered lanes, authentic Win98 bevels, toggleable Web Audio API retro sound effects, and a Dark Retro theme.

## Prerequisites

- **Node.js 22+** (uses built-in `node:sqlite` — no C++ compiler or native addons required)
- **npm**

## Installation

```bash
npm install
```

## Database Setup & Content Ingestion

Initialize and seed the local SQLite database (`data/racer.sqlite`):

```bash
npm run db:migrate
npm run db:seed
```

To optionally import additional open-licensed passages from Wikipedia (English & Persian, `CC BY-SA 4.0`) or a local Tatoeba TSV export (`CC BY 2.0 FR`):

```bash
# Import curated summaries from English & Persian Wikipedia
npm run db:import

# Import from a downloaded Tatoeba sentences.tsv file
node server/content/importer.js --source=tatoeba --file=./sentences.tsv --lang=fa --topic=conversation
```

> Note: The server automatically runs idempotent migrations and seeds the database on startup if empty.

## Running Locally

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

Open `http://localhost:3000` in your browser.

## Playing Over a Local Network (LAN)

1. Start the server on the host computer (`npm start`). By default it binds to `0.0.0.0:3000`.
2. Check the terminal output or click **LAN Info** inside the app to see your machine's local IP address (for example, `http://192.168.1.42:3000`).
3. Ensure your host firewall allows inbound TCP traffic on port `3000` (or your configured `PORT`).
4. On any other computer, tablet, or phone connected to the **same Wi-Fi or Ethernet router**, open that URL in a browser.
5. Create a room and share the 6-character code or click **Copy Invite** to send the direct room link.

## Public Internet Deployment

Localhost (`127.0.0.1`) and private LAN IPs (`192.168.x.x`, `10.x.x.x`) are only reachable inside your local network. To allow players from different networks over the internet:

1. Deploy this Node.js app to a host that supports persistent WebSockets (Socket.IO) and a writable disk volume for SQLite (e.g., a VPS with Nginx/Caddy reverse proxy, Fly.io, Railway, Render, or Cloud Run with session affinity).
2. Configure environment variables (see `.env.example`):
   - `PORT` — HTTP/WebSocket listening port (default `3000`)
   - `HOST` — Bind address (default `0.0.0.0`)
   - `DB_PATH` — Persistent path for `racer.sqlite`
   - `CORS_ORIGIN` — Optional comma-separated allowed origins if serving cross-origin
   - `DEFAULT_MAX_PLAYERS` — Default room capacity (default `8`)
   - `RECONNECT_GRACE_MS` — Disconnection seat grace window in ms (default `30000`)
3. Enable HTTPS/WSS through your reverse proxy or platform TLS terminator.

## Running Tests & Verification

```bash
# Run legacy engine tests + bilingual, database, and multiplayer integration test suites
npm test

# Verify syntax across all JS modules
npm run lint
```

## Dataset Sources, Licenses & Attribution

Every passage stored in SQLite tracks its `source_id`, `author`, `license`, and `attribution_url`, and displays attribution in post-race results and under **Help → Dataset Licenses & Attribution**:

| Source | Languages | License | Attribution / Provenance |
| --- | --- | --- | --- |
| **LAN Typing Race Original Bilingual Corpus** (bundled seed) | EN, FA | **CC0 1.0 Universal** | Original educational and conversational passages across 9 topics (`science`, `technology`, `programming`, `philosophy`, `literature`, `history`, `psychology`, `general`, `conversation`). |
| **Wikipedia** (optional live importer via Wikimedia REST API) | EN, FA | **CC BY-SA 4.0** | Attributed to Wikipedia contributors with direct article URL per passage (`en.wikipedia.org` / `fa.wikipedia.org`). |
| **Tatoeba Project** (optional TSV importer) | EN, FA | **CC BY 2.0 FR** | Community-contributed sentences attributed to Tatoeba Project contributors (`tatoeba.org/en/downloads`). |

### Fonts
- **Vazirmatn** (SIL Open Font License 1.1) for Persian UI and RTL typing passages.
- **JetBrains Mono** (SIL Open Font License 1.1) for English typing and tabular numeric readouts.
