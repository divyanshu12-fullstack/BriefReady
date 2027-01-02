import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createBrief,
  createQuestions,
  exampleRequest,
  findEvidence,
  getSources,
  localReview,
  quoteQuestions,
  requestError,
  verifySuggestions,
  type Suggestion,
} from "../lib/review.ts";

test("the unlabelled studio request separates confirmed details from tentative wording", () => {
  const review = localReview(getSources(exampleRequest));
  assert.equal(review.method, "local");
  assert.ok(review.items.some((item) => item.status === "confirmed" && item.summary === "A way to enquire about a trial"));
  assert.ok(review.items.some((item) => item.status === "confirmed" && item.summary === "Client budget ceiling: ₹18,000."));
  assert.ok(review.items.some((item) => item.status === "unclear" && /booking/i.test(item.summary)));
  assert.ok(review.items.some((item) => item.status === "missing" && /copy/i.test(item.summary)));
  assert.ok(review.items.some((item) => item.status === "missing" && item.category === "approval"));
  assert.ok(review.items.some((item) => item.category === "date" && item.status === "unclear" && item.evidence?.quote === "We’d like to launch before the opening."));
  assert.ok(review.items.some((item) => item.category === "content" && item.status === "unclear" && item.evidence?.quote === "I may send photos next week."));
  assert.doesNotMatch(createBrief(review.items).split("Confirmed details")[0], /booking/i);
  assert.equal(createQuestions(review.items).match(/^\d+\./gm)?.length, 3);
});

test("the studio outputs a task checklist and specific decisions before quoting", () => {
  const { items } = localReview(getSources(exampleRequest));
  const brief = createBrief(items);
  assert.match(brief, /\[ \] Build the studio website\./);
  assert.match(brief, /\[ \] Show the location\./);
  assert.match(brief, /\[ \] Provide a way to enquire about a trial\./);
  assert.match(brief, /Client responsibilities\n- Client will send the logo\./);
  assert.match(brief, /Budget and timing\n- Client budget ceiling: ₹18,000\./);
  assert.match(brief, /Needs clarification\n[\s\S]*Online booking[\s\S]*Missing from the request\n[\s\S]*Who supplies the website copy/);
  const questions = quoteQuestions(items);
  assert.match(questions[1].text, /WhatsApp or a form.*online booking/);
  assert.match(questions[2].text, /launch date.*copy and photos/);
});

test("a missing budget is flagged and conflicting amounts are raised before quoting", () => {
  const noBudget = localReview(getSources("Email: I need a landing page with a contact form."));
  assert.ok(noBudget.items.some((item) => item.category === "budget" && item.status === "missing" && !item.evidence));
  const withConflict = localReview(getSources("WhatsApp: We need a website with a contact form. The budget is ₹18,000.\nEmail: The budget is ₹24,000."));
  assert.ok(withConflict.items.filter((item) => item.category === "budget").every((item) => item.status === "unclear"));
  assert.match(quoteQuestions(withConflict.items)[0].text, /budget.*₹18,000.*₹24,000/);
});

test("local review keeps explicit page names and separates work from a same-sentence exclusion", () => {
  const { items } = localReview(getSources("Email: We need a website with a contact form, but no online booking. Pages: Home, About and Contact. Budget is Rs. 26,000."));
  const brief = createBrief(items);
  assert.match(brief, /\[ \] Add a contact form\./);
  assert.match(brief, /\[ \] Include these pages: Home, About and Contact\./);
  assert.match(brief, /Explicit exclusions\n- Online booking/);
  assert.doesNotMatch(brief, /\[ \].*booking/i);
  assert.match(brief, /Rs\. 26,000/);
  assert.match(createQuestions(items), /Where should contact form submissions go/);
});

test("a feature explicitly requested and excluded stays open until the client resolves it", () => {
  const { items } = localReview(getSources("Email: Please build a website and include online booking.\nWhatsApp: No online booking for launch."));
  const booking = items.filter((item) => item.category === "feature" && /booking/i.test(item.summary));
  assert.equal(booking.length, 2);
  assert.ok(booking.every((item) => item.status === "unclear"));
  assert.doesNotMatch(createBrief(items), /\[ \].*booking/i);
  assert.match(createQuestions(items), /Should I include online booking in the launch scope/);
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
