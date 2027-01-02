import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "../app/api/review/route.ts";

const requestText = "Email: I need a landing page with a contact form.";
const suggestion = {
  category: "scope",
  kind: "deliverable",
  status: "confirmed",
  summary: "Build the landing page.",
  sourceId: "source-1",
  quote: "I need a landing page with a contact form.",
  question: "",
};

process.env.OPENROUTER_API_KEY = "test-openrouter-key";
delete process.env.OPENROUTER_MODEL;

function submitReview() {
  return POST(new Request("http://localhost/api/review", {
    method: "POST",
    body: JSON.stringify({ text: requestText, useAI: true }),
  }));
}

test("OpenRouter receives the schema and only verified client evidence reaches the review", async (t) => {
  const fetchStub = t.mock.method(globalThis, "fetch", async () => Response.json({
    choices: [{
      finish_reason: "stop",
      message: {
        content: JSON.stringify({ suggestions: [
          suggestion,
          { ...suggestion, summary: "Add online booking.", quote: "Please add online booking." },
        ] }),
      },
    }],
  }));

  const response = await submitReview();
  assert.equal(response.status, 200);
  const review = await response.json();
  assert.equal(review.method, "ai");
  assert.deepEqual(review.items.filter((item: { status: string }) => item.status === "confirmed")
    .map((item: { summary: string }) => item.summary), [suggestion.summary]);
  assert.match(review.notice, /Only findings we could check against the client’s words are shown/);

  assert.equal(fetchStub.mock.callCount(), 1);
  const [url, options] = fetchStub.mock.calls[0].arguments;
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(new Headers(options?.headers).get("Authorization"), "Bearer test-openrouter-key");
  assert.equal(typeof options?.body, "string");
  const payload = JSON.parse(options?.body as string);
  assert.equal(payload.model, "openai/gpt-4.1-mini");
  assert.equal(payload.reasoning, undefined);
  assert.deepEqual(payload.provider, { require_parameters: true, data_collection: "deny" });
  assert.equal(payload.response_format.type, "json_schema");
  assert.equal(payload.response_format.json_schema.strict, true);
  assert.deepEqual(payload.response_format.json_schema.schema.required, ["suggestions"]);
  assert.deepEqual(JSON.parse(payload.messages[1].content), [{
    id: "source-1", label: "Email", kind: "client", text: "I need a landing page with a contact form.",
  }]);
});

test("DeepSeek Flash 1214 reserves the response budget for review JSON", async (t) => {
  process.env.OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1214";
  t.after(() => { delete process.env.OPENROUTER_MODEL; });
  const fetchStub = t.mock.method(globalThis, "fetch", async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ suggestions: [suggestion] }) } }],
  }));
  const response = await submitReview();
  assert.equal((await response.json()).method, "ai");
  assert.equal(fetchStub.mock.callCount(), 1);
  const [, options] = fetchStub.mock.calls[0].arguments;
  const payload = JSON.parse(options?.body as string);
  assert.equal(payload.model, "deepseek/deepseek-v4.1-flash-1214");
  assert.deepEqual(payload.reasoning, { effort: "none" });
  assert.equal(payload.response_format.type, "json_schema");
});

test("a rejected or truncated OpenRouter completion falls back to local review", async (t) => {
  process.env.OPENROUTER_MODEL = "test/custom-model";
  t.after(() => { delete process.env.OPENROUTER_MODEL; });
  const responses = [
    Response.json({ error: { message: "Rejected key" } }, { status: 401 }),
    Response.json({ error: { message: "Raw billing error" } }, { status: 402 }),
    Response.json({ error: { message: "Raw rate limit" } }, { status: 429 }),
    Response.json({
      choices: [{
        finish_reason: "length",
        message: { content: null },
      }],
    }),
  ];
  const fetchStub = t.mock.method(globalThis, "fetch", async () => responses.shift()!);

  for (const reason of [/rejected the API key/, /credit or spending limit/, /reached a request limit/, /response limit before finishing/]) {
    const response = await submitReview();
    assert.equal(response.status, 200);
    const review = await response.json();
    assert.equal(review.method, "local");
    assert.match(review.notice, reason);
    assert.match(review.notice, /BriefReady checked the message instead/);
    assert.doesNotMatch(review.notice, /Rejected key|Raw billing error|Raw rate limit/);
  }
  assert.equal(fetchStub.mock.callCount(), 4);
  for (const { arguments: [, options] } of fetchStub.mock.calls) {
    const payload = JSON.parse(options?.body as string);
    assert.equal(payload.model, "test/custom-model");
  }
});
