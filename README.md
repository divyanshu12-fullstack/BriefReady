# BriefReady

BriefReady turns a pasted freelance project request into an evidence-linked brief and client questions. It lets a freelancer save an agreed scope and check later requests against it. Use **Try the studio example** to start with the fictional Pune enquiry from Round 1, or choose a photography or tuition centre request under **Examples**.

## Run locally

Use Node.js 22.18 or later.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Local review and the manual editor work without an API key.

### OpenRouter review

Copy `.env.example` to `.env.local`, then fill in `OPENROUTER_API_KEY` with a key from your OpenRouter account. The app defaults to [GPT-4.1 Mini on OpenRouter](https://openrouter.ai/openai/gpt-4.1-mini). Set `OPENROUTER_MODEL` to a different OpenRouter model ID if that model supports [JSON Schema structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs). Restart the app after editing `.env.local`. For a hosted deployment, set these same variables in your host's server environment and redeploy.

When OpenRouter is configured, **Use AI review** is selected by default. **Review request** sends the pasted text through OpenRouter in this mode. Clear the checkbox to run the rule-based review in your browser. Use fictional or redacted examples in a public demo. If OpenRouter is unavailable or returns an unusable result, the app runs the local review.

With `OPENROUTER_MODEL=deepseek/deepseek-v4.1-flash-1214`, BriefReady turns off extended reasoning so DeepSeek can use the response budget for the structured review.

## The core workflow

1. Paste the client’s message as written. If you combine multiple sources, you can label chat and email excerpts with `WhatsApp:` or `Email:`. Label your own call notes with `Phone notes:` so they stay unverified.
2. Check **Confirmed by the client** for exact excerpts, **Needs clarification** for tentative or conflicting details, and **Missing from the request** for gaps such as an unstated budget. Call notes stay unverified until the client confirms them in their own words.
3. Edit a card or add a requirement with an exact excerpt. The brief and client questions update from the review. You can also edit either output directly.
4. Open **Drafts**. Send the client questions before quoting. Share the draft brief to agree what the quote will cover. Use **Edit brief text** to change the copyable draft. Your edits stay as written until you choose **Replace edits with latest draft**.
5. Under **Client follow-up and scope**, paste a reply and select **Review reply**. Try **Load studio reply** for the example. Add a suggestion or choose which review item it should replace. You can also edit the review directly using an exact excerpt from the appended reply.
6. Review the proposed scope, record who approved it, and paste the client’s written approval. **Save approved scope** uses the confirmed review items and lists open decisions separately. If those confirmed items change while you are recording approval, check the updated scope before confirming again. Download the JSON file to keep the record.
7. Open the file from a fresh tab using **Open scope file** at the top of **Project workspace**. Paste a later request and compare it with the saved scope. For the studio demo, first apply the reply’s booking exclusion, then try **Load sample follow-up**. Booking reverses that boundary and deposits are a new request.
8. To issue a revised scope, update the working review, record the client’s approval again, and select the next-version option. Earlier downloads retain their original contents.

## How it works

The Next.js interface and the server-side review endpoint share the same source parser, evidence checks, and review types. Local review recognises a limited set of common website requests directly in the browser. For other requests the manual editor starts with open fields. The optional endpoint calls [OpenRouter Chat Completions](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion) with JSON Schema, validates the result with Zod, and checks that each excerpt appears verbatim in the claimed source. The brief builder uses supported confirmed items for the deliverables checklist. The model can still misunderstand valid excerpts, so each item stays editable.

Review text and edits live in the tab. Reply suggestions use the local reviewer and preserve the existing review until you apply a change. The saved scope is a versioned, size-limited JSON file containing confirmed excerpts, open decisions, and the approval record. Import validation runs in the browser. Comparison uses conservative local matching, keeps the saved scope intact, and flags uncertain wording for human review.

The application uses no database and does not log pasted requests. AI requests use OpenRouter's `require_parameters: true` and `data_collection: "deny"` routing settings. [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection) describes the provider filters. The endpoint limits input size and caps model calls per server instance. Configure provider spending limits before enabling AI on a public deployment.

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
