export const MAX_REQUEST_LENGTH = 8000;

export const categories = {
  scope: "Project scope",
  pages: "Pages and launch",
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

export const exampleRequest = `Bhai, studio ki simple website chahiye. Location aur trial enquiry rakhna. Online booking baad mein dekhte hain.

We’d like to launch before the opening. I may send photos next week.

Please keep it within ₹18,000. I’ll send the logo.`;

const gaps: Partial<Record<Category, string>> = {
  scope: "What are we building?",
  pages: "Which pages or features do you need for launch?",
  date: "What calendar date should I plan to deliver or launch?",
  content: "Who will provide the copy and photos, and when?",
  budget: "What budget range or spending limit should I work within?",
  approval: "Who will approve the finished work, and what will they check?",
};

const gapSummaries: Partial<Record<Category, string>> = {
  scope: "The project and what it needs to achieve",
  pages: "Which pages or features are needed at launch",
  date: "Target launch or delivery date",
  content: "Who supplies the content and when it will be ready",
  budget: "Budget range or spending limit",
  approval: "Who signs off and what they’ll check",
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
const exclusion = /\b(?:(?:do not|don['’]t|does not|doesn['’]t|won['’]t|not)\s+(?:need|want|include|require|use|provide)|no need|no\s+(?:(?:online )?booking|login|payment|contact form|blog|checkout|cart)|out of scope|exclude|remove|skip|without)\b/i;
const clauseBoundary = /;\s*|,?\s+(?=(?:but|and)\s+(?:no\s|(?:we\s+)?(?:don['’]t|do not)\s+(?:need|want|include|require)\b|(?:maybe|possibly)\s+add\b))/i;
const pageCountPattern = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|[1-9]\d*)[- ]pages?\b/i;
const calendarDate = /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?|20\d\d-\d\d-\d\d)\b/i;
const currencyAmount = /(?:₹\s*|\b(?:INR|Rs\.?)\s*)\d[\d,.]*/i;

function evidenceContext(source: Source, evidence: Evidence) {
  const offset = evidence.start - source.start;
  const before = source.text.slice(0, offset);
  const after = source.text.slice(evidence.end - source.start);
  const preceding = before.split(/[.!?\n]/).at(-1) ?? "";
  const following = /[.!?]$/.test(evidence.quote) ? "" : after.split(/[.!\n]/)[0];
  const sentence = preceding + evidence.quote + following;
  const matching = sentence.split(clauseBoundary).filter((clause) => clause.includes(evidence.quote));
  return matching.length === 1 ? matching[0] : sentence;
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
  flagConflicts(verified);
  return verified;
}

export function addMissingItems(items: ReviewItem[]): ReviewItem[] {
  const singleLandingPage = items.some((item) => item.category === "scope" && item.status === "confirmed" && /\blanding page\b/i.test(item.summary));
  const missing = Object.entries(gaps)
    .filter(([category]) => !(category === "pages" && singleLandingPage) && !items.some((item) => item.category === category))
    .map(([category, question]): ReviewItem => ({
      id: `missing-${category}`,
      category: category as Category,
      kind: "detail",
      status: "missing",
      summary: gapSummaries[category as Category] ?? categories[category as Category],
      evidence: null,
      question,
    }));
  if (items.some((item) => item.category === "scope" && /\b(?:website|landing page|online store)\b/i.test(item.summary))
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
  { match: /\b(?:online payments?|payment gateway)\b/i, label: "Online payments" },
  { match: /\b(?:shopping cart|checkout|product filters?|search bar|Google Maps embed|language switcher|customer reviews?)\b/i, label: "Website feature", useMatch: true },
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
  return text.split(/(?<!\b[Rr][Ss]\.)(?<=[.!?])\s+|\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function sourceClauses(text: string) {
  return splitExcerpts(text).flatMap((sentence) => sentence.split(clauseBoundary)).map((clause) => clause.trim()).filter(Boolean);
}

function collectLocalSuggestions(sources: Source[]) {
  const suggestions: Suggestion[] = [];
  const explicitStatements = sources
    .filter(({ kind }) => kind !== "notes")
    .flatMap(({ text }) => sourceClauses(text))
    .filter((clause) => !tentative.test(clause) && !exclusion.test(clause))
    .join("\n");
  const enquiryChannel = /\b(?:WhatsApp\s+(?:enquiry\s+)?(?:button|link)|trial enquir(?:y|ies)\s+(?:(?:go|goes|should go|come|arrive)\s+)?(?:to|via|through|on)\s+(?:a\s+)?(?:WhatsApp|form|email|phone)\b)/i;
  const formDestination = /\b(?:form submissions?|contact form (?:messages|enquiries)|(?:send|email|deliver|forward)\s+(?:the\s+)?(?:form\s+)?submissions)\b[^.!?\n]{0,55}(?:\b(?:to|via)\b|@)/i;
  for (const source of sources) {
    for (const quote of sourceClauses(source.text)) {
      const isTentative = tentative.test(quote) || source.kind === "notes";
      const exclusionOffset = quote.search(exclusion);
      const isExclusion = exclusionOffset !== -1;
      const add = (category: Category, kind: ItemKind, summary: string, question = "", unclear = isTentative) => {
        suggestions.push({ category, kind, summary, question, status: unclear ? "unclear" : "confirmed", sourceId: source.id, quote });
      };

      const site = quote.match(/\b(?:one[- ]page website|landing page|website|web site|online store|e[- ]?commerce site)\b/i);
      const asksForWork = /\b(?:needs?|wants?|build|create|make|add|include|with|chahiye|rakhna|requires?|please|should have|would like|looking for)\b/i.test(quote);
      if (site && asksForWork && !isExclusion) {
        const business = quote.match(/\b(studio|clinic|restaurant|shop|school|café|cafe)\s+ki\s+(?:(?:simple|modern|basic)\s+)?website\b/i)?.[1];
        const project = business ? `${business.toLowerCase()} website` : site[0].toLowerCase();
        add("scope", "deliverable", `Build the ${project}.`, "What kind of site do you need for launch?");
      }
      const pageCount = quote.match(pageCountPattern);
      if (pageCount && asksForWork && !isExclusion) {
        add("pages", "detail", `Page count or layout: ${pageCount[0]}.`, gaps.pages);
      } else if (site && /\b(?:simple|modern|basic|premium)\b/i.test(quote)) {
        add("pages", "detail", "Page count and design direction are open.", gaps.pages, true);
      }
      const pageList = quote.match(/\b(?:pages|sections)\s*(?::|include\s+|are\s+)([^.!?]+?)\s*[.!?]?$/i);
      if (pageList && !isExclusion && pageList[1].length <= 140 && /[\p{L}]/u.test(pageList[1])) {
        add("pages", "deliverable", `Include these ${pageList[0].toLowerCase().startsWith("sections") ? "sections" : "pages"}: ${pageList[1].trim()}.`, gaps.pages);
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
      if (/\btrial enquir(?:y|ies)\b/i.test(quote) && !isExclusion && !enquiryChannel.test(explicitStatements) && !/\b(?:WhatsApp|form|phone|email)\b/i.test(quote)) {
        add("constraint", "detail", "The trial enquiry method is open.", "Should trial enquiries go to WhatsApp, a form, or another channel?", true);
      }
      if (/\bcontact form\b/i.test(quote) && asksForWork && !isTentative && !isExclusion && !formDestination.test(explicitStatements)) {
        add("constraint", "detail", "Where the contact form should send enquiries", "Where should contact form submissions go, and which fields are required?", true);
      }
      if (formDestination.test(quote) && !isExclusion) {
        add("constraint", "detail", quote, "Where should contact form submissions go?");
      }
      const amount = quote.match(currencyAmount)?.[0].replace(/[,.]$/, "") ?? quote.match(/\b\d+(?:\.\d+)?\s*(?:k|lakhs?)\b/i)?.[0];
      if (amount && /\b(?:budget|within|under|up to|maximum|max)\b/i.test(quote) && !isExclusion) {
        const ceiling = /\b(?:within|under|up to|maximum|max)\b/i.test(quote);
        add("budget", "detail", ceiling ? `Maximum budget: ${amount}.` : `Client budget: ${amount}.`, "What budget should I work within?");
      }
      const responsibility = quote.match(/\b(?:I|we)(?:['’]ll| will)\s+(send|share|provide|supply|write)\s+(.+?)[.!?]?$/i);
      if (responsibility && !isExclusion) {
        add("content", "detail", `Client will ${responsibility[1].toLowerCase()} ${responsibility[2]}.`, gaps.content);
      } else if (/\b(?:copy|logo|photos?|images|content)\b/i.test(quote) && isTentative) {
        const material = quote.match(/\b(?:copy|logo|photos?|images)\b/i)?.[0].toLowerCase();
        add("content", "detail", material ? `Handoff for the ${material} needs confirmation.` : "Content ownership or handoff needs confirmation.", gaps.content, true);
      }
      const mentionsTiming = /\b(?:deadline|go live|delivery date|ASAP|jaldi)\b/i.test(quote)
        || /\blaunch(?:ing)?\s+(?:by|on|before|after|around|in|next|this|date|soon|quickly|\d)/i.test(quote);
      if (mentionsTiming) {
        const absoluteDate = calendarDate.test(quote);
        if (!isExclusion) add("date", "detail", absoluteDate ? quote : "Launch or delivery date needs confirmation.", gaps.date, isTentative || !absoluteDate);
      }
      if (/\b(?:approve|approval|sign off|sign-off|done when|accepted when)\b/i.test(quote) && !isExclusion) {
        add("approval", "detail", quote, gaps.approval);
      }
    }
  }
  return suggestions;
}

export function localReview(sources: Source[], aiMessage?: string): Review {
  const recognized = verifySuggestions(sources, collectLocalSuggestions(sources));
  const notice = recognized.length
    ? aiMessage && `${aiMessage} BriefReady checked the message instead. Review the findings before you copy the draft.`
    : `${aiMessage ? `${aiMessage} ` : ""}We couldn’t pick out project details automatically. Select Add a review item and use the client’s exact words.`;
  return {
    items: addMissingItems(recognized),
    method: recognized.length ? "local" : "manual",
    notice,
  };
}

function flagConflicts(items: ReviewItem[]) {
  const valuePatterns = { pages: pageCountPattern, date: calendarDate, budget: currencyAmount };
  for (const category of ["pages", "date", "budget"] as const) {
    const pattern = valuePatterns[category];
    const confirmed = items.filter((item) => item.category === category && item.status === "confirmed" && item.kind === "detail" && pattern.test(item.evidence?.quote ?? ""));
    const values = [...new Map(confirmed.map((item) => {
      const value = item.evidence!.quote.match(pattern)![0];
      return [value.toLowerCase().replace(/[,\s-]+/g, ""), value] as const;
    })).values()];
    if (values.length < 2) continue;
    const question = values.length === 2
      ? `Which ${category === "date" ? "launch date" : category === "pages" ? "page count" : "budget"} should I quote against, ${values[0]} or ${values[1]}?`
      : gaps[category] ?? "Which budget figure should I quote against?";
    for (const item of confirmed) {
      item.status = "unclear";
      item.summary = `Check this against the other ${categories[category].toLowerCase()} details: ${item.evidence?.quote}`;
      item.question = question;
    }
    if (category === "pages") {
      for (const item of items.filter((item) => item.category === "scope" && pageCountPattern.test(item.summary))) {
        item.status = "unclear";
        item.question = question;
      }
    }
  }
  const features = items.filter((item) => item.category === "feature" && item.status === "confirmed");
  for (const outside of features.filter((item) => item.kind === "exclusion")) {
    const included = features.filter((item) => item.kind === "deliverable" && item.summary.toLowerCase() === outside.summary.toLowerCase());
    if (!included.length) continue;
    const question = `Should I include ${outside.summary.toLowerCase()} in the launch scope?`;
    for (const item of [outside, ...included]) {
      item.status = "unclear";
      item.question = question;
    }
  }
}

export function deliverableChecklist(items: ReviewItem[]) {
  const actions: Record<string, string> = {
    Location: "Show the location.",
    "Opening hours": "Publish the opening hours.",
    "A way to enquire about a trial": "Provide a way to enquire about a trial.",
    "Contact form": "Add a contact form.",
    "WhatsApp enquiry link": "Add a WhatsApp enquiry link.",
    "Online booking": "Add online booking.",
    "Deposit payments": "Support deposit payments.",
  };
  return [...new Set(items.filter((item) => item.status === "confirmed" && item.kind === "deliverable" && item.evidence)
    .map((item) => actions[item.summary] ?? item.summary))];
}

export type BriefSection = { title: string; entries: string[]; whenEmpty?: string; checklist?: boolean };

export function briefSections(items: ReviewItem[]): BriefSection[] {
  const confirmed = items.filter((item) => item.status === "confirmed" && item.evidence);
  const detailGroups: { title: string; categories: Category[] }[] = [
    { title: "What the client will provide", categories: ["content"] },
    { title: "Budget and dates", categories: ["budget", "date"] },
    { title: "Pages and features", categories: ["scope", "pages", "feature", "constraint"] },
    { title: "Who approves the work", categories: ["approval"] },
  ];
  const details = detailGroups.flatMap(({ title, categories: group }) => {
    const entries = confirmed.filter((item) => item.kind === "detail" && group.includes(item.category));
    return entries.length ? [{ title, entries: entries.map((item) => item.summary) }] : [];
  });
  const openItems = (status: "unclear" | "missing") =>
    items.filter((item) => item.status === status).map((item) => `${categories[item.category]} — ${item.summary}`);
  const sections: BriefSection[] = [
    { title: "Work to deliver", entries: deliverableChecklist(items), whenEmpty: "Agree what work to include before quoting.", checklist: true },
    ...details,
    { title: "Work left out", entries: confirmed.filter((item) => item.kind === "exclusion").map((item) => item.summary) },
    { title: "Still to agree", entries: openItems("unclear") },
    { title: "Details still missing", entries: openItems("missing") },
  ];
  return sections.filter(({ entries, whenEmpty }) => entries.length || whenEmpty)
    .map((section) => ({ ...section, entries: [...new Set(section.entries)] }));
}

export function formatBrief(sections: BriefSection[]) {
  return ["PROJECT BRIEF FOR CLIENT REVIEW", ...sections.map(({ title, entries, whenEmpty, checklist }) =>
    [title, ...(entries.length ? entries.map((entry) => `- ${checklist ? "[ ] " : ""}${entry}`) : [whenEmpty])].join("\n"),
  )].join("\n\n");
}

export function createBrief(items: ReviewItem[]) {
  return formatBrief(briefSections(items));
}

export type QuoteQuestion = { topic: string; text: string };

export function quoteQuestions(items: ReviewItem[]): QuoteQuestion[] {
  const open = items.filter((item) => item.status !== "confirmed" && item.question.trim());
  const first = (...group: Category[]) =>
    open.find((item) => group.includes(item.category) && item.evidence) ?? open.find((item) => group.includes(item.category));
  const conflictingDate = open.find((item) => item.category === "date" && item.summary.startsWith("Check this against the other "));
  const conflictingBudget = open.find((item) => item.category === "budget" && item.summary.startsWith("Check this against the other "));
  const launch = conflictingDate ?? first("date");
  const content = first("content");
  const feature = first("feature") ?? first("constraint");
  const trialMethod = open.find((item) => item.question === "Should trial enquiries go to WhatsApp, a form, or another channel?");
  const booking = open.find((item) => item.question === "Should online booking be included at launch or saved for later?");
  const scheduleAndContent = launch?.question === gaps.date && content
    && (content.question === gaps.content || content.question === "Who will write the website copy, and when can it be ready?");
  const selected: QuoteQuestion[] = [];
  const add = (topic: string, text?: string) => {
    const question = text?.trim();
    if (question && !selected.some((item) => item.text === question)) selected.push({ topic, text: question });
  };
  if (conflictingDate) add("Launch date", conflictingDate.question);
  if (conflictingBudget) add("Budget", conflictingBudget.question);
  add("Deliverables", first("scope", "pages")?.question);
  add("How it should work", trialMethod && booking
    ? "Should trial enquiries go to WhatsApp or a form, and is online booking included at launch?"
    : feature?.question);
  if (!conflictingDate) add(scheduleAndContent ? "Launch and content handoff" : "Launch date", scheduleAndContent
    ? "What’s the target launch date, and who will provide the copy and photos for the build?"
    : launch?.question);
  if (!scheduleAndContent) add("Client materials", content?.question);
  add("Budget", first("budget")?.question);
  add("Approval", first("approval")?.question);
  return selected.slice(0, 3);
}

export function createQuestions(items: ReviewItem[]) {
  const questions = quoteQuestions(items);
  return questions.length
    ? `Thanks for the details. Before I put together a quote, could you clarify these points?\n\n${questions.map(({ text }, index) => `${index + 1}. ${text}`).join("\n")}`
    : "";
}
