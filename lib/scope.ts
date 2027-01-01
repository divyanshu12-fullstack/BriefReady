import { z } from "zod";
import {
  categories,
  featureLabels,
  findEvidence,
  getSources,
  localReview,
  MAX_REQUEST_LENGTH,
  requestError,
  splitExcerpts,
  type Category,
  type ReviewItem,
  type Source,
} from "./review.ts";

export const MAX_SCOPE_FILE_BYTES = 256 * 1024;
export const MAX_REPLY_LENGTH = 4000;

export const exampleReply = `Please build a one-page website.
Please include a WhatsApp button for trial enquiries.
No online booking for launch.
I’ll send the logo, copy and photos by 12 February.
Launch by 20 February.
I’ll approve the mobile preview.`;

export const exampleFollowUp = "Can people pick a trial slot and pay a deposit online?";

const itemSchema = z.strictObject({
  category: z.enum(Object.keys(categories) as Category[]),
  kind: z.enum(["deliverable", "detail", "exclusion"]),
  summary: z.string().trim().min(1).max(MAX_REQUEST_LENGTH),
  source: z.string().trim().min(1).max(40),
  quote: z.string().trim().min(1).max(MAX_REQUEST_LENGTH),
});

const scopeSchema = z.strictObject({
  format: z.literal("briefready-scope"),
  schemaVersion: z.literal(1),
  version: z.number().int().min(1).max(9999),
  project: z.string().trim().min(1).max(120),
  approval: z.strictObject({
    by: z.string().trim().min(1).max(120),
    message: z.string().trim().min(1).max(2000),
    recordedAt: z.iso.datetime(),
  }),
  items: z.array(itemSchema).max(160).refine((items) => items.some((item) => item.kind === "deliverable")),
  openDecisions: z.array(z.string().trim().min(1).max(MAX_REQUEST_LENGTH)).max(160),
});

export type ApprovedScope = z.infer<typeof scopeSchema>;
export type ApprovedItem = z.infer<typeof itemSchema>;
type ScopeResult = { scope: ApprovedScope } | { error: string };
type ReplyResult = { original: string; updates: ReviewItem[] } | { error: string };

export function appendReply(original: string, reply: string): ReplyResult {
  if (reply.length > MAX_REPLY_LENGTH) return { error: "Keep the client reply to 4,000 characters or fewer." };
  if (requestError(reply)) return { error: "Paste the client’s reply before reviewing it." };
  const text = reply.trim();
  if (getSources(original).some((source) => source.label.toLowerCase() === "client reply" && source.text === text)) {
    return { error: "That reply is already attached to this review." };
  }
  const nextOriginal = `${original}\n\nClient reply:\n${text}`;
  if (nextOriginal.length > MAX_REQUEST_LENGTH) {
    return { error: "The request and replies together must fit within 8,000 characters. Keep the relevant excerpts." };
  }
  const replySources = getSources(nextOriginal).filter((source) => source.start >= original.length);
  const updates = localReview(replySources).items.flatMap((item, index) =>
    item.evidence ? [{ ...item, id: `reply-${original.length}-${index}` }] : [],
  );
  return { original: nextOriginal, updates };
}

export function collectApprovedItems(items: ReviewItem[], sources: Source[]): ApprovedItem[] {
  return items.flatMap((item) => {
    if (item.status !== "confirmed" || !item.evidence) return [];
    const source = sources.find(({ id }) => id === item.evidence?.sourceId);
    if (!source || source.kind === "notes" || !findEvidence(sources, source.id, item.evidence.quote)) return [];
    return [{ category: item.category, kind: item.kind, summary: item.summary, source: source.label, quote: item.evidence.quote }];
  });
}

export function createApprovedScope({
  project, by, message, recordedAt, items, sources, previous,
}: {
  project: string;
  by: string;
  message: string;
  recordedAt: string;
  items: ReviewItem[];
  sources: Source[];
  previous?: ApprovedScope;
}): ScopeResult {
  const approved = collectApprovedItems(items, sources);
  if (approved.length !== items.filter((item) => item.status === "confirmed").length) {
    return { error: "Check the client evidence on each confirmed item before saving the scope." };
  }
  if (!approved.some((item) => item.kind === "deliverable")) {
    return { error: "Confirm at least one deliverable with an exact client excerpt before saving a scope." };
  }
  if (!by.trim() || !/[\p{L}\p{N}]/u.test(message)) {
    return { error: "Enter who approved the scope and paste their written approval." };
  }
  const parsed = scopeSchema.safeParse({
    format: "briefready-scope",
    schemaVersion: 1,
    project: previous?.project ?? project,
    version: previous ? previous.version + 1 : 1,
    approval: { by, message, recordedAt },
    items: approved,
    openDecisions: items.filter((item) => item.status !== "confirmed").map((item) => item.summary),
  });
  if (!parsed.success || new TextEncoder().encode(serializeScope(parsed.data)).length > MAX_SCOPE_FILE_BYTES) {
    return { error: "Enter a project name and keep the scope record within the field and file size limits." };
  }
  return { scope: parsed.data };
}

export function serializeScope(scope: ApprovedScope) {
  return JSON.stringify(scope, null, 2) + "\n";
}

export function parseScope(text: string): ScopeResult {
  if (new TextEncoder().encode(text).length > MAX_SCOPE_FILE_BYTES) {
    return { error: "The project file must be 256 KB or smaller." };
  }
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
  } catch {
    return { error: "This file is not readable JSON. Choose a BriefReady project file." };
  }
  const parsed = scopeSchema.safeParse(value);
  if (!parsed.success) {
    return { error: "This file is not a supported BriefReady scope. Choose a complete project file in the supported format." };
  }
  return { scope: parsed.data };
}

export const findingLabels = {
  covered: "Already covered",
  changed: "Changes agreed scope",
  addition: "New request",
  check: "Needs review",
} as const;

export type Finding = {
  status: keyof typeof findingLabels;
  summary: string;
  quote: string;
  reason: string;
  saved?: ApprovedItem;
};

function comparableWording(text: string) {
  return text.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "")
    .replace(/^(?:(?:please|could you|can you|we need|i need|we want|i want|add|include|build) )+/, "")
    .replace(/^an? /, "");
}

export function compareScope(scope: ApprovedScope, message: string): Finding[] {
  const sources = getSources(message);
  const items = localReview(sources).items;
  const findings: Finding[] = [];
  const reviewed = new Set<string>();
  for (const { category, kind, summary, evidence } of items) {
    if (!evidence) continue;
    const quote = evidence.quote;
    reviewed.add(quote);
    const base = { summary: summary.replace(/ needs confirmation\.$/, ""), quote };
    const candidates = scope.items.filter((item) => item.category === category);
    const exact = candidates.find((item) =>
      item.kind === kind && comparableWording(item.quote) === comparableWording(quote)
      && comparableWording(item.summary) === comparableWording(base.summary),
    );
    if (exact) {
      findings.push({ ...base, status: "covered", reason: "The wording matches a saved item. Check the context before replying.", saved: exact });
      continue;
    }
    const labels = category === "feature" ? featureLabels(base.summary) : [];
    const related = candidates.filter((item) =>
      labels.some((label) => featureLabels(item.summary).includes(label)),
    );
    const reversed = related.find((item) => (item.kind === "exclusion") !== (kind === "exclusion"));
    if (related.length === 1 && reversed) {
      findings.push({ ...base, status: "changed", reason: "This request reverses a recorded scope boundary.", saved: reversed });
    } else if (labels.length && !related.length && kind === "deliverable") {
      findings.push({ ...base, status: "addition", reason: "This feature has no match in the approved items." });
    } else {
      const saved = related.length === 1 ? related[0] : candidates.length === 1 ? candidates[0] : undefined;
      findings.push({ ...base, status: "check", reason: "Check the wording against the saved scope before agreeing to a price or timeline.", saved });
    }
  }
  for (const source of sources) {
    for (const quote of new Set(splitExcerpts(source.text))) {
      if (reviewed.has(quote)) continue;
      findings.push({ status: "check", summary: "Check this request against the saved scope.", quote, reason: "The wording could not be matched to a saved item." });
      reviewed.add(quote);
    }
  }
  return findings;
}
