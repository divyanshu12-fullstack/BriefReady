# BriefReady

BriefReady turns a pasted freelance project request into an evidence-linked review, an editable brief and checklist, and client questions. Start with **Load example** to try the fictional Pune Pilates studio enquiry from Round 1.

## Run locally

Use Node.js 22.18 or later.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Local review and the manual editor work without an API key.

For the optional AI-assisted review, copy `.env.example` to `.env.local` and set `OPENAI_API_KEY`. The default model is `gpt-4.1-mini`, configurable through `OPENAI_MODEL`. Restart the app after changing the environment variables. When **Use AI review** is selected, the app sends the pasted text to OpenAI after you click **Review request**. Use fictional or redacted examples with a public demo.

## The core workflow

1. Paste one project request. For a request spanning several channels, label excerpts with `WhatsApp:`, `Phone notes:`, or `Email:` on separate lines.
2. Review the Confirmed, Unclear, and Missing cards. Select a quote to highlight the original. Call notes stay unverified until the client confirms them in their own words.
3. Edit a card or add a requirement with an exact excerpt. The brief and client questions update from the review. You can also edit either output directly.
4. Copy the brief or questions. A manually edited output stays as written until you regenerate it from the current review.

## How it works

The Next.js interface and the server-side OpenAI endpoint share the same source parser, evidence checks, and review types. Local review recognises a limited set of common website requests directly in the browser. For other requests the manual editor starts with open fields. The optional endpoint uses the OpenAI Responses API with JSON Schema, validates the result with Zod, and checks that each excerpt appears verbatim in the claimed source. The brief builder uses supported confirmed items for the deliverables checklist. The model can still misunderstand valid excerpts, so each item stays editable.

Review text and edits live in the tab. The application uses no database and does not log pasted requests. AI requests opt out of Responses API storage with `store: false`. The endpoint limits input size and caps model calls per server instance. Configure provider spending limits before enabling AI on a public deployment.

The current milestone covers paste, review, edit and copy. Saving an approved scope, importing project files and comparing later requests belong to the next milestone.

Build disclosure: Codex assisted with this milestone’s implementation, tests and documentation.

## Verification

```sh
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests run against the production build on port 3101. Set `BRIEFREADY_TEST_PORT` if that port is busy. To use Microsoft Edge already installed on Windows, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` in PowerShell before running the browser tests.
