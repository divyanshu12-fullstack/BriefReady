export const MAX_REQUEST_LENGTH = 8000;

export const categories = {
  scope: "Project scope",
  pages: "Pages and launch boundaries",
  feature: "Features",
  date: "Timing",
  content: "Responsibilities",
  budget: "Budget",
  approval: "Approval",
  constraint: "Constraints",
} as const;

export type Category = keyof typeof categories;
export type Status = "confirmed" | "unclear" | "missing";
export type ItemKind = "deliverable" | "detail" | "exclusion";
export type Source = {
  id: string;
  label: string;
  kind: "client" | "notes" | "unlabelled";
  text: string;
  start: number;
};
export type Evidence = { sourceId: string; quote: string; start: number; end: number };
export type Suggestion = {
  category: Category;
  kind: ItemKind;
  status: Exclude<Status, "missing">;
  summary: string;
  sourceId: string;
  quote: string;
  question: string;
};
export type ReviewItem = {
  id: string;
  category: Category;
  kind: ItemKind;
  status: Status;
  summary: string;
  evidence: Evidence | null;
  question: string;
};
export type Review = {
  items: ReviewItem[];
  method: "local" | "ai" | "manual";
  notice?: string;
};

export const exampleRequest = `WhatsApp:
Bhai, studio ki simple website chahiye. Location aur trial enquiry rakhna. Online booking baad mein dekhte hain.

Phone notes:
Owner mentioned launching before the opening. She may send photos next week.

Email:
Please keep it within ₹18,000. I’ll send the logo.`;

const gaps: Partial<Record<Category, string>> = {
  scope: "What are we building?",
  pages: "Which pages or sections should be included at launch?",
  date: "What date should I work toward for launch?",
  content: "Who will provide the copy and photos, and when?",
  approval: "Who will approve the finished work, and what will they check?",
};

export function requestError(value: string, emptyMessage = "Paste some project details before starting a review.") {
  if (value.length > MAX_REQUEST_LENGTH) return "Keep the request to 8,000 characters or fewer.";
  if (!getSources(value).some((source) => /[\p{L}\p{N}]/u.test(source.text))) {
    return emptyMessage;
  }
  return null;
}

export function getSources(original: string): Source[] {
  const headings = [...original.matchAll(/^(WhatsApp|Email|Phone notes|Call notes|Client message|Client reply):[ \t]*(?:\r?\n)?/gim)];
  const sources: Source[] = [];
  function add(label: string, kind: Source["kind"], start: number, end: number) {
    const raw = original.slice(start, end);
    const text = raw.trim();
    if (!text) return;
    sources.push({ id: `source-${sources.length + 1}`, label, kind, text, start: start + raw.length - raw.trimStart().length });
  }
  add("Pasted request", "unlabelled", 0, headings[0]?.index ?? original.length);
  for (const [index, heading] of headings.entries()) {
    const label = heading[1];
    const kind = /notes/i.test(label) ? "notes" : "client";
    add(label, kind, heading.index + heading[0].length, headings[index + 1]?.index ?? original.length);
  }
  return sources;
}

export function findEvidence(sources: Source[], sourceId: string, quote: string): Evidence | null {
  const source = sources.find((item) => item.id === sourceId);
  const excerpt = quote.trim();
  if (!source || !excerpt) return null;
  const offset = source.text.indexOf(excerpt);
  if (offset === -1 || source.text.indexOf(excerpt, offset + 1) !== -1) return null;
  const start = source.start + offset;
  return { sourceId, quote: excerpt, start, end: start + excerpt.length };
}

const tentative = /\b(?:maybe|might|may|possibly|potentially|optional|if|depending on|later|eventually|nice to have|not sure|thinking about|could include|baad mein|shayad)\b|\?/i;
const exclusion = /\b(?:(?:do not|don['’]t|does not|doesn['’]t|won['’]t|not)\s+(?:need|want|include|require|use|provide)|no need|no\s+(?:(?:online )?booking|login|payment|contact form|blog)|out of scope|exclude|remove|skip|without)\b/i;

function evidenceContext(source: Source, evidence: Evidence) {
  const offset = evidence.start - source.start;
  const before = source.text.slice(0, offset);
  const after = source.text.slice(evidence.end - source.start);
  const preceding = before.split(/[.!?\n]/).at(-1) ?? "";
  const following = /[.!?]$/.test(evidence.quote) ? "" : after.split(/[.!\n]/)[0];
  return preceding + evidence.quote + following;
}

export function verifySuggestions(sources: Source[], suggestions: Suggestion[]): ReviewItem[] {
  const verified: ReviewItem[] = [];
  for (const suggestion of suggestions) {
    const evidence = findEvidence(sources, suggestion.sourceId, suggestion.quote);
    const source = sources.find((item) => item.id === suggestion.sourceId);
    if (!source || !evidence || !suggestion.summary.trim()) continue;
    const context = evidenceContext(source, evidence);
    const deferred = source.kind === "notes" || tentative.test(context);
    const contradictsEvidence = (suggestion.kind === "exclusion") !== exclusion.test(context);
    if (contradictsEvidence && suggestion.status === "confirmed") continue;
    const statedNumbers = evidence.quote.match(/\d+(?:[,.]\d+)*/g) ?? [];
    const suggestedNumbers = suggestion.summary.match(/\d+(?:[,.]\d+)*/g) ?? [];
    const hasUnsupportedNumber = suggestedNumbers.some((number) =>
      !statedNumbers.some((stated) => stated.replace(/,/g, "") === number.replace(/,/g, "")),
    );
    const status = deferred || hasUnsupportedNumber ? "unclear" : suggestion.status;
    // A held item needs visible wording that makes its status clear.
    const summary = status === "unclear" && suggestion.status === "confirmed"
      ? evidence.quote
      : suggestion.summary.trim();
    if (verified.some((item) => item.category === suggestion.category && item.summary === summary && item.evidence?.start === evidence.start)) continue;
    verified.push({
      id: `review-${verified.length + 1}`,
      category: suggestion.category,
      kind: suggestion.kind,
      status,
      summary,
      evidence,
      question: suggestion.question.trim(),
    });
  }
  return verified;
}

export function addMissingItems(items: ReviewItem[]): ReviewItem[] {
  const missing = Object.entries(gaps)
    .filter(([category]) => !items.some((item) => item.category === category))
    .map(([category, question]): ReviewItem => ({
      id: `missing-${category}`,
      category: category as Category,
      kind: "detail",
      status: "missing",
      summary: categories[category as Category],
      evidence: null,
      question,
    }));
  if (items.some((item) => item.category === "scope" && /\b(?:website|landing page)\b/i.test(item.summary))
    && items.some((item) => item.category === "content")
    && !items.some((item) => item.category === "content" && /\b(?:copy|content|text)\b/i.test(item.evidence?.quote ?? ""))) {
    missing.push({
      id: "missing-copy",
      category: "content",
      kind: "detail",
      status: "missing",
      summary: "Who supplies the website copy",
      evidence: null,
      question: "Who will write the website copy, and when can it be ready?",
    });
  }
  return items.concat(missing);
}

const features = [
  { match: /\b(?:online booking|booking system|appointment scheduling|(?:pick|choose|book|select)\s+(?:a\s+)?(?:trial\s+|class\s+|appointment\s+)?(?:time\s+)?slot)\b/i, label: "Online booking" },
  { match: /\b(?:contact form|contact page)\b/i, label: "Contact form or page", useMatch: true },
  { match: /\b(?:trial enquir(?:y|ies)|trial inquir(?:y|ies))\b/i, label: "A way to enquire about a trial" },
  { match: /\b(?:location|opening hours)\b/i, label: "Location or opening-hours information", useMatch: true },
  { match: /\bWhatsApp\s+(?:enquiry\s+)?(?:button|link)\b/i, label: "WhatsApp enquiry link" },
  { match: /\b(?:login|sign-in|user accounts)\b/i, label: "User sign-in" },
  { match: /\b(?:deposit payments?|online deposits?|pay\s+(?:a\s+)?(?:trial\s+|booking\s+)?deposit)\b/i, label: "Deposit payments" },
  { match: /\b(?:online payments?|payment gateway|online deposits?)\b/i, label: "Online payments" },
  { match: /\b(?:photo gallery|private galleries|blog|newsletter|product catalogue|product catalog)\b/i, label: "Website feature", useMatch: true },
];

export function featureLabels(text: string) {
  return features.flatMap((feature) => {
    const matchingPhrase = text.match(feature.match)?.[0];
    if (!matchingPhrase) return [];
    return feature.useMatch ? [matchingPhrase.toLowerCase()] : [feature.label.toLowerCase()];
  });
}

export function splitExcerpts(text: string) {
  return text.split(/(?<=[.!?])\s+|\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function collectLocalSuggestions(sources: Source[]) {
  const suggestions: Suggestion[] = [];
  for (const source of sources) {
    for (const quote of splitExcerpts(source.text)) {
      const isTentative = tentative.test(quote) || source.kind === "notes";
      const exclusionOffset = quote.search(exclusion);
      const isExclusion = exclusionOffset !== -1;
      const add = (category: Category, kind: ItemKind, summary: string, question = "", unclear = isTentative) => {
        suggestions.push({ category, kind, summary, question, status: unclear ? "unclear" : "confirmed", sourceId: source.id, quote });
      };

      const site = quote.match(/\b(?:one[- ]page website|landing page|website|web site)\b/i);
      const asksForWork = /\b(?:need|want|build|create|make|add|include|with|chahiye|rakhna|require|please|should have|looking for)\b/i.test(quote);
      if (site && asksForWork && !isExclusion) {
        add("scope", "deliverable", `Build the ${site[0].toLowerCase()}.`, "What kind of site do you need for launch?");
      }
      const pageCount = quote.match(/\b(?:one|two|three|four|five|[1-9]\d*)[- ]pages?\b/i);
      if (pageCount && asksForWork && !isExclusion) {
        add("pages", "detail", `Page count or layout: ${pageCount[0]}.`, gaps.pages);
      } else if (site && /\b(?:simple|modern|basic|premium)\b/i.test(quote)) {
        add("pages", "detail", "Page count and design direction are open.", gaps.pages, true);
      }
      for (const feature of features) {
        const matched = quote.match(feature.match);
        if (!matched || (!asksForWork && !isExclusion && !isTentative)) continue;
        if (isExclusion && (matched.index! < exclusionOffset || /\b(?:but|instead|and add|and include)\b/i.test(quote.slice(exclusionOffset, matched.index)))) continue;
        const label = feature.useMatch ? matched[0][0].toUpperCase() + matched[0].slice(1) : feature.label;
        const question = feature.label === "Online booking"
          ? "Should online booking be included at launch or saved for later?"
          : `What should the launch scope include for ${label.toLowerCase()}?`;
        add("feature", isExclusion ? "exclusion" : "deliverable", isTentative ? `${label} needs confirmation.` : label, question);
      }
      if (/\btrial enquir(?:y|ies)\b/i.test(quote) && !/\b(?:WhatsApp|form|phone|email)\b/i.test(quote)) {
        add("constraint", "detail", "The trial enquiry method is open.", "Should trial enquiries go to WhatsApp, a form, or another channel?", true);
      }
      const amount = quote.match(/(?:₹\s*|\b(?:INR|Rs\.?)\s*)[\d][\d,.]*/i)?.[0].replace(/[,.]$/, "");
      if (amount && /\b(?:budget|within|under|up to|maximum|max)\b/i.test(quote) && !isExclusion) {
        const ceiling = /\b(?:within|under|up to|maximum|max)\b/i.test(quote);
        add("budget", "detail", ceiling ? `Client budget ceiling: ${amount}.` : `Stated client budget: ${amount}.`, "What budget should I work within?");
      }
      const responsibility = quote.match(/\b(?:I|we)(?:['’]ll| will)\s+(send|share|provide|supply|write)\s+(.+?)[.!?]?$/i);
      if (responsibility && !isExclusion) {
        add("content", "detail", `Client will ${responsibility[1].toLowerCase()} ${responsibility[2]}.`, gaps.content);
      } else if (/\b(?:copy|logo|photos?|images|content)\b/i.test(quote) && isTentative) {
        add("content", "detail", "Content ownership or handoff needs confirmation.", gaps.content, true);
      }
      const mentionsTiming = /\b(?:deadline|go live|delivery date|ASAP|jaldi)\b/i.test(quote)
        || /\blaunch(?:ing)?\s+(?:by|on|before|after|around|in|next|this|date|soon|quickly|\d)/i.test(quote);
      if (mentionsTiming) {
        const absoluteDate = /\b(?:\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|20\d\d-\d\d-\d\d)\b/i.test(quote);
        if (!isExclusion) add("date", "detail", absoluteDate ? quote : "Launch or delivery date needs confirmation.", gaps.date, isTentative || !absoluteDate);
      }
      if (/\b(?:approve|sign off|sign-off)\b/i.test(quote) && !isExclusion) {
        add("approval", "detail", quote, gaps.approval);
      }
    }
  }
  return suggestions;
}

export function localReview(sources: Source[], notice?: string): Review {
  const recognized = verifySuggestions(sources, collectLocalSuggestions(sources));
  for (const category of ["pages", "date", "budget"] as const) {
    const confirmed = recognized.filter((item) => item.category === category && item.status === "confirmed");
    if (new Set(confirmed.map((item) => item.summary)).size < 2) continue;
    for (const item of confirmed) {
      item.status = "unclear";
      item.summary = `Check this against the other ${categories[category].toLowerCase()} details: ${item.evidence?.quote}`;
    }
  }
  return {
    items: addMissingItems(recognized),
    method: recognized.length ? "local" : "manual",
    notice: notice ?? (recognized.length ? undefined : "This request needs a manual review. Add a requirement and attach an exact quote from the original."),
  };
}

export function createBrief(items: ReviewItem[]) {
  const confirmed = items.filter((item) => item.status === "confirmed" && item.evidence);
  const bullets = (values: string[], fallback: string) => values.length ? values.map((value) => `- ${value}`).join("\n") : fallback;
  return [
    "PROJECT BRIEF",
    "",
    "Deliverables checklist",
    bullets(confirmed.filter((item) => item.kind === "deliverable").map((item) => `[ ] ${item.summary}`), "To be confirmed"),
    "",
    "Confirmed details",
    bullets(confirmed.filter((item) => item.kind === "detail").map((item) => item.summary), "To be confirmed"),
    "",
    "Explicit exclusions",
    bullets(confirmed.filter((item) => item.kind === "exclusion").map((item) => item.summary), "None confirmed"),
    "",
    "Open decisions",
    bullets(items.filter((item) => item.status !== "confirmed").map((item) => `${item.summary} — To be confirmed`), "No open items in this review."),
  ].join("\n");
}

const questionPriority: Category[] = ["scope", "pages", "feature", "date", "constraint", "content", "budget", "approval"];

export function createQuestions(items: ReviewItem[]) {
  const open = items.filter((item) => item.status !== "confirmed" && item.question.trim());
  open.sort((a, b) => questionPriority.indexOf(a.category) - questionPriority.indexOf(b.category));
  const questions = [...new Set(open.map((item) => item.question.trim()))].slice(0, 3);
  return questions.length
    ? `Thanks for the details. Before I put together a quote, could you clarify these points?\n\n${questions.map((question, index) => `${index + 1}. ${question}`).join("\n")}`
    : "";
}
