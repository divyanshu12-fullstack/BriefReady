import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createBrief,
  createQuestions,
  exampleRequest,
  findEvidence,
  getSources,
  localReview,
  requestError,
  verifySuggestions,
  type Suggestion,
} from "../lib/review.ts";

test("the studio request separates features, budget, call notes, and tentative booking", () => {
  const review = localReview(getSources(exampleRequest));
  assert.equal(review.method, "local");
  assert.ok(review.items.some((item) => item.status === "confirmed" && item.summary === "A way to enquire about a trial"));
  assert.ok(review.items.some((item) => item.status === "confirmed" && item.summary === "Client budget ceiling: ₹18,000."));
  assert.ok(review.items.some((item) => item.status === "unclear" && /booking/i.test(item.summary)));
  assert.ok(review.items.some((item) => item.status === "missing" && /copy/i.test(item.summary)));
  assert.ok(review.items.some((item) => item.status === "missing" && item.category === "approval"));
  assert.ok(review.items.filter((item) => item.evidence?.sourceId === "source-2").every((item) => item.status === "unclear"));
  assert.doesNotMatch(createBrief(review.items).split("Confirmed details")[0], /booking/i);
  assert.equal(createQuestions(review.items).match(/^\d+\./gm)?.length, 3);
});

test("an excerpt points to the exact characters in the original", () => {
  const text = "  Draft for the client.\r\nEmail:  Please keep it within ₹18,000.\r\n";
  const sources = getSources(text);
  const evidence = findEvidence(sources, "source-2", "within ₹18,000");
  assert.ok(evidence);
  assert.equal(text.slice(evidence.start, evidence.end), "within ₹18,000");
  assert.equal(findEvidence(sources, "source-2", "within ₹19,000"), null);
  assert.equal(findEvidence(getSources("Contact form. Contact form."), "source-1", "Contact form"), null);
});

test("model suggestions need a correct quote and cannot confirm an invented number", () => {
  const sources = getSources("Email: Please keep it within ₹18,000.");
  const base: Suggestion = {
    category: "budget", kind: "detail", status: "confirmed", summary: "Client budget ceiling: ₹90,000.",
    sourceId: "source-1", quote: "within ₹18,000", question: "What is the budget?",
  };
  const items = verifySuggestions(sources, [base, { ...base, quote: "₹90,000" }, { ...base, sourceId: "made-up" }]);
  assert.equal(items.length, 1);
  assert.equal(items[0].status, "unclear");
  assert.doesNotMatch(createBrief(items), /90,000/);
});

test("short quotes cannot convert tentative wording or call recaps into commitments", () => {
  const sources = getSources("Email: Maybe add online booking later.\nPhone notes: The owner mentioned a contact form.");
  const [booking, contact] = verifySuggestions(sources, [
    { category: "feature", kind: "deliverable", status: "confirmed", summary: "Add booking", sourceId: "source-1", quote: "online booking", question: "" },
    { category: "feature", kind: "deliverable", status: "confirmed", summary: "Add a contact form", sourceId: "source-2", quote: "contact form", question: "" },
  ]);
  assert.equal(booking.status, "unclear");
  assert.equal(contact.status, "unclear");
  assert.doesNotMatch(createBrief([booking, contact]), /\[ \]/);
});

test("explicit exclusions stay outside the checklist", () => {
  const review = localReview(getSources("I need a landing page. We don't need login."));
  assert.ok(review.items.some((item) => item.status === "confirmed" && item.kind === "exclusion"));
  const brief = createBrief(review.items);
  assert.match(brief, /\[ \] Build the landing page/);
  assert.match(brief, /Explicit exclusions\n- User sign-in/);
  assert.doesNotMatch(brief, /\[ \] User sign-in/);
});

test("local review holds conflicting client dates for clarification", () => {
  const review = localReview(getSources("Email: Launch by 20 February.\nWhatsApp: Launch by 26 February."));
  assert.equal(review.items.filter((item) => item.category === "date" && item.status === "unclear").length, 2);
  assert.equal(review.items.filter((item) => item.category === "date" && item.status === "confirmed").length, 0);
});

test("invalid requests get specific feedback and unknown requests start a manual review", () => {
  assert.ok(requestError("   "));
  assert.ok(requestError("Email:\n\nPhone notes:"));
  assert.ok(requestError("x".repeat(8001)));
  assert.equal(requestError("Please make the current experience smoother."), null);
  const review = localReview(getSources("Please make the current experience smoother."));
  assert.equal(review.method, "manual");
  assert.ok(review.items.every((item) => item.status === "missing"));
});
