# BriefReady

BriefReady turns a pasted freelance project request into an evidence-linked brief and client questions. It lets a freelancer save an agreed scope and check later requests against it. Use **Try the studio example** to start with the fictional Pune enquiry from Round 1, or choose a photography or tuition centre request under **Examples**.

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
2. Start with **Ask before you quote** for the decisions that could change the work or timing. Filter to Confirmed, Unclear, or Missing to check each finding against its original wording. Call notes stay unverified until the client confirms them in their own words.
3. Edit a card or add a requirement with an exact excerpt. The brief and client questions update from the review. You can also edit either output directly.
4. Copy the draft brief with a deliverables checklist, confirmed responsibilities, budget, timing and exclusions, plus the open decisions. Copy the separate client reply if you want to ask the top questions first. A manually edited output stays as written until you regenerate it from the current review.
5. Under **Client follow-up and scope**, paste a reply and select **Review reply**. Try **Load studio reply** for the example. Add a suggestion or choose which review item it should replace. You can also edit the review directly using an exact excerpt from the appended reply.
6. Review the proposed scope, record who approved it, and paste the client’s written approval. **Save approved scope** uses the confirmed review items and lists open decisions separately. If those confirmed items change while you are recording approval, check the updated scope before confirming again. Download the JSON file to keep the record.
7. Open the file from a fresh tab using **Open scope file** in the main navigation or scope section. Paste a later request and compare it with the saved scope. For the studio demo, first apply the reply’s booking exclusion, then try **Load sample follow-up**. Booking reverses that boundary and deposits are a new request.
8. To issue a revised scope, update the working review, record the client’s approval again, and select the next-version option. Earlier downloads retain their original contents.

## How it works

The Next.js interface and the server-side OpenAI endpoint share the same source parser, evidence checks, and review types. Local review recognises a limited set of common website requests directly in the browser. For other requests the manual editor starts with open fields. The optional endpoint uses the OpenAI Responses API with JSON Schema, validates the result with Zod, and checks that each excerpt appears verbatim in the claimed source. The brief builder uses supported confirmed items for the deliverables checklist. The model can still misunderstand valid excerpts, so each item stays editable.

Review text and edits live in the tab. Reply suggestions use the local reviewer and preserve the existing review until you apply a change. The saved scope is a versioned, size-limited JSON file containing confirmed excerpts, open decisions, and the approval record. Import validation runs in the browser. Comparison uses conservative local matching, keeps the saved scope intact, and flags uncertain wording for human review.

The application uses no database and does not log pasted requests. AI requests opt out of Responses API storage with `store: false`. The endpoint limits input size and caps model calls per server instance. Configure provider spending limits before enabling AI on a public deployment.

The freelancer manages downloaded project files. Reopening a saved scope restores the approval record and comparison workspace. Draft messages and unapplied reply suggestions stay in their original tab.

Build disclosure: Codex assisted with this milestone’s implementation, tests and documentation.

## Verification

```sh
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser tests run against the production build on port 3101. Set `BRIEFREADY_TEST_PORT` if that port is busy. To use Microsoft Edge already installed on Windows, set `$env:PLAYWRIGHT_CHANNEL = 'msedge'` in PowerShell before running the browser tests. The full-flow test covers reply updates, approval, download and reopen in a fresh mobile-width context, repeated comparisons, an invalid file, and a revised approval.
