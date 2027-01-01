import assert from "node:assert/strict";
import { test } from "node:test";
import { exampleRequest, getSources, localReview, type ReviewItem } from "../lib/review.ts";
import {
  appendReply,
  compareScope,
  createApprovedScope,
  exampleFollowUp,
  exampleReply,
  MAX_SCOPE_FILE_BYTES,
  parseScope,
  serializeScope,
} from "../lib/scope.ts";

function approvedStudio() {
  const original = exampleReply;
  const sources = getSources(original);
  const items = localReview(sources).items;
  const approval = {
    project: "Pune Pilates studio",
    by: "Studio owner",
    message: "I approve the one-page site we discussed.",
    recordedAt: "2027-01-01T12:00:00.000Z",
  };
  const result = createApprovedScope({ ...approval, items, sources });
  assert.ok("scope" in result);
  return { scope: result.scope, approval, items, sources };
}

test("attaching a reply preserves existing evidence offsets and proposes only reply-backed updates", () => {
  const before = getSources(exampleRequest);
  const result = appendReply(exampleRequest, exampleReply);
  assert.ok("original" in result);
  const sources = getSources(result.original);
  assert.deepEqual(sources.slice(0, before.length), before);
  assert.equal(sources.at(-1)?.label, "Client reply");
  assert.ok(result.updates.some((item) => item.kind === "exclusion" && item.summary === "Online booking"));
  for (const item of result.updates) {
    assert.ok(item.evidence && item.evidence.start > exampleRequest.length);
    assert.equal(result.original.slice(item.evidence.start, item.evidence.end), item.evidence.quote);
  }
  assert.deepEqual(appendReply(result.original, exampleReply), { error: "That reply is already attached to this review." });
  const booking = appendReply(exampleRequest, "Please include online booking for launch.");
  assert.ok("updates" in booking);
  assert.deepEqual(booking.updates.map(({ category }) => category), ["feature"]);
  assert.ok("error" in appendReply(exampleRequest, " "));
  assert.ok("error" in appendReply("x".repeat(7997), "Yes."));
});

test("approval exports confirmed evidence and requires a deliverable and written client approval", () => {
  const { scope, approval, items, sources } = approvedStudio();
  assert.equal(scope.version, 1);
  assert.ok(scope.items.some(({ kind }) => kind === "deliverable"));
  assert.ok(scope.items.some(({ kind, quote }) => kind === "exclusion" && quote === "No online booking for launch."));
  assert.ok(scope.items.every((item) => sources.some((source) => source.text.includes(item.quote))));
  assert.ok("error" in createApprovedScope({ ...approval, items: [], sources }));
  assert.ok("error" in createApprovedScope({ ...approval, message: " ", items, sources }));
  const badItem = { ...items[0], evidence: null, status: "confirmed" } as ReviewItem;
  assert.ok("error" in createApprovedScope({ ...approval, items: [badItem, ...items], sources }));
});

test("scope files round-trip and reject malformed, unsupported and overlarge content", () => {
  const { scope } = approvedStudio();
  assert.deepEqual(parseScope(serializeScope(scope)), { scope });
  assert.ok("error" in parseScope("not JSON"));
  assert.ok("error" in parseScope(JSON.stringify({ ...scope, schemaVersion: 2 })));
  assert.ok("error" in parseScope(JSON.stringify({ ...scope, items: [] })));
  assert.ok("error" in parseScope("x".repeat(MAX_SCOPE_FILE_BYTES + 1)));
});

test("booking and deposit findings explain the difference from scope without modifying it", () => {
  const { scope } = approvedStudio();
  const previous = serializeScope(scope);
  const findings = compareScope(scope, exampleFollowUp);
  assert.equal(findings.find(({ summary }) => summary === "Online booking")?.status, "changed");
  assert.equal(findings.find(({ summary }) => summary === "Deposit payments")?.status, "addition");
  assert.equal(findings[0].saved?.quote, "No online booking for launch.");
  assert.deepEqual(compareScope(scope, exampleFollowUp), findings);
  assert.equal(serializeScope(scope), previous);
  assert.equal(compareScope(scope, "Please make the experience a little warmer.")[0].status, "check");
  assert.ok(compareScope(scope, "Please include a WhatsApp button for trial enquiries.").some(({ status }) => status === "covered"));
});

test("a fresh approval increments the previous scope version and leaves its items intact", () => {
  const { scope, approval } = approvedStudio();
  const sources = getSources("Please build a one-page website. Please include online booking for launch.");
  const items = localReview(sources).items;
  const result = createApprovedScope({
    ...approval, project: "Unrelated name", message: "I approve the updated scope including online booking.", items, sources, previous: scope,
  });
  assert.ok("scope" in result);
  assert.equal(result.scope.version, 2);
  assert.equal(result.scope.project, scope.project);
  assert.ok(result.scope.items.some(({ kind, summary }) => kind === "deliverable" && summary === "Online booking"));
  assert.ok(scope.items.some(({ kind, summary }) => kind === "exclusion" && summary === "Online booking"));
});
