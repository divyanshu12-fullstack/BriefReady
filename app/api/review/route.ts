import { z } from "zod";
import {
  addMissingItems,
  getSources,
  localReview,
  MAX_REQUEST_LENGTH,
  requestError,
  verifySuggestions,
} from "../../../lib/review.ts";
import { modelReview } from "../../../lib/openrouter.ts";

const requestSchema = z.object({
  text: z.string().max(MAX_REQUEST_LENGTH),
  useAI: z.boolean(),
});
const bodyLimit = MAX_REQUEST_LENGTH * 6 + 64;
const callsPerMinute = 12;
let usageWindow = 0;
let calls = 0;

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > bodyLimit) {
    return Response.json({ error: "Keep the request to 8,000 characters or fewer." }, { status: 413 });
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > bodyLimit) {
      return Response.json({ error: "Keep the request to 8,000 characters or fewer." }, { status: 413 });
    }
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "The request could not be read. Try pasting it again." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Send one project request of up to 8,000 characters." }, { status: 400 });
  }
  const { text, useAI } = parsed.data;
  const error = requestError(text);
  if (error) return Response.json({ error }, { status: 400 });
  const sources = getSources(text);
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!useAI) return Response.json(localReview(sources));
  if (!key) return Response.json(localReview(sources, "AI review is unavailable. Continue with the local review."));

  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== usageWindow) {
    usageWindow = minute;
    calls = 0;
  }
  if (calls >= callsPerMinute) {
    return Response.json(localReview(sources, "AI review is busy. Continue with the local review."));
  }
  calls++;

  try {
    const suggestions = await modelReview(sources, key, request.signal);
    const items = verifySuggestions(sources, suggestions);
    if (!items.length) {
      return Response.json(localReview(sources, "The AI review found no verifiable excerpts. Check the request using the local review."));
    }
    return Response.json({
      method: "ai",
      items: addMissingItems(items),
      notice: items.length < suggestions.length ? "Some suggestions had incomplete evidence. Check the original before relying on the draft." : undefined,
    });
  } catch {
    return Response.json(localReview(sources, "AI review did not finish. The original is still here, and you can continue with the local review."));
  }
}
