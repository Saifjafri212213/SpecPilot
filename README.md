# SpecPilot

**AI-powered software planning and specification workspace.**

SpecPilot turns a software project brief into an editable technical plan: prioritized requirements, user stories, database design, API contracts, a technology stack, risks, and a development roadmap. It is an individual Assignment 8 project by Saif Ullah Jafri.

## Get the source

```bash
git clone https://github.com/Saifjafri212213/SpecPilot.git
cd SpecPilot
```

The repository contains the unpacked project files. Follow the installation instructions below.

## Problem statement

Freelancers, small development teams and computer science students frequently receive incomplete project requirements. Converting a description into an implementable plan takes time, and overlooked requirements can lead to rework. A structured specification provides a shared starting point before implementation.

SpecPilot assists with this planning process. It produces draft recommendations for review; it does not execute code, make deployments, or claim that generated designs are production-ready.

## Startup inspiration and funding reference

[LightSprint](https://lightsprint.ai/) announced a **$6.1 million seed round on 13 October 2026**, led by 645 Ventures with participation from Y Combinator and other investors. The date falls inside the assignment's six-month research window (18 June–18 December 2026).

- **Problem addressed by the startup:** product and design changes can stall because business teams and engineers must coordinate through repeated handoffs.
- **Target audience:** product managers, designers, operations teams and engineering leaders.
- **Business model:** a team-oriented AI software platform; its published pricing page describes paid workspace/seat and credit options as well as bringing one's own AI key or subscription.
- **Sources:** [Official funding announcement](https://lightsprint.ai/blog/lightsprint-raises-6-1m), [pricing page](https://lightsprint.ai/pricing).

### Originality and scope

SpecPilot focuses on the planning stage rather than modifying an existing codebase. It provides a separate, original interface, independently implemented data model, editing tools, and a roadmap checklist. It does not copy LightSprint's interface, source code, branding, or product workflows.

### Related open-source ecosystem

- [LangChain.js](https://github.com/langchain-ai/langchainjs) — MIT licence ([licence file](https://github.com/langchain-ai/langchainjs/blob/main/LICENSE)). A useful reference for LLM-based application architecture, structured outputs and model orchestration.
- [React](https://github.com/facebook/react) and [Vite](https://github.com/vitejs/vite) — MIT licences. The actual frontend library and build tool.
- [Express](https://github.com/expressjs/express) — MIT licence. The local backend HTTP server.
- [MongoDB Node.js driver](https://github.com/mongodb/node-mongodb-native) — Apache-2.0. Actual storage driver.
- [Lucide](https://github.com/lucide-icons/lucide) — ISC licence. UI icons.

The application calls Gemini directly through its REST API; it does not require LangChain or reuse LightSprint code. Referencing upstream technologies is separate from copying them. Follow applicable dependency licences when distributing.

## Features

- Responsive project dashboard with saved-project counts and progress.
- Create a project from a custom brief or one of three templates.
- Generate a structured specification with Gemini.
- Editable overview, requirements, measurable acceptance criteria, user stories, entities, endpoint definitions, technology choices, roadmap and risks.
- Manual specification creation and a clearly labelled example that can be explored without AI credentials.
- MongoDB-backed project creation, update, deletion, and refresh persistence.
- Roadmap task completion tracking.
- Export the current specification as Markdown or JSON.
- Anonymous private-per-browser workspace: a random HTTP-only cookie scopes database access, so records are not shared in a common public workspace.
- Input/output schema validation, request size bounds, and a daily generation limit to control API usage.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, TypeScript, responsive CSS |
| Backend | Node.js, Express local server, shared Web Request/Response API handlers |
| Database | MongoDB / MongoDB Atlas via native MongoDB driver |
| AI | Gemini Interactions REST API, JSON Schema structured output |
| Testing | Node.js built-in test runner |
| Deployment target | Vercel static frontend + Node.js Functions |
| Version control | Git / GitHub |

## Architecture

```mermaid
flowchart LR
    P[Project brief] --> W[React workspace]
    W --> R[Node.js REST API]
    R --> V[Brief and output validation]
    V --> G[Gemini API]
    G --> V
    V --> M[(MongoDB)]
    M --> W
    W --> E[Markdown / JSON export]
```

```text
index.html                    Vite HTML entry point
src/
  main.tsx                    React root
  styles.css                  Responsive application styles
components/
  workspace.tsx               Dashboard, editor, forms and exports
server/
  api.ts                      Framework-independent Node.js API
  express.mjs                 Express adapter and security headers
  dev.mjs                     Local Vite + Express development server
  start.mjs                   Local production build server
api/
  generate.ts                 Vercel AI generation function
  projects.ts                 Vercel workspace CRUD function
  status.ts                   Vercel non-secret configuration status
lib/
  ai.ts                       Gemini adapter and prompt
  db.ts                       MongoDB connection and operations
  http.ts                     Cookie isolation and request helpers
  spec.ts                     Data types, schema, validation, export
  sample.ts                   Clearly labelled example and templates
tests/
  api.test.ts                  REST API and workspace isolation tests
  spec.test.ts                 Validation and mocked AI adapter tests
docs/
  deployment.md               Deployment and verification guide
  presentation.md             5–10 minute presentation outline
```

## AI implementation

1. The project brief is validated on the server.
2. The backend reserves one request against a deployment-wide daily budget.
3. Gemini receives the brief, instructions, and a JSON Schema defining the specification.
4. The model response is parsed and checked against the same data shape.
5. Valid results are stored in MongoDB and returned to the editor.
6. Users review and edit the result before implementation.

The API key is only used on the server and sent in the provider's authentication header. The request sets `store: false`; users must still avoid submitting confidential data or secrets. The service can make mistakes, so requirements, endpoint semantics, estimates, and schemas must be reviewed by a developer. The example specification is static and is never represented as a live model response.

Documentation: [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output), [Interactions API](https://ai.google.dev/gemini-api/docs/interactions).

## Installation

Prerequisites: Node.js **22.18+**, npm, a running MongoDB instance or Atlas cluster, and a Gemini API key.

```bash
npm ci
# Only if .env.local does not already exist:
cp -n .env.example .env.local
```

Edit `.env.local` locally. Obtain a key from [Google AI Studio](https://aistudio.google.com/app/apikey) and provide a valid MongoDB URI. Never commit this file.

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/specpilot
MONGODB_DB=specpilot
GEMINI_API_KEY=YOUR_PRIVATE_KEY
GEMINI_MODEL=gemini-4-hydrogen
DAILY_GENERATION_LIMIT=40
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). A single Express process hosts both the API and Vite in development. For a local production build, run `npm run build` followed by `npm start`. The client never receives the database connection string or API key.

The dashboard and example can be explored without credentials. Creating a saved project requires a working MongoDB connection; generating a new AI specification additionally requires a working Gemini key and a supported model available to that account. Set `GEMINI_MODEL` to an enabled Gemini model if necessary. The adapter uses low-latency thinking settings, a separate time budget per attempt, and up to two free-tier-capable fallback models (Gemini 3.1 Flash-Lite and 3.5 Flash-Lite by default) within a 53-second total deadline. Temporary provider failures, timeouts and invalid structured results trigger the fallback; only valid specifications are saved.

## REST API

| Method | Route | Description |
|---|---|---|
| GET | `/api/status` | Returns whether environment variables exist (not the values) |
| GET | `/api/projects` | List projects in the current browser's workspace |
| POST | `/api/projects` | Create a manual specification or save a sample copy |
| POST | `/api/generate` | Generate and save a specification |
| PATCH | `/api/projects?id=<uuid>` | Update an owned project |
| DELETE | `/api/projects?id=<uuid>` | Delete an owned project |

Project records contain a public project id, browser workspace id, brief, structured specification, completed task indices, source, model (when generated), and timestamps. MongoDB indexes workspace and last-modified time, uses UUID project identifiers, and stores daily request counters with expiry.

## Tests

```bash
npm test
npm run typecheck
npm run build
```

The tests cover brief validation, structured plan validation, malformed responses, completion data, Markdown export, API method and origin validation, request limits, workspace isolation, and mocked AI generation and quota handling.

**React migration verification (18 December 2026):** Vite and Express dependencies are installed, and `package-lock.json` has been regenerated. All 18 unit/API tests, TypeScript checks, Node server script syntax checks, and the Vite production build passed. The compiled frontend was checked for the actual database URI and AI key; neither is included. Direct serverless handler checks returned the expected status and method errors. Local browser verification was blocked by port-binding restrictions, but the production browser and API checks below succeeded. TypeScript rewrites relative import extensions for the compiled serverless modules, resolving an initial production module-resolution error.

**React production verification (18 December 2026):** The React/Vite release at [SpecPilot on Vercel](https://specpilot-nine.vercel.app) built successfully and rendered the dashboard with `Storage ready` and `Gemini configured`. Both GET API endpoints returned HTTP 200; the previously saved Campus Club Hub project appeared in the migrated workspace. Previous-release manual creation and export results are identified below.

| Production check | Observed result |
| --- | --- |
| Public dashboard | Passed |
| Manual project creation and editable requirements | Passed on previous release; created the test project `Campus Club Hub` |
| MongoDB persistence | Passed; prior saved project and requirement count were visible after React deployment |
| Markdown export | Passed on previous release; downloaded file contained the saved project and requirement |
| JSON export | Passed on previous release; downloaded JSON parsed successfully and contained the saved project and requirement |
| Gemini live generation | Passed; after adding a bounded fallback for HTTP 503, generated and saved Campus Study Groups with 5 requirements, 3 entities, and 8 API endpoints. |

The live test used a fictional, non-sensitive project brief. Earlier provider failures were handled transparently; a subsequent request succeeded after the fallback update. The app records the successful model in its stored project.

**Reliability update (18 December 2026):** The previous live request timed out. Added bounded per-model timeouts, low-latency thinking settings, and recovery from temporary provider failures or invalid output. All 20 tests, typecheck and production build passed. In the updated production deployment, a fictional Campus Library Demo was generated by Gemini 3.1 Flash-Lite after the primary model timed out, saved with 4 requirements, 3 entities, 5 endpoints and 5 roadmap tasks. Verified all specification sections, requirement editing, 20% roadmap progress, refresh persistence, valid Markdown/JSON exports, template prefilling, project search, manual creation and deletion of a disposable QA project. No existing project was deleted. Provider availability remains a dependency.

## Screenshots

These are genuine captures from the live React deployment after successfully generating the fictional Campus Study Groups specification with Gemini.

### Generated overview

![Campus Study Groups AI-generated specification](specpilot-overview.jpg)

### Generated requirements

![Generated requirements](https://github.com/user-attachments/assets/684aa50f-d4a9-471f-b020-5eeb285e6a29)

### Generated data model

![Generated data model](https://github.com/user-attachments/assets/8477bd48-7b50-4310-9fe1-9ee50abe14e4)

## Live deployment and portfolio

- **Deployment:** [Live SpecPilot workspace](https://specpilot-nine.vercel.app) — React/Vite release is live; dashboard, API endpoints and persisted data verified. Live Gemini generation verified.
- **GitHub:** [SpecPilot repository](https://github.com/Saifjafri212213/SpecPilot) — source code, dependency lockfile, and tests are checked in directly in their original directory structure.
- **Portfolio domain:** [saifdev.tech](https://saifdev.tech) — SpecPilot is featured in the live portfolio; its project details, live demo link, and GitHub link were verified on the personal domain.
- **YouTube video:** record a public/unlisted 5–10 minute demonstration once the project is deployed.

See [deployment and acceptance checks](docs/deployment.md) and [presentation outline](docs/presentation.md). Replace pending entries with actual accessible links before submitting the [assignment form](https://forms.gle/vg8gNRuenMmEtS1C7).

## Proposed business model for SpecPilot

Free individual planning with a generation allowance, a paid tier for higher usage and advanced exports, and a future team plan for collaborative planning. This is a proposed model, not an active billing system.

## Future scope

- Account sign-in and cross-device workspace recovery.
- Shared team editing, plan version history, and review approval.
- Human-reviewed GitHub issue export.
- Additional specification document formats.
- Stronger traffic controls, abuse monitoring and accessibility review.
