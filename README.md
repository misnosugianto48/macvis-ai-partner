# AI English Mentor (B1–B2)

Personal English conversation partner and learning tracker built with **Express**, **Gemini API**, and **Model Context Protocol (MCP)**.

## Features

- **Natural Text & Voice Chat**: Practice English via text or microphone recording (`audio/webm`), with optional browser Text-to-Speech replies.
- **MCP Learning Tracker**: Automatically logs grammar corrections and B1–B2 vocabulary via MCP tools (`save_learning_note`, `get_session_context`) into `data/progress.json`.
- **Random Topic Generator**: Pulls casual conversation topics and your recent grammar mistakes for natural reinforcement.

## Project Structure

```text
├── public/                     # Static frontend (HTML, CSS, vanilla JS)
├── src/
│   ├── config/
│   │   └── env.js              # Centralized environment & path configuration
│   ├── mcp/
│   │   └── server.js           # MCP stdio server (save_learning_note, get_session_context)
│   ├── repositories/
│   │   └── progress.repository.js  # Shared JSON persistence for Express & MCP
│   ├── routes/
│   │   └── api.routes.js       # /api/chat and /api/progress endpoints
│   ├── services/
│   │   ├── chat.service.js     # Sliding-window history & MCP tool-call loop
│   │   ├── gemini.service.js   # Gemini generateContent HTTP client
│   │   └── mcp.service.js      # MCP stdio client & tool dispatcher
│   ├── app.js                  # Express app factory
│   └── server.js               # Application entrypoint
├── tests/                      # Unit tests (node:test)
├── .env.example
└── package.json
```

## Setup & Running

1. Install dependencies:

   ```bash
   npm install
   ```

2. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   Fill in `GEMINI_API_KEY` in `.env` (or enter it directly in the web UI header).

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

- `npm start` — Run the Express server and MCP stdio child process.
- `npm run dev` — Run with `node --watch`.
- `npm run mcp` — Run the MCP server standalone over stdio.
- `npm test` — Run unit tests (`node --test`).

## API Endpoints

- `GET /api/progress` — Returns saved `level`, `grammarLogs`, and `vocabulary`.
- `POST /api/chat` — Accepts `{ message, apiKey? }` or `{ audioBase64, mimeType?, apiKey? }` and returns `{ reply }`.
