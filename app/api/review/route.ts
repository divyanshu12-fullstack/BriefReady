import { z } from "zod";
import {
  addMissingItems,
  getSources,
  localReview,
  MAX_REQUEST_LENGTH,
  requestError,
  verifySuggestions,
} from "../../../lib/review.ts";
import { modelReview, OpenRouterOutputLimitError, OpenRouterRequestError } from "../../../lib/openrouter.ts";

const requestSchema = z.object({
  text: z.string().max(MAX_REQUEST_LENGTH),
  useAI: z.boolean(),
});
const bodyLimit = MAX_REQUEST_LENGTH * 6 + 64;
const callsPerMinute = 12;
let usageWindow = 0;
let calls = 0;

function aiFailureMessage(error: unknown) {
  if (error instanceof OpenRouterOutputLimitError) {
    return "OpenRouter reached its response limit before finishing. Try reviewing a shorter part of the request.";
  }
  if (error instanceof OpenRouterRequestError) {
    switch (error.status) {
      case 401: return "OpenRouter rejected the API key. Check the key in your settings before trying AI again.";
      case 402: return "OpenRouter rejected the request because of a credit or spending limit. Check your OpenRouter balance and key limit.";
      case 403: return "OpenRouter denied access. Check whether your account can use the selected model.";
      case 404: return "OpenRouter couldn’t find an available match for the selected model. Check your model settings.";
      case 429:
      case 503:
      case 529: return "OpenRouter is busy or has reached a request limit. Try AI again in a moment.";
      case 408:
      case 524: return "OpenRouter took too long to respond. You can try AI again in a moment.";
    }
  }
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "OpenRouter took too long to respond. You can try AI again in a moment.";
  }
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return "OpenRouter’s reply couldn’t be turned into a review.";
  }
  return "OpenRouter couldn’t complete the review. Try AI again in a moment.";
}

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
  if (!key) return Response.json(localReview(sources, "AI review needs an OpenRouter API key."));

  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== usageWindow) {
    usageWindow = minute;
    calls = 0;
  }
  if (calls >= callsPerMinute) {
    return Response.json(localReview(sources, "BriefReady has reached its AI request limit. Try AI again in a minute."));
  }
  calls++;

  try {
    const suggestions = await modelReview(sources, key, request.signal);
    const items = verifySuggestions(sources, suggestions);
    if (!items.length) {
      return Response.json(localReview(sources, "OpenRouter didn’t return any findings we could check against the client’s words."));
    }
    return Response.json({
      method: "ai",
      items: addMissingItems(items),
      notice: items.length < suggestions.length ? "Only findings we could check against the client’s words are shown. Add any important details we missed." : undefined,
    });
  } catch (error) {
    return Response.json(localReview(sources, aiFailureMessage(error)));
  }
}
