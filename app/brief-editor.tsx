"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ScopeWorkflow } from "./scope-workflow";
import { SiteGuide, SiteOverview, studioExample, type ProjectExample } from "./site-guide";
import { SiteHeader } from "./site-header";
import { appendReply } from "../lib/scope";
import {
  addMissingItems,
  categories,
  createBrief,
  createQuestions,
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
const filters = { all: "All", ...statuses } as const;
type ReviewFilter = keyof typeof filters;
const reviewGroups = {
  confirmed: { title: "Confirmed by the client", empty: "No details have a clear client quote yet." },
  unclear: { title: "Needs clarification", empty: "No tentative or conflicting details were flagged." },
  missing: { title: "Missing from the request", empty: "No missing details were flagged." },
} satisfies Record<Status, { title: string; empty: string }>;
const reviewStatuses = Object.keys(reviewGroups) as Status[];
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
  const [scopeFileError, setScopeFileError] = useState("");
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [showOriginal, setShowOriginal] = useState(false);
  const [highlight, setHighlight] = useState<(Evidence & { itemId: string }) | null>(null);
  const [briefOverride, setBriefOverride] = useState<string | null>(null);
  const [questionsOverride, setQuestionsOverride] = useState<string | null>(null);
  const [draftSession, setDraftSession] = useState(0);
  const [queuedExample, setQueuedExample] = useState<ProjectExample | null>(null);
  const [workspaceVisible, setWorkspaceVisible] = useState(false);
  const nextId = useRef(0);
  const requestField = useRef<HTMLTextAreaElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const highlightMark = useRef<HTMLElement>(null);
  const scopeFile = useRef<HTMLInputElement>(null);
  const scopeFileErrorMessage = useRef<HTMLParagraphElement>(null);
  const replaceExampleButton = useRef<HTMLButtonElement>(null);
  const workspaceSection = useRef<HTMLElement>(null);
  const workbench = useRef<HTMLDivElement>(null);
  const sources = getSources(original);
  const groupedItems: Record<Status, ReviewItem[]> = { confirmed: [], unclear: [], missing: [] };
  for (const item of review?.items ?? []) groupedItems[item.status].push(item);
  const editingStatus = review?.items.find((item) => item.id === editingItem)?.status;
  const visibleGroups = reviewStatuses.filter((status) =>
    status === filter || status === editingStatus || (filter === "all" && groupedItems[status].length > 0),
  );
  const questionDraft = review ? createQuestions(review.items) : "";
  const hasRequestEdits = Boolean(review && input !== original);
  const originalExpanded = showOriginal || Boolean(highlight);

  useEffect(() => {
    const workspace = workspaceSection.current;
    if (!workspace) return;
    const observer = new IntersectionObserver(([entry]) => setWorkspaceVisible(entry.isIntersecting), {
      rootMargin: "-12% 0px -25% 0px",
    });
    observer.observe(workspace);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (highlight && !editingRequest) {
      highlightMark.current?.scrollIntoView({ block: "nearest" });
      highlightMark.current?.focus({ preventScroll: true });
    }
  }, [highlight, editingRequest]);

  function openReview(source: string, result: Review) {
    setInput(source);
    setOriginal(source);
    setReview(result);
    setEditingRequest(false);
    setEditingItem(null);
    setHighlight(null);
    setShowOriginal(false);
    setFilter("all");
    setBriefOverride(null);
    setQuestionsOverride(null);
    setQueuedExample(null);
    setDraftSession((session) => session + 1);
    requestAnimationFrame(() => {
      workbench.current?.scrollIntoView({ block: "start" });
      resultHeading.current?.focus({ preventScroll: true });
    });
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
    setQueuedExample(null);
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
    setHighlight(null);
    setInputError("");
    requestAnimationFrame(() => requestField.current?.focus());
  }

  function cancelRequestEdit() {
    setInput(original);
    setInputError("");
    setEditingRequest(false);
    setQueuedExample(null);
  }

  function fillExample(example: ProjectExample) {
    setQueuedExample(null);
    setEditingRequest(true);
    setHighlight(null);
    setInput(example.request);
    setInputError("");
    requestAnimationFrame(() => requestField.current?.focus());
  }

  function loadExample(example: ProjectExample) {
    if (pending) return;
    if (input.trim() && input !== original && input !== example.request) {
      setEditingRequest(true);
      setQueuedExample(example);
      requestAnimationFrame(() => replaceExampleButton.current?.focus());
      return;
    }
    fillExample(example);
  }

  function saveItem(item: ReviewItem) {
    setReview((current) => {
      if (!current) return current;
      const exists = current.items.some((entry) => entry.id === item.id);
      return { ...current, items: exists ? current.items.map((entry) => entry.id === item.id ? item : entry) : [...current.items, item] };
    });
    setEditingItem(null);
  }

  function showEvidence(itemId: string, evidence: Evidence) {
    if (pending) return;
    setEditingRequest(false);
    setHighlight({ ...evidence, itemId });
  }

  function returnToReviewItem() {
    const itemId = highlight?.itemId;
    if (!itemId) return;
    const item = review?.items.find((entry) => entry.id === itemId);
    if (item && filter !== "all" && filter !== item.status) setFilter(item.status);
    setHighlight(null);
    requestAnimationFrame(() => (document.getElementById(`evidence-${itemId}`) ?? resultHeading.current)?.focus());
  }

  function addClientReply(reply: string): ReturnType<typeof appendReply> {
    if (pending || hasRequestEdits) {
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

  function reportScopeFileError(message: string) {
    setScopeFileError(message);
    if (message) requestAnimationFrame(() => scopeFileErrorMessage.current?.focus());
  }

  return (
    <>
      <SiteHeader />
      <a className="workspace-jump" href="#workspace" hidden={workspaceVisible}>
        Test it Yourself <span className="workspace-jump-arrow" aria-hidden="true" />
      </a>
      <main className="workspace">
        <SiteOverview onLoad={loadExample} busy={pending} />
        <SiteGuide onLoad={loadExample} busy={pending} />
        <section ref={workspaceSection} id="workspace" className="project-workspace" aria-labelledby="workspace-title" tabIndex={-1}>
          <div className="workspace-heading">
            <h2 id="workspace-title">Project workspace</h2>
            <div className="workspace-actions">
              <a className="quiet workflow-link" href="#examples">See all examples</a>
              <button type="button" className="quiet scope-import" onClick={() => scopeFile.current?.click()}>Open scope file</button>
            </div>
          </div>
          {scopeFileError && <p ref={scopeFileErrorMessage} tabIndex={-1} className="error scope-file-error" role="alert">{scopeFileError}</p>}

          {review && (
            <nav className="workflow-nav" aria-label="Project workflow">
              <a href="#request-title">Original</a>
              <a href="#review-results">Review</a>
              <a href="#brief-and-questions" aria-label="Drafts for questions and the brief">Drafts</a>
              <a href="#scope-workflow">Reply &amp; scope</a>
            </nav>
          )}

          <div ref={workbench} className="workbench" data-has-review={Boolean(review)}>
            <section className="panel request-panel" aria-labelledby="request-title">
              <div className="panel-heading">
                <h2 id="request-title" tabIndex={-1}>{editingRequest ? "Project request" : "Original request"}</h2>
                {editingRequest
                  ? <button type="button" className="quiet" disabled={pending} onClick={() => loadExample(studioExample)}>Load example</button>
                  : (
                    <div className="request-tools">
                      <button
                        type="button"
                        className="quiet"
                        aria-controls="original-content"
                        aria-expanded={originalExpanded}
                        onClick={() => { setShowOriginal(!originalExpanded); setHighlight(null); }}
                      >{originalExpanded ? "Hide original text" : "Show original text"}</button>
                      <button type="button" className="quiet" onClick={editRequest}>{hasRequestEdits ? "Continue editing request" : "Edit request"}</button>
                    </div>
                  )}
              </div>
              {editingRequest ? (
                <form onSubmit={submitReview}>
                  {queuedExample && (
                    <div className="example-confirmation">
                      <p>Load the {queuedExample.name} example in place of the text you’ve pasted?</p>
                      <div className="actions">
                        <button ref={replaceExampleButton} type="button" className="primary" onClick={() => fillExample(queuedExample)}>Replace pasted text</button>
                        <button type="button" className="quiet" onClick={() => { setQueuedExample(null); requestField.current?.focus(); }}>Keep my text</button>
                      </div>
                    </div>
                  )}
                  <label className="field-label" htmlFor="request-input">Paste a client request</label>
                  <p id="request-help" className="field-help">Paste the client’s message as they wrote it.</p>
                  <textarea
                    ref={requestField}
                    id="request-input"
                    aria-describedby={inputError ? "request-help request-error" : "request-help"}
                    aria-invalid={Boolean(inputError)}
                    value={input}
                    disabled={pending}
                    onChange={(event) => { setInput(event.target.value); setInputError(""); setQueuedExample(null); }}
                    placeholder="We need a simple website before the opening. I’ll send the logo and photos."
                    spellCheck={false}
                    rows={9}
                  />
                  <div className="field-count">{input.length.toLocaleString("en-IN")} / {MAX_REQUEST_LENGTH.toLocaleString("en-IN")}</div>
                  {inputError && <p className="error" id="request-error" role="alert">{inputError}</p>}
                  {aiAvailable && (
                    <label className="opt-in"><input type="checkbox" checked={useAI} disabled={pending} onChange={(event) => setUseAI(event.target.checked)} />
                      <span><strong>Use AI review</strong><small>Sends this request through OpenRouter. Remove contact details and credentials before sending.</small></span>
                    </label>
                  )}
                  <div className="request-actions">
                    <div>
                      <button type="submit" className="primary" aria-describedby="automatic-review-help" disabled={pending}>{pending ? "Reviewing…" : review ? "Review updated request" : "Review request"}</button>
                      <p className="field-help" id="automatic-review-help">Draft a review automatically.</p>
                    </div>
                    <div>
                      <button type="button" className="quiet" aria-describedby="manual-review-help" disabled={pending} onClick={startManualReview}>Review manually</button>
                      <p className="field-help" id="manual-review-help">Add the findings yourself.</p>
                    </div>
                  </div>
                  {review && <button type="button" className="quiet" disabled={pending} onClick={cancelRequestEdit}>Cancel edit</button>}
                  {review && <p className="field-help">Reviewing the updated request replaces the current review and draft.</p>}
                </form>
              ) : (
                <div id="original-content" hidden={!originalExpanded}>
                  {highlight
                    ? <button type="button" className="quiet source-return" onClick={returnToReviewItem}>Back to review item</button>
                    : <p className="field-help">Select a quoted excerpt in the review to find it here.</p>}
                  <pre className="original" tabIndex={0} aria-label="Original request text">{highlight
                    ? <>{original.slice(0, highlight.start)}<mark ref={highlightMark} tabIndex={-1}>{original.slice(highlight.start, highlight.end)}</mark>{original.slice(highlight.end)}</>
                    : original}</pre>
                </div>
              )}
            </section>

            <section id="review-results" className="panel review-panel" aria-labelledby="review-title" aria-busy={pending} tabIndex={-1}>
              <div className="panel-heading">
                <h2 id="review-title" ref={resultHeading} tabIndex={-1}>Request review</h2>
                {review && <span className="method">{methods[review.method]}</span>}
              </div>
              {!review ? (
                <div className="empty">
                  <div className="status-key"><span className="status confirmed">Confirmed</span><span className="status unclear">Unclear</span><span className="status missing">Missing</span></div>
                  <h3>{pending ? "Reviewing your request" : "Your review will appear here"}</h3>
                  <p>{pending ? "You can edit the results when the review is ready." : "See what the client confirmed, what still needs an answer, and which questions to send before quoting."}</p>
                </div>
              ) : (
                <>
                  {review.notice && <p className="field-help">{review.notice}</p>}
                  <div className="review-filters" role="group" aria-label="Filter review by status">
                    {(Object.entries(filters) as [ReviewFilter, string][]).map(([value, label]) => (
                      <button key={value} type="button" className="filter-button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                        {label} <span>{value === "all" ? review.items.length : groupedItems[value].length}</span>
                      </button>
                    ))}
                  </div>
                  {visibleGroups.map((status) => (
                    <section className="review-group" aria-labelledby={`review-${status}`} key={status}>
                      <h3 id={`review-${status}`}>{reviewGroups[status].title}</h3>
                      {groupedItems[status].length === 0 && <p className="review-group-empty">{reviewGroups[status].empty}</p>}
                      {groupedItems[status].filter((item) => filter === "all" || status === filter || item.id === editingItem).map((item) => (
                        <article className="item" key={item.id}>
                          <div className="item-heading">
                            <span className="category">
                              {categories[item.category]}{item.kind === "exclusion" && (status === "confirmed" ? " · Explicit exclusion" : " · Proposed exclusion")}
                            </span>
                            <button type="button" className="quiet edit-item" aria-label={`Edit: ${item.summary}`} onClick={() => setEditingItem(editingItem === item.id ? null : item.id)}>Edit</button>
                          </div>
                          <p className="item-summary">{item.summary}</p>
                          {item.evidence && (
                            <button
                              type="button"
                              className="evidence"
                              id={`evidence-${item.id}`}
                              aria-controls="original-content"
                              aria-pressed={highlight?.itemId === item.id}
                              disabled={pending}
                              onClick={() => showEvidence(item.id, item.evidence!)}
                            >
                              <span>{sources.find((source) => source.id === item.evidence?.sourceId)?.label}</span>
                              <q>{item.evidence.quote}</q>
                            </button>
                          )}
                          {editingItem === item.id && <ItemEditor item={item} sources={sources} onSave={(updated) => {
                            saveItem(updated);
                            if (filter !== "all" && filter !== updated.status) setFilter(updated.status);
                          }} onCancel={() => setEditingItem(null)} />}
                        </article>
                      ))}
                    </section>
                  ))}
                  {editingItem === "new"
                    ? <ItemEditor sources={sources} onSave={(item) => saveItem({ ...item, id: `manual-${++nextId.current}` })} onCancel={() => setEditingItem(null)} />
                    : <button type="button" className="quiet add-item" onClick={() => setEditingItem("new")}>+ Add a review item</button>}
                </>
              )}
            </section>
            {review && (
              <div className="outputs" id="brief-and-questions" tabIndex={-1}>
                <CopyEditor
                  key={`questions-${draftSession}`}
                  compact
                  id="client-questions"
                  title="Questions for the client"
                  help="Review or edit this message before you send it."
                  label="Copy questions"
                  value={questionsOverride ?? questionDraft}
                  emptyMessage={!questionDraft && questionsOverride === null ? "No open questions were flagged for this request." : undefined}
                  onChange={setQuestionsOverride}
                  reset={questionsOverride === null ? undefined : () => setQuestionsOverride(null)}
                />
                <CopyEditor key={`brief-${draftSession}`} id="draft-brief" title="Draft brief" help="Confirmed work, client responsibilities, budget, timing, exclusions, and open decisions." label="Copy brief" value={briefOverride ?? createBrief(review.items)} onChange={setBriefOverride} reset={briefOverride === null ? undefined : () => setBriefOverride(null)} />
              </div>
            )}
          </div>
          <ScopeWorkflow
            scopeFile={scopeFile}
            onFileError={reportScopeFileError}
            original={original}
            review={review}
            sources={sources}
            draftSession={draftSession}
            onAppend={addClientReply}
            onApply={(item, replaceId) => saveItem({ ...item, id: replaceId || item.id })}
          />
        </section>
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

function CopyEditor({ id, title, help, label, value, onChange, reset, compact = false, emptyMessage }: {
  id: string;
  title: string;
  help: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  reset?: () => void;
  compact?: boolean;
  emptyMessage?: string;
}) {
  const [feedback, setFeedback] = useState<{ value: string; message: string } | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const Container = compact ? "aside" : "section";

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback({ value, message: "Copied." });
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback({ value, message: "Text selected. Use your device’s copy command." });
    }
  }

  return (
    <Container className={compact ? "panel quote-decisions" : "panel output-panel"} aria-labelledby={`${id}-title`}>
      <div className="panel-heading">
        <h2 id={`${id}-title`}>{emptyMessage ? title : <label htmlFor={id}>{title}</label>}</h2>
        {!emptyMessage && <button type="button" className="primary copy-action" disabled={!value.trim()} onClick={copy}>{label}</button>}
      </div>
      {emptyMessage ? <p className="field-help">{emptyMessage}</p> : (
        <>
          <div className="output-help">
            <p className="field-help" id={`${id}-help`}>{help}</p>
            <span className="copy-message" role="status">{feedback?.value === value ? feedback.message : ""}</span>
          </div>
          <textarea id={id} ref={field} aria-describedby={`${id}-help`} value={value} onChange={(event) => { setFeedback(null); onChange(event.target.value); }} rows={compact ? 6 : 9} />
        </>
      )}
      {reset && <p className="field-help edited-output">Your manual edits stay here until you regenerate this text from the review.</p>}
      {reset && <button type="button" className="quiet" onClick={() => { setFeedback(null); reset(); }}>Regenerate from review</button>}
    </Container>
  );
}
