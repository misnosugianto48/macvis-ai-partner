# Macvis — AI English Mentor

![Macvis AI Waveform Logo](public/images/MACVIS%20AI%20Waveform%20Logo.png)

[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/) [![Express](https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white)](https://expressjs.com/) [![MCP](https://img.shields.io/badge/MCP-SDK%201.x-1f2937)](https://modelcontextprotocol.io/) [![Gemini API](https://img.shields.io/badge/Gemini-API-4285F4?logo=googlegemini&logoColor=white)](https://ai.google.dev/) [![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)

A personal **B1–B2** English conversation partner and learning tracker built with **Node.js**, **Express**, **Gemini API**, and **Model Context Protocol (MCP)**. Macvis acts like a casual podcast co-host while silently tracking your grammar mistakes and new vocabulary in the background.

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [License](#license)

---

## Features

- **Podcast-Style Conversation** — Natural two-way banter (not rigid Q&A) via text, quick-starter prompts, or **Random Topic**, with a live **Practice Session Timer** and **New Session** reset.
- **Voice Practice & Coaching** — In-browser `MediaRecorder` (`audio/webm`) with live timer, **Cancel** (`Esc` or click), inline audio playback, automatic spoken transcript, and pronunciation/fluency coaching tips.
- **Neural Edge TTS + Fallback** — Speaks replies using `msedge-tts` (`en-US-GuyNeural`, `Aria`, `Jenny`, `en-GB-RyanNeural`, `Sonia` selectable in **Settings**), strips Markdown symbols before synthesis, and automatically falls back to browser `speechSynthesis` if offline.
- **Zero-Token Translation (`EN -> ID`)** — Every Macvis message has an **ID** translate button (`POST /api/translate`) using Google Translate with MyMemory fallback (no Gemini tokens used, cached per bubble).
- **Automatic Multi-Model Fallback** — Rotates through configured Gemini models (`src/config/models.js`) on `404`, `429`, `500`, and `503` high-demand responses.
- **MCP Learning Tracker** — Uses MCP tools (`save_learning_note`, `get_session_context`) to log genuine grammar mistakes (with grammar topic, formula, and Indonesian explanation) and B1–B2 vocabulary to `data/progress.json`.
- **Sidebar + History Archive** — Keeps the **5 newest** notes in the sidebar (or mobile slide-over drawer) and moves older notes into the **History** modal with single-item **Copy** / **Delete** and **Clear Tab**.
- **Brand Themes** — Switch between Macvis **Light**, **Warm**, and **Dark** palettes in **Settings** (`localStorage`).

---

## Architecture

```mermaid
flowchart LR
  UI["Web UI (Vanilla HTML/CSS/JS)"] -->|POST /api/chat| API["Express Router (Zod)"]
  UI -->|POST /api/tts| TTS["TTS Service (msedge-tts)"]
  UI -->|POST /api/translate| TR["Translate Service (Google + MyMemory)"]
  UI -->|GET / DELETE /api/progress| Repo["Progress Repository (data/progress.json)"]
  API --> Chat["Chat Service (History + Tool Loop)"]
  Chat --> Gemini["Gemini Service (Auto Fallback)"]
  Chat --> MCPClient["MCP Client (stdio)"]
  MCPClient --> MCPServer["MCP Server (src/mcp/server.js)"]
  MCPServer --> Repo
```

---

## Getting Started

### Prerequisites

- **Node.js 22+** (uses built-in `--env-file-if-exists` and `node --test`)
- A **Gemini API Key** from [Google AI Studio](https://aistudio.google.com/)

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template and add your API key
cp .env.example .env

# 3. Start the server
npm start
```

Open `http://localhost:3000` in your browser. You can also set or override your Gemini API key anytime in the **Settings** modal.

### Available Scripts

| Script | Command | Description |
| --- | --- | --- |
| `npm start` | `node --env-file-if-exists=.env src/server.js` | Start Express server and MCP stdio server |
| `npm run dev` | `node --watch --env-file-if-exists=.env src/server.js` | Development mode with auto-reload |
| `npm run mcp` | `node src/mcp/server.js` | Run MCP server standalone over stdio |
| `npm test` | `node --test tests/*.test.js` | Run unit test suite |

---

## Configuration

### Environment Variables (`.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | `""` | Google AI Studio API key (optional if entered in Settings UI) |
| `PORT` | `3000` | HTTP server port |
| `DATA_FILE` | `data/progress.json` | Path to JSON file storing grammar and vocabulary logs |

### Model Fallback Order

Configured in [`src/config/models.js`](src/config/models.js):

1. `gemini-3.5-flash` *(primary)*
2. `gemini-3.5-flash-lite`
3. `gemini-3.8-flash`
4. `gemini-4-hydrogen`
5. `gemini-4-neon`
6. `gemini-4-carbon`

---

## API Reference

| Method | Endpoint | Body / Params | Response |
| --- | --- | --- | --- |
| `POST` | `/api/chat` | `{ message, apiKey? }` or `{ audioBase64, mimeType?, apiKey? }` | `{ reply, transcript?, coaching? }` |
| `POST` | `/api/chat/reset` | — | `{ ok: true }` |
| `POST` | `/api/tts` | `{ text, voice? }` | `audio/mpeg` stream |
| `POST` | `/api/translate` | `{ text, from?, to? }` | `{ translation }` |
| `GET` | `/api/progress` | — | `{ level, grammarLogs, vocabulary }` |
| `DELETE` | `/api/progress/:type/:index` | `type`: `grammar` \| `vocab`, `index`: `0..N` | Updated progress JSON |
| `DELETE` | `/api/progress/:type` | `type`: `grammar` \| `vocab` \| `all` | Updated progress JSON |

---

## Testing

```bash
npm test
```

Covers API route Zod validation, chat service MCP tool-call loop & audio transcript/coaching extraction, Gemini multi-model fallback, Edge TTS synthesis & Markdown stripping, MCP schema sanitization, and JSON repository persistence.

---

## Project Structure

```text
├── public/                         # Static frontend (HTML5, CSS3, ES6 JS)
├── src/
│   ├── config/
│   │   ├── env.js                  # Environment & filesystem paths
│   │   └── models.js               # Gemini model & fallback list
│   ├── mcp/
│   │   └── server.js               # MCP stdio server (save_learning_note, get_session_context)
│   ├── repositories/
│   │   └── progress.repository.js  # Shared JSON persistence for Express & MCP
│   ├── routes/
│   │   └── api.routes.js           # REST API routes + Zod validation
│   ├── services/
│   │   ├── chat.service.js         # Sliding-window history, transcript parser & MCP loop
│   │   ├── gemini.service.js       # Gemini HTTP client + fallback handler
│   │   ├── mcp.service.js          # MCP stdio client + schema sanitizer
│   │   ├── translate.service.js    # Zero-token EN->ID translator + fallback
│   │   └── tts.service.js          # Edge TTS synthesizer + voice fallback
│   ├── utils/
│   │   └── logger.js               # Structured timestamped logger
│   ├── app.js                      # Express app factory
│   └── server.js                   # Application entrypoint
├── tests/                          # Unit tests (node:test)
├── .env.example
└── package.json
```

---

## License

ISC
