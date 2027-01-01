"use client";

import { useState } from "react";
import { exampleRequest, MAX_REQUEST_LENGTH } from "../lib/review";

export type ProjectExample = { name: string; request: string };

const examples = [
  {
    id: "studio",
    name: "Pilates studio",
    title: "A website for a new Pilates studio",
    description: "The owner sends a WhatsApp request, mentions a deadline on a call, and sets a budget by email. The freelancer needs to know whether the quote covers trial enquiries or a booking system.",
    request: exampleRequest,
    confirmed: "A studio site with location and trial enquiry information. The client will send the logo and wants to stay within ₹18,000.",
    unclear: "Online booking is mentioned as something to discuss later. The call notes tie launch to an opening date that the client hasn’t specified.",
    missing: "Who will write the website copy, and who will approve it?",
    question: "Should online booking be included at launch or saved for later?",
  },
  {
    id: "photography",
    name: "Photography gallery",
    title: "A gallery for a wedding photographer",
    description: "The photographer wants to show their work before wedding season. Client logins come up in the same conversation and could change the estimate.",
    request: "WhatsApp:\nI need a website with a photo gallery. Maybe add login later.\n\nPhone notes:\nThe photographer wants to launch before wedding season.\n\nEmail:\nI’ll send the photos. Please keep it within ₹25,000.",
    confirmed: "A website with a photo gallery. The photographer will supply the photos and set a ₹25,000 budget ceiling.",
    unclear: "Login is tentative. The call notes don’t establish a launch date.",
    missing: "Which pages should go live, and who will write the copy?",
    question: "At launch, will the gallery be public, or will clients need to sign in?",
  },
  {
    id: "tuition",
    name: "Tuition centre",
    title: "An admissions page with two launch dates",
    description: "A tuition centre sends a clear feature list in its first email. A later email gives a different launch date. The freelancer needs one date to plan around.",
    request: "Email:\nPlease build a landing page with a contact form. Launch by 15 March.\n\nEmail:\nLaunch by 18 March. I’ll send the course descriptions.",
    confirmed: "An admissions landing page with a contact form. The client will provide course descriptions.",
    unclear: "One email says 15 March and the other says 18 March. The launch date needs confirmation.",
    missing: "Who will approve the completed page?",
    question: "Which launch date should I plan for, 15 or 18 March?",
  },
] satisfies Array<ProjectExample & {
  id: string;
  title: string;
  description: string;
  confirmed: string;
  unclear: string;
  missing: string;
  question: string;
}>;

export const studioExample: ProjectExample = examples[0];

export function SiteOverview({ onLoad, busy }: { onLoad: (example: ProjectExample) => void; busy: boolean }) {
  return (
    <section id="overview" className="site-overview" aria-labelledby="overview-title" tabIndex={-1}>
      <div className="overview-copy">
        <h1 id="overview-title">Know what you’re quoting.</h1>
        <p>BriefReady turns WhatsApp messages, emails and written call notes into a project brief you can edit. See what the client agreed to, ask about the gaps, and check later requests against the scope you saved.</p>
        <div className="actions overview-actions">
          <a className="primary guide-link" href="#workspace">Start a brief</a>
          <button className="quiet" type="button" disabled={busy} onClick={() => onLoad(studioExample)}>Try the studio example</button>
        </div>
      </div>
      <figure className="review-graphic" aria-labelledby="graphic-caption">
        <figcaption id="graphic-caption">From request to question <small>Studio example</small></figcaption>
        <div className="graphic-input">
          <span className="graphic-label">Input · WhatsApp</span>
          <blockquote>Location aur trial enquiry rakhna. Online booking baad mein dekhte hain.</blockquote>
        </div>
        <div className="graphic-connector" aria-hidden="true" />
        <div className="graphic-review">
          <div><span className="status confirmed">Confirmed</span><p>Location and trial enquiries</p></div>
          <div><span className="status unclear">Unclear</span><p>Online booking at launch</p></div>
        </div>
        <div className="graphic-connector" aria-hidden="true" />
        <div className="graphic-output">
          <span className="graphic-label">Output · Question to copy</span>
          <p>Should online booking be included at launch or saved for later?</p>
        </div>
      </figure>
    </section>
  );
}

export function SiteGuide({ onLoad, busy }: { onLoad: (example: ProjectExample) => void; busy: boolean }) {
  const [exampleIndex, setExampleIndex] = useState(0);
  const example = examples[exampleIndex];

  return (
    <>
      <section id="how-it-works" className="guide-section" aria-labelledby="how-title" tabIndex={-1}>
        <div className="guide-heading">
          <h2 id="how-title">How BriefReady works</h2>
          <p>Start with the words the client sent. The review helps you turn them into something you can price, share, and refer to once work starts.</p>
        </div>
        <ol className="guide-steps">
          <li>
            <h3>Paste the input</h3>
            <p>Paste one request or combine chat, email and written call notes in the same box. Use headings such as <strong>WhatsApp:</strong>, <strong>Phone notes:</strong> and <strong>Email:</strong> to identify each source. The request can have up to {MAX_REQUEST_LENGTH.toLocaleString("en-IN")} characters.</p>
          </li>
          <li>
            <h3>Check the review</h3>
            <p><strong>Confirmed</strong> means the client stated it. <strong>Unclear</strong> means the wording needs a decision. <strong>Missing</strong> means the detail is absent. Click a quote to see it in context, then edit the review if needed.</p>
          </li>
          <li>
            <h3>Use the output</h3>
            <p>Copy the editable brief, deliverables checklist, or up to three client questions. When the client replies, review their updates and record written approval. Download the scope file to compare a later request.</p>
          </li>
        </ol>
      </section>

      <section id="examples" className="guide-section" aria-labelledby="examples-title" tabIndex={-1}>
        <div className="guide-heading">
          <h2 id="examples-title">Examples you can try</h2>
          <p>These fictional requests show three common ways a project can start. Load one into the workspace and review it yourself.</p>
        </div>
        <div className="example-picker" role="group" aria-label="Choose an example">
          {examples.map((item, index) => (
            <button key={item.id} className="filter-button" type="button" aria-pressed={index === exampleIndex} aria-controls="example-details" onClick={() => setExampleIndex(index)}>
              {item.name}
            </button>
          ))}
        </div>
        <article id="example-details" className="example-panel" aria-labelledby="selected-example">
          <div className="example-heading">
            <div>
              <h3 id="selected-example">{example.title}</h3>
              <p>{example.description}</p>
            </div>
            <button className="primary" type="button" disabled={busy} onClick={() => onLoad(example)}>Use this example</button>
          </div>
          <div className="example-grid">
            <div>
              <h4>What goes in</h4>
              <pre className="original example-request">{example.request}</pre>
            </div>
            <div>
              <h4>What to take from the review</h4>
              <dl className="example-findings">
                <div><dt><span className="status confirmed">Confirmed</span></dt><dd>{example.confirmed}</dd></div>
                <div><dt><span className="status unclear">Unclear</span></dt><dd>{example.unclear}</dd></div>
                <div><dt><span className="status missing">Missing</span></dt><dd>{example.missing}</dd></div>
              </dl>
              <div className="example-question"><strong>A question you can send</strong><p>{example.question}</p></div>
            </div>
          </div>
        </article>
      </section>

      <section id="use-cases" className="guide-section use-cases" aria-labelledby="use-cases-title" tabIndex={-1}>
        <div className="guide-heading">
          <h2 id="use-cases-title">When to use it</h2>
          <p>Three points in a freelance project where a clear record saves a round of guessing.</p>
        </div>
        <dl className="use-case-list">
          <div><dt>Before sending a fixed-price quote</dt><dd>A shop owner asks for a “simple” website. Confirm the pages, features and deadline first so you can price the work you actually agree to deliver.</dd></div>
          <div><dt>After a planning call</dt><dd>Paste your written notes and turn uncertain points into questions. Add the client’s reply when they confirm who supplies the content and when it will be ready.</dd></div>
          <div><dt>When a client adds work after approval</dt><dd>Open the agreed scope and compare the new message. If the site was approved with WhatsApp enquiries and the client now wants booking and deposits, you can discuss a revised quote with the original agreement beside it.</dd></div>
        </dl>
        <a className="primary guide-link" href="#workspace">Go to the workspace</a>
      </section>
    </>
  );
}
