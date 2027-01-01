"use client";

import { useRef, useState, type ChangeEvent, type FormEvent, type RefObject } from "react";
import { categories, exampleRequest, requestError, type Review, type ReviewItem, type Source } from "../lib/review";
import {
  appendReply,
  collectApprovedItems,
  compareScope,
  createApprovedScope,
  exampleFollowUp,
  exampleReply,
  findingLabels,
  MAX_REPLY_LENGTH,
  MAX_SCOPE_FILE_BYTES,
  parseScope,
  serializeScope,
  type ApprovedScope,
  type Finding,
} from "../lib/scope";

type ReplyResult = ReturnType<typeof appendReply>;

export function ScopeWorkflow({ scopeFile, original, review, sources, draftSession, onAppend, onApply }: {
  scopeFile: RefObject<HTMLInputElement | null>;
  original: string;
  review: Review | null;
  sources: Source[];
  draftSession: number;
  onAppend: (reply: string) => ReplyResult;
  onApply: (item: ReviewItem, replaceId: string) => void;
}) {
  const [scope, setScope] = useState<ApprovedScope | null>(null);
  const [scopeSession, setScopeSession] = useState(0);
  const [fileError, setFileError] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const importSequence = useRef(0);
  const scopeHeading = useRef<HTMLHeadingElement>(null);
  const fileErrorMessage = useRef<HTMLParagraphElement>(null);

  function openScope(nextScope: ApprovedScope, message: string) {
    importSequence.current++;
    setScope(nextScope);
    setScopeSession((session) => session + 1);
    setFileError("");
    setFileMessage(message);
    requestAnimationFrame(() => scopeHeading.current?.focus());
  }

  function showFileError(message: string) {
    setFileError(message);
    requestAnimationFrame(() => fileErrorMessage.current?.focus());
  }

  async function importScope(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const sequence = ++importSequence.current;
    setFileError("");
    setFileMessage("");
    if (file.size > MAX_SCOPE_FILE_BYTES) {
      showFileError("The project file must be 256 KB or smaller.");
      return;
    }
    try {
      const parsed = parseScope(await file.text());
      if (sequence !== importSequence.current) return;
      if ("error" in parsed) {
        showFileError(parsed.error);
        return;
      }
      openScope(parsed.scope, "Saved scope opened.");
    } catch {
      if (sequence === importSequence.current) showFileError("The file could not be opened. Try choosing it again.");
    }
  }

  function downloadScope(current: ApprovedScope) {
    const name = current.project.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70);
    const url = URL.createObjectURL(new Blob([serializeScope(current)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name || "briefready-scope"}-v${current.version}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFileMessage("Scope download started.");
  }

  return (
    <section className="scope-workflow" id="scope-workflow" aria-labelledby="workflow-title">
      <div className="workflow-heading">
        <h2 id="workflow-title">Client follow-up and scope</h2>
        <button type="button" className="quiet" onClick={() => scopeFile.current?.click()}>Open scope file</button>
        <input ref={scopeFile} type="file" accept=".json,application/json" aria-label="BriefReady scope file" hidden onChange={importScope} />
      </div>
      {fileError && <p ref={fileErrorMessage} tabIndex={-1} className="error scope-file-error" role="alert">{fileError}</p>}

      {review && (
        <div className="scope-grid">
          <ReplyReview key={draftSession} original={original} items={review.items} onAppend={onAppend} onApply={onApply} />
          <ApprovalEditor
            key={scopeSession}
            review={review}
            sources={sources}
            previous={scope}
            onSave={(nextScope) => openScope(nextScope, "Approval recorded. Download the scope file to keep a copy.")}
          />
        </div>
      )}

      {scope ? (
        <div className="scope-grid approved-grid">
          <section className="panel saved-scope" aria-labelledby="saved-title">
            <div className="panel-heading">
              <h2 id="saved-title" ref={scopeHeading} tabIndex={-1}>Approved scope</h2>
              <span className="status confirmed">Version {scope.version}</span>
            </div>
            <h3>{scope.project}</h3>
            <p className="field-help">
              Approved by {scope.approval.by} · Recorded {new Date(scope.approval.recordedAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
            </p>
            <div className="actions scope-download">
              <button type="button" className="primary" onClick={() => downloadScope(scope)}>Download scope file</button>
              {fileMessage && <span className="copy-message" role="status">{fileMessage}</span>}
            </div>
            <blockquote className="approval-quote">{scope.approval.message}</blockquote>
            {(["deliverable", "detail", "exclusion"] as const).map((kind) => {
              const items = scope.items.filter((item) => item.kind === kind);
              if (!items.length) return null;
              const labels = { deliverable: "Deliverables", detail: "Agreed details", exclusion: "Explicit exclusions" };
              return <div className="saved-group" key={kind}>
                <h4>{labels[kind]}</h4>
                <ul>
                  {items.map((item, index) => <li key={index}>
                    <strong>{item.summary}</strong>
                    <small>{item.source} · <q>{item.quote}</q></small>
                  </li>)}
                </ul>
              </div>;
            })}
            {scope.openDecisions.length > 0 && (
              <details className="open-decisions">
                <summary>Open at approval ({scope.openDecisions.length})</summary>
                <ul>{scope.openDecisions.map((decision, index) => <li key={index}>{decision}</li>)}</ul>
              </details>
            )}
            <p className="field-help">The file contains approved excerpts and the approval message. Keep it with your project records.</p>
          </section>

          <ScopeComparison key={scopeSession} scope={scope} />
        </div>
      ) : !review && (
        <p className="field-help">Review a request to record an agreed scope, or open a saved file to compare a later request.</p>
      )}
    </section>
  );
}

function ReplyReview({ original, items, onAppend, onApply }: {
  original: string;
  items: ReviewItem[];
  onAppend: (reply: string) => ReplyResult;
  onApply: (item: ReviewItem, replaceId: string) => void;
}) {
  const [reply, setReply] = useState("");
  const [updates, setUpdates] = useState<ReviewItem[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = onAppend(reply);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError("");
    setReply("");
    setUpdates((current) => [...current, ...result.updates]);
    setMessage(result.updates.length
      ? "Reply added to the original. Review each suggested update before applying it."
      : "Reply added to the original. Use an exact excerpt from it to edit or add a review item.");
  }

  return (
    <section className="panel" aria-labelledby="reply-title">
      <div className="panel-heading">
        <h2 id="reply-title">Review a client reply</h2>
        {original.startsWith(exampleRequest) && (
          <button className="quiet" type="button" onClick={() => { setReply(exampleReply); setError(""); }}>Load studio reply</button>
        )}
      </div>
      <form onSubmit={submit}>
        <label className="field-label" htmlFor="reply-input">Paste the client’s reply</label>
        <p className="field-help" id="reply-help">Use the words the client sent. Your existing review stays in place while you check the suggested updates.</p>
        <textarea
          id="reply-input"
          value={reply}
          aria-describedby={error ? "reply-help reply-error" : "reply-help"}
          aria-invalid={Boolean(error)}
          onChange={(event) => { setReply(event.target.value); setError(""); }}
          rows={4}
          maxLength={MAX_REPLY_LENGTH + 1}
          placeholder="One page works. Please use WhatsApp for trial enquiries."
        />
        {error && <p className="error" id="reply-error" role="alert">{error}</p>}
        <div className="actions">
          <button type="submit" className="primary">Review reply</button>
          <a className="quiet workflow-link" href="#approval-title">Go to approval</a>
        </div>
      </form>
      {message && <p className="field-help" role="status">{message}</p>}
      {updates.map((item) => (
        <ReplyUpdate key={item.id} item={item} current={items} onSkip={() => {
          setUpdates((all) => all.filter(({ id }) => id !== item.id));
          setMessage("Suggestion skipped. The client’s words are still in the original request.");
        }} onApply={(replaceId) => {
          onApply(item, replaceId);
          setUpdates((all) => all.filter(({ id }) => id !== item.id));
          setMessage(replaceId ? "Review item replaced. The original wording is still available." : "Update added to the review.");
        }} />
      ))}
    </section>
  );
}

function ReplyUpdate({ item, current, onApply, onSkip }: {
  item: ReviewItem;
  current: ReviewItem[];
  onApply: (replaceId: string) => void;
  onSkip: () => void;
}) {
  const [replaceId, setReplaceId] = useState("");
  const related = current.filter((entry) => entry.category === item.category);
  const others = current.filter((entry) => entry.category !== item.category);
  return (
    <article className="reply-update">
      <span className={`status ${item.status}`}>{item.status === "confirmed" ? "Confirmed" : "Unclear"}</span>
      {item.kind === "exclusion" && <span className="category reply-exclusion">{item.status === "confirmed" ? "Explicit exclusion" : "Proposed exclusion"}</span>}
      <p><strong>{item.summary}</strong></p>
      <p className="field-help"><q>{item.evidence?.quote}</q></p>
      <div className="update-actions">
        <label className="field-label">Apply to
          <select value={replaceId} onChange={(event) => setReplaceId(event.target.value)}>
            <option value="">Add as a review item</option>
            {related.length > 0 && <optgroup label="Related review items">
              {related.map((entry) => <option key={entry.id} value={entry.id}>{entry.summary}</option>)}
            </optgroup>}
            {others.length > 0 && <optgroup label="Other review items">
              {others.map((entry) => <option key={entry.id} value={entry.id}>{entry.summary}</option>)}
            </optgroup>}
          </select>
        </label>
        <button className="quiet" type="button" onClick={() => onApply(replaceId)}>{replaceId ? "Replace item" : "Add to review"}</button>
        <button className="quiet" type="button" aria-label={`Skip suggestion: ${item.summary}`} onClick={onSkip}>Skip</button>
      </div>
    </article>
  );
}

function ApprovalEditor({ review, sources, previous, onSave }: {
  review: Review;
  sources: Source[];
  previous: ApprovedScope | null;
  onSave: (scope: ApprovedScope) => void;
}) {
  const [project, setProject] = useState("");
  const [by, setBy] = useState("");
  const [message, setMessage] = useState("");
  const [confirmedSnapshot, setConfirmedSnapshot] = useState<string | null>(null);
  const [revision, setRevision] = useState(false);
  const [error, setError] = useState("");
  const approved = collectApprovedItems(review.items, sources);
  const openCount = review.items.filter((item) => item.status !== "confirmed").length;
  const scopeSignature = JSON.stringify(approved);
  const checked = confirmedSnapshot === scopeSignature;
  const canSave = approved.some((item) => item.kind === "deliverable");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked) {
      setError("Confirm that the client approved these items before saving.");
      return;
    }
    const result = createApprovedScope({
      project, by, message, recordedAt: new Date().toISOString(), items: review.items, sources,
      previous: revision ? previous ?? undefined : undefined,
    });
    if ("error" in result) {
      setError(result.error);
      return;
    }
    onSave(result.scope);
  }

  return (
    <section className="panel" aria-labelledby="approval-title">
      <div className="panel-heading"><h2 id="approval-title">Record client approval</h2></div>
      <p className="field-help">Save the confirmed review items after the client approves them in writing. Open decisions stay visible as unresolved.</p>
      <details className="open-decisions">
        <summary>Preview the scope ({approved.length} confirmed, {openCount} open)</summary>
        {approved.length > 0
          ? <ul>{approved.map((item, index) => <li key={index}>{item.summary}{item.kind === "exclusion" ? " (excluded)" : ""}</li>)}</ul>
          : <p>No confirmed items yet.</p>}
      </details>
      {!canSave && <p className="field-help">Confirm at least one deliverable with a client excerpt to save a scope.</p>}
      <form className="approval-form" onSubmit={save}>
        {previous && (
          <label className="opt-in"><input type="checkbox" checked={revision} onChange={(event) => setRevision(event.target.checked)} />
            <span>Save the current review as version {previous.version + 1} of {previous.project}</span>
          </label>
        )}
        {!revision && <label className="field-label">Project name<input value={project} maxLength={120} required onChange={(event) => setProject(event.target.value)} /></label>}
        <label className="field-label">Approved by<input value={by} maxLength={120} required onChange={(event) => setBy(event.target.value)} /></label>
        <label className="field-label">Client’s written approval<textarea value={message} maxLength={2000} rows={3} required onChange={(event) => setMessage(event.target.value)} /></label>
        <label className="opt-in"><input type="checkbox" checked={checked} onChange={(event) => {
          setConfirmedSnapshot(event.target.checked ? scopeSignature : null);
          setError("");
        }} />
          <span>The client approved the scope shown above.</span>
        </label>
        {confirmedSnapshot !== null && !checked && <p className="field-help" role="status">The confirmed scope changed. Review it before confirming approval again.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="primary" disabled={!canSave}>Save approved scope</button></div>
      </form>
    </section>
  );
}

function ScopeComparison({ scope }: { scope: ApprovedScope }) {
  const [message, setMessage] = useState("");
  const [findings, setFindings] = useState<Finding[]>([]);
  const [error, setError] = useState("");
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  function change(value: string) {
    setMessage(value);
    setFindings([]);
    setError("");
  }

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = requestError(message, "Paste a later client request before comparing.");
    if (invalid) {
      setError(invalid);
      return;
    }
    setError("");
    setFindings(compareScope(scope, message));
    requestAnimationFrame(() => resultsHeading.current?.focus());
  }

  return (
    <section className="panel" aria-labelledby="comparison-title">
      <div className="panel-heading">
        <h2 id="comparison-title">Check a later request</h2>
        <button className="quiet" type="button" onClick={() => change(exampleFollowUp)}>Load sample follow-up</button>
      </div>
      <p className="field-help" id="comparison-help">Compare a new message with approved version {scope.version}. Check the results before you revise the quote or timeline.</p>
      <form onSubmit={compare}>
        <label className="field-label" htmlFor="follow-up">Paste the later request</label>
        <textarea id="follow-up" rows={4} value={message} aria-describedby={error ? "comparison-help comparison-error" : "comparison-help"} aria-invalid={Boolean(error)} onChange={(event) => change(event.target.value)} />
        {error && <p className="error" id="comparison-error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="primary">Compare with approved scope</button></div>
      </form>
      {findings.length > 0 && (
        <div className="findings">
          <h3 id="comparison-results" ref={resultsHeading} tabIndex={-1}>Comparison results</h3>
          <p className="field-help" role="status">{findings.length} {findings.length === 1 ? "item" : "items"} to check against the saved scope.</p>
          {findings.map((finding, index) => (
            <article className="finding" key={index}>
              <span className={`status finding-${finding.status}`}>{findingLabels[finding.status]}</span>
              <p className="item-summary">{finding.summary}</p>
              <p className="field-help">{finding.reason}</p>
              <dl>
                <div><dt>Later request</dt><dd><q>{finding.quote}</q></dd></div>
                {finding.saved && <div><dt>Approved scope</dt><dd>{finding.saved.summary}<br /><q>{finding.saved.quote}</q></dd></div>}
              </dl>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
