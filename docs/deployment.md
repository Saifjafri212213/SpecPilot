# Deployment and assignment acceptance checklist

## 1. Local setup

Install dependencies in the project directory on a network-connected machine:

```bash
npm install
cp -n .env.example .env.local # only if no existing environment file
npm test
npm run typecheck
npm run build
npm run dev
```

The React migration changed dependencies; a fresh `package-lock.json` has been generated. Keep it under version control. Do not reuse the previous Next.js lockfile. If using CI after it is committed, prefer `npm ci` for reproducible dependency installations.

Enter MongoDB Atlas credentials and a Gemini API key directly into `.env.local`. Do not send a secret in chat, put it in screenshots, or include it in Git.

## 2. Verify the application before publishing

- Open the dashboard and check that storage status indicates ready.
- Create a project with a unique brief; confirm a genuine Gemini response populates all sections.
- Edit a requirement and save. Refresh the page and verify persistence.
- Mark a roadmap task completed and save. Confirm progress persists on refresh.
- Open another browser profile/incognito window: the first workspace's projects must not be accessible, including through its project id.
- Test invalid input and AI-provider failure. The error should be visible and no fake AI result should be saved.
- Export a Markdown and JSON file and inspect them.
- Check mobile layout (approximately 390 px width).
- Capture actual screenshots and add them to README.
- Ensure `npm test`, `npm run typecheck` and `npm run build` pass.

## 3. GitHub

The public source repository is [SpecPilot](https://github.com/Saifjafri212213/SpecPilot) on the `saif-jafri` branch. Clone it before installing dependencies:

```bash
git clone https://github.com/Saifjafri212213/SpecPilot.git
cd SpecPilot
npm ci
```

Before staging any changes, verify that `.env.local` is ignored and no secrets are included. The repository includes a GitHub Actions test/build workflow.

## 4. Vercel

1. Import the public GitHub repository in Vercel.
2. Select the Vite framework and repository root. The included `vercel.json` sets the Vite build output to `dist` and configures Node.js functions in `api/`. The existing project now uses the Vite preset.
3. Set `MONGODB_URI`, `MONGODB_DB`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and `DAILY_GENERATION_LIMIT` as environment variables.
4. Use a MongoDB Atlas cluster reachable from the deployment; a localhost MongoDB URI will not work in Vercel.
5. Deploy. Confirm the app is publicly accessible and redo the local acceptance checks against the production URL.
6. Use the actual URL in README. The React release is deployed at https://specpilot-nine.vercel.app; configuration and project-read endpoints both return HTTP 200.

## 5. Personal portfolio domain

Connect your portfolio to your existing or purchased personal domain. Put SpecPilot in its projects section with a functional live-project link and GitHub link. The portfolio domain and deployment URL should both be accessible to an evaluator.

Do not invent a domain or use a URL that has not been tested.

## 6. Assignment checklist

| Evaluation item | Marks | Current state |
|---|---:|---|
| Startup research | 20 | Documented |
| Originality | 10 | Original product and independently implemented design |
| UI/UX, backend, database, functionality | 10 | React migration deployed; 20 tests, typecheck, Vite build, and live end-to-end project management checks passed |
| AI integration | 10 | Verified live; generated Campus Library Demo through Gemini 3.1 Flash-Lite after a primary model timeout; validated fallback and persistence |
| GitHub, code quality, documentation | 10 | Public unpacked source tree, README with three screenshots, and CI workflow included; verify GitHub Actions status separately |
| Live deployment | 10 | React release live; existing saved data verified |
| YouTube presentation | 10 | Original recording (10:12) uploaded with a custom thumbnail and unlisted visibility; [demo link](https://youtu.be/BzyXrdWP_YU); playback and unlisted visibility verified after submission |
| Personal portfolio domain | 20 | SpecPilot listing and both links verified on saifdev.tech |
| Total | 100 | Assignment submission recorded by Sunstone Google Forms; playback and unlisted visibility verified after submission |

No marks are guaranteed. The faculty's evaluation is based on the working submission.
