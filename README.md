# Macvis — AI English Mentor (B1-B2)

Personal podcast-style English conversation partner (**Macvis**) and learning tracker built with **Express**, **Gemini API**, and **Model Context Protocol (MCP)**.

## Features

- **Podcast-Style Text & Voice Chat**: Practice natural B1-B2 English via text, quick-starter chips, or microphone recording (`audio/webm`) with live timer, **Cancel** button, inline audio playback, automatic spoken transcript, and browser Text-to-Speech replay.
- **Automatic Multi-Model Fallback**: Configured in `src/config/models.js` (`gemini-3.5-flash` primary with automatic fallback to `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon` on `404`/`429`/`500`/`503` high-demand errors).
- **MCP Learning Tracker**: Silently logs genuine grammar mistakes (with grammar topic, formula, and Indonesian explanation) and B1-B2 vocabulary via MCP (`save_learning_note`, `get_session_context`) into `data/progress.json`.
- **Sidebar + History Archive**: Displays the **5 newest** grammar/vocab notes in the right sidebar (or slide-over drawer on mobile) and moves older notes into the **History** (`Older Notes`) modal, with single-card **Copy** / **Delete** and **Clear Tab** confirmation.
- **Themes & Settings**: Switch between **Light**, **Warm**, and **Dark** palettes and manage your `GEMINI_API_KEY` inside the **Settings** modal.

## Project Structure

```text
├── public/                         # Static frontend (HTML5, CSS3, vanilla ES6 JS)
├── src/
│   ├── config/
│   │   ├── env.js                  # Environment & path configuration
│   │   └── models.js               # Gemini model & automatic fallback order
│   ├── mcp/
│   │   └── server.js               # MCP stdio server (save_learning_note, get_session_context)
│   ├── repositories/
│   │   └── progress.repository.js  # Shared JSON persistence for Express & MCP
│   ├── routes/
│   │   └── api.routes.js           # /api/chat and /api/progress endpoints
│   ├── services/
│   │   ├── chat.service.js         # Sliding-window history, transcript parsing & MCP tool loop
│   │   ├── gemini.service.js       # Gemini generateContent client with fallback
│   │   └── mcp.service.js          # MCP stdio client & schema sanitizer
│   ├── utils/
│   │   └── logger.js               # Structured timestamped logger
│   ├── app.js                      # Express app factory
│   └── server.js                   # Application entrypoint
├── tests/                          # Unit tests (node:test)
├── .env.example
└── package.json
```

## Setup & Running

Requires **Node.js 22+** (uses native `--env-file-if-exists` and `node --test`).

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   Fill in `GEMINI_API_KEY` in `.env` (or enter it in the **Settings** modal in the web UI).

3. Start the server:

   ```bash
   npm start
   ```

   For development with auto-reload:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

## Scripts

- `npm start` — Run the Express server and MCP stdio child process (`node --env-file-if-exists=.env src/server.js`).
- `npm run dev` — Run with `node --watch`.
- `npm run mcp` — Run the MCP server standalone over stdio.
- `npm test` — Run unit tests (`node --test tests/*.test.js`).

## API Endpoints

- `GET /api/progress` — Returns saved `level`, `grammarLogs`, and `vocabulary`.
- `DELETE /api/progress/:type/:index` — Deletes a single `grammar` or `vocab` note by index.
- `DELETE /api/progress/:type` — Clears all `grammar`, `vocab`, or `all` notes.
- `POST /api/chat` — Accepts `{ message, apiKey? }` or `{ audioBase64, mimeType?, apiKey? }` and returns `{ reply, transcript? }`.
