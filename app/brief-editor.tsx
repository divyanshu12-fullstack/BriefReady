"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ScopeWorkflow } from "./scope-workflow";
import { appendReply } from "../lib/scope";
import {
  addMissingItems,
  categories,
  createBrief,
  createQuestions,
  exampleRequest,
  findEvidence,
  getSources,
  localReview,
  MAX_REQUEST_LENGTH,
  requestError,
  type Category,
  type Evidence,
  type ItemKind,
  type Review,
  type ReviewItem,
  type Source,
  type Status,
} from "../lib/review";

const statuses: Record<Status, string> = { confirmed: "Confirmed", unclear: "Unclear", missing: "Missing" };
const methods = { ai: "AI-assisted review", local: "Local review", manual: "Manual review" };
const kinds: Record<ItemKind, string> = { deliverable: "Deliverable", detail: "Project detail", exclusion: "Explicit exclusion" };

export function BriefEditor({ aiAvailable }: { aiAvailable: boolean }) {
  const [input, setInput] = useState("");
  const [original, setOriginal] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [editingRequest, setEditingRequest] = useState(true);
  const [useAI, setUseAI] = useState(false);
  const [pending, setPending] = useState(false);
  const [inputError, setInputError] = useState("");
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<Evidence | null>(null);
  const [briefOverride, setBriefOverride] = useState<string | null>(null);
  const [questionsOverride, setQuestionsOverride] = useState<string | null>(null);
  const [draftSession, setDraftSession] = useState(0);
  const nextId = useRef(0);
  const requestField = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const highlightMark = useRef<HTMLElement>(null);
  const sources = getSources(original);

  useEffect(() => {
    if (highlight && !editingRequest) {
      highlightMark.current?.scrollIntoView({ block: "nearest" });
      highlightMark.current?.focus({ preventScroll: true });
    }
  }, [highlight, editingRequest]);

  function openReview(source: string, result: Review) {
    setOriginal(source);
    setReview(result);
    setEditingRequest(false);
    setEditingItem(null);
    setHighlight(null);
    setBriefOverride(null);
    setQuestionsOverride(null);
    setDraftSession((session) => session + 1);
    requestAnimationFrame(() => resultHeading.current?.focus());
  }

  async function submitReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const error = requestError(input);
    setInputError(error ?? "");
    if (error) {
      requestField.current?.focus();
      return;
    }
    if (!useAI) {
      openReview(input, localReview(getSources(input)));
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: input, useAI: true }),
        signal: AbortSignal.timeout(22_000),
      });
      if (!response.ok) throw new Error("Review failed");
      openReview(input, await response.json() as Review);
    } catch {
      openReview(input, localReview(getSources(input), "AI review did not finish. Continue with the local review."));
    } finally {
      setPending(false);
    }
  }

  function startManualReview() {
    const error = requestError(input);
    setInputError(error ?? "");
    if (error) {
      requestField.current?.focus();
      return;
    }
    openReview(input, { items: addMissingItems([]), method: "manual" });
  }

  function editRequest() {
    setEditingRequest(true);
    setInput(original);
    setInputError("");
    requestAnimationFrame(() => requestField.current?.focus());
  }

  function saveItem(item: ReviewItem) {
    setReview((current) => {
      if (!current) return current;
      const exists = current.items.some((entry) => entry.id === item.id);
      return { ...current, items: exists ? current.items.map((entry) => entry.id === item.id ? item : entry) : [...current.items, item] };
    });
    setEditingItem(null);
  }

  function showEvidence(evidence: Evidence) {
    setEditingRequest(false);
    setHighlight({ ...evidence });
  }

  function addClientReply(reply: string): ReturnType<typeof appendReply> {
    if (pending || (editingRequest && input !== original)) {
      return { error: "Finish or cancel the current request edit before adding a reply." };
    }
    const result = appendReply(original, reply);
    if ("original" in result) {
      setOriginal(result.original);
      setInput(result.original);
      setEditingRequest(false);
      setHighlight(null);
      setEditingItem(null);
    }
    return result;
  }

  return (
    <>
      <header className="site-header">
        <div className="header-content">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span className="brand">BriefReady</span>
          <a className="quiet header-link" href="#scope-workflow">Open a saved scope</a>
        </div>
      </header>
      <main className="workspace">
        <div className="intro">
          <h1>Turn a client request into a brief.</h1>
          <p>Paste the messages and notes you have. Check what’s agreed, then ask about the decisions that could change your quote.</p>
        </div>

        <div className="workbench">
          <section className="panel request-panel" aria-labelledby="request-title">
            <div className="panel-heading">
              <h2 id="request-title">{editingRequest ? "Project request" : "Original request"}</h2>
              {editingRequest
                ? <button type="button" className="quiet" disabled={pending} onClick={() => { setInput(exampleRequest); setInputError(""); requestField.current?.focus(); }}>Load example</button>
                : <button type="button" className="quiet" onClick={editRequest}>Edit request</button>}
            </div>
            {editingRequest ? (
              <form onSubmit={submitReview}>
                <label className="field-label" htmlFor="request-input">Paste a client request</label>
                <p id="request-help" className="field-help">Use one message or add headings like WhatsApp:, Phone notes:, and Email:.</p>
                <textarea
                  ref={requestField}
                  id="request-input"
                  aria-describedby={inputError ? "request-help request-error" : "request-help"}
                  aria-invalid={Boolean(inputError)}
                  value={input}
                  disabled={pending}
                  onChange={(event) => { setInput(event.target.value); setInputError(""); }}
                  placeholder={"WhatsApp:\nWe need a simple website before the opening.\n\nEmail:\nI’ll send the logo and photos."}
                  spellCheck={false}
                  rows={9}
                />
                <div className="field-count">{input.length.toLocaleString("en-IN")} / {MAX_REQUEST_LENGTH.toLocaleString("en-IN")}</div>
                {inputError && <p className="error" id="request-error" role="alert">{inputError}</p>}
                {aiAvailable && (
                  <label className="opt-in"><input type="checkbox" checked={useAI} disabled={pending} onChange={(event) => setUseAI(event.target.checked)} />
                    <span><strong>Use AI review</strong><small>Sends this request to OpenAI. Remove contact details and credentials before sending.</small></span>
                  </label>
                )}
                <div className="actions">
                  <button type="submit" className="primary" disabled={pending}>{pending ? "Reviewing…" : review ? "Review updated request" : "Review request"}</button>
                  <button type="button" className="quiet" disabled={pending} onClick={startManualReview}>Review manually</button>
                  {review && <button type="button" className="quiet" disabled={pending} onClick={() => { setEditingRequest(false); setInputError(""); }}>Cancel edit</button>}
                </div>
                {review && <p className="field-help">Reviewing the updated request replaces the current review and draft.</p>}
              </form>
            ) : (
              <>
                <p className="field-help">Select a quoted excerpt in the review to find it here.</p>
                <pre className="original">{highlight
                  ? <>{original.slice(0, highlight.start)}<mark ref={highlightMark} tabIndex={-1}>{original.slice(highlight.start, highlight.end)}</mark>{original.slice(highlight.end)}</>
                  : original}</pre>
              </>
            )}
          </section>

          <section className="panel review-panel" aria-labelledby="review-title" aria-busy={pending}>
            <div className="panel-heading">
              <h2 id="review-title" ref={resultHeading} tabIndex={-1}>Request review</h2>
              {review && <span className="method">{methods[review.method]}</span>}
            </div>
            {!review ? (
              <div className="empty">
                <div className="status-key"><span className="status confirmed">Confirmed</span><span className="status unclear">Unclear</span><span className="status missing">Missing</span></div>
                <h3>{pending ? "Reviewing your request" : "Your review will appear here"}</h3>
                <p>{pending ? "You can edit the results when the review is ready." : "Check the evidence, fill the gaps, and copy a draft to use in your next client conversation."}</p>
              </div>
            ) : (
              <>
                <p className="field-help">{review.notice ?? "Check the wording against the original before sharing your brief."}</p>
                <div className="status-key status-counts" aria-label="Review totals">
                  {Object.entries(statuses).map(([status, label]) => <span key={status} className={`status ${status}`}>{label} <b>{review.items.filter((item) => item.status === status).length}</b></span>)}
                </div>
                <a className="quiet workflow-link" href="#scope-workflow">Add a client reply or save scope</a>
                <div className="items">
                  {review.items.map((item) => (
                    <article className="item" key={item.id}>
                      <div className="item-heading">
                        <span className={`status ${item.status}`}>{statuses[item.status]}</span>
                        <span className="category">{categories[item.category]}</span>
                        <button type="button" className="quiet edit-item" aria-label={`Edit: ${item.summary}`} onClick={() => setEditingItem(editingItem === item.id ? null : item.id)}>Edit</button>
                      </div>
                      <p className="item-summary">{item.summary}</p>
                      {item.evidence && (
                        <button type="button" className="evidence" onClick={() => showEvidence(item.evidence!)}>
                          <span>{sources.find((source) => source.id === item.evidence?.sourceId)?.label}</span>
                          <q>{item.evidence.quote}</q>
                        </button>
                      )}
                      {editingItem === item.id && <ItemEditor item={item} sources={sources} onSave={saveItem} onCancel={() => setEditingItem(null)} />}
                    </article>
                  ))}
                </div>
                {editingItem === "new"
                  ? <ItemEditor sources={sources} onSave={(item) => saveItem({ ...item, id: `manual-${++nextId.current}` })} onCancel={() => setEditingItem(null)} />
                  : <button type="button" className="quiet add-item" onClick={() => setEditingItem("new")}>+ Add a review item</button>}
              </>
            )}
          </section>
        </div>

        {review && (
          <div className="outputs">
            <CopyEditor id="draft-brief" title="Draft brief" help="Edit the brief and checklist before copying." label="Copy brief" value={briefOverride ?? createBrief(review.items)} onChange={setBriefOverride} reset={briefOverride === null ? undefined : () => setBriefOverride(null)} />
            <CopyEditor id="client-questions" title="Questions for the client" help="Up to three open decisions to confirm before quoting." label="Copy questions" value={questionsOverride ?? createQuestions(review.items)} onChange={setQuestionsOverride} reset={questionsOverride === null ? undefined : () => setQuestionsOverride(null)} />
          </div>
        )}
        <ScopeWorkflow
          original={original}
          review={review}
          sources={sources}
          draftSession={draftSession}
          onAppend={addClientReply}
          onApply={(item, replaceId) => saveItem({ ...item, id: replaceId || item.id })}
        />
      </main>
    </>
  );
}

function ItemEditor({ item, sources, onSave, onCancel }: {
  item?: ReviewItem;
  sources: Source[];
  onSave: (item: ReviewItem) => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<Status>(item?.status ?? "missing");
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? "detail");
  const [category, setCategory] = useState<Category>(item?.category ?? "feature");
  const [summary, setSummary] = useState(item?.summary ?? "");
  const [sourceId, setSourceId] = useState(item?.evidence?.sourceId ?? sources[0]?.id ?? "");
  const [quote, setQuote] = useState(item?.evidence?.quote ?? "");
  const [question, setQuestion] = useState(item?.question ?? "");
  const [error, setError] = useState("");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!summary.trim()) {
      setError("Describe the requirement or open decision.");
      return;
    }
    const evidence = status === "missing" ? null : findEvidence(sources, sourceId, quote);
    if (status !== "missing" && !evidence) {
      setError("Paste an exact excerpt that occurs once in the selected source. Add surrounding words if it repeats.");
      return;
    }
    if (status === "confirmed" && sources.find((source) => source.id === sourceId)?.kind === "notes") {
      setError("Keep freelancer call notes as unclear until you have the client’s confirmation.");
      return;
    }
    onSave({ id: item?.id ?? "", status, kind, category, summary: summary.trim(), question: question.trim(), evidence });
  }

  return (
    <form className="item-editor" onSubmit={save}>
      <div className="editor-grid">
        <label>Status<select value={status} onChange={(event) => setStatus(event.target.value as Status)}>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as Category)}>{Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <label>Requirement or open decision<input autoFocus value={summary} maxLength={400} onChange={(event) => setSummary(event.target.value)} /></label>
      {status !== "missing" && <>
        <div className="editor-grid">
          <label>Original source<select value={sourceId} onChange={(event) => setSourceId(event.target.value)}>{sources.map((source) => <option key={source.id} value={source.id}>{source.label} ({source.id})</option>)}</select></label>
          <label>Brief section<select value={kind} onChange={(event) => setKind(event.target.value as ItemKind)}>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </div>
        <label>Exact excerpt<textarea value={quote} maxLength={800} rows={2} onChange={(event) => setQuote(event.target.value)} /></label>
      </>}
      {status !== "confirmed" && <label>Question for the client <small>(optional)</small><input value={question} maxLength={260} onChange={(event) => setQuestion(event.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions"><button type="submit" className="primary">Save item</button><button type="button" className="quiet" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function CopyEditor({ id, title, help, label, value, onChange, reset }: {
  id: string;
  title: string;
  help: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  reset?: () => void;
}) {
  const [message, setMessage] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage("Text selected. Use your device’s copy command.");
    }
  }

  return (
    <section className="panel output-panel" aria-labelledby={`${id}-title`}>
      <div className="panel-heading"><h2 id={`${id}-title`}><label htmlFor={id}>{title}</label></h2></div>
      <p className="field-help" id={`${id}-help`}>{help}</p>
      <textarea id={id} ref={field} aria-describedby={`${id}-help`} value={value} onChange={(event) => { setMessage(""); onChange(event.target.value); }} rows={9} />
      <div className="actions">
        <button type="button" className="primary" disabled={!value.trim()} onClick={copy}>{label}</button>
        {reset && <button type="button" className="quiet" onClick={() => { setMessage(""); reset(); }}>Regenerate from review</button>}
        <span className="copy-message" role="status">{message}</span>
      </div>
    </section>
  );
}
