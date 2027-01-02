"use client";

import { useState } from "react";
import { createBrief, createQuestions, deliverableChecklist, exampleRequest, getSources, localReview, MAX_REQUEST_LENGTH, quoteQuestions } from "../lib/review";

export type ProjectExample = { name: string; request: string };

const examples = [
  {
    id: "studio",
    name: "Pilates studio",
    title: "A website for a new Pilates studio",
    description: "The owner wants a starter website for a new studio. The freelancer needs to confirm whether the quote covers trial enquiries or a booking system.",
    request: exampleRequest,
  },
  {
    id: "photography",
    name: "Photography gallery",
    title: "A gallery for a wedding photographer",
    description: "The photographer wants to show their work before wedding season. Client logins come up in the same conversation and could change the estimate.",
    request: "I need a website with a photo gallery. The pages are Gallery, About and Contact. Maybe add login later.\n\nI’d like to launch before wedding season. I’ll send the photos. Please keep it within ₹25,000.",
  },
  {
    id: "tuition",
    name: "Tuition centre",
    title: "An admissions page with two launch dates",
    description: "A tuition centre asks for an admissions page and gives two different launch dates. The freelancer needs to confirm which date to plan around.",
    request: "Please build a landing page with a contact form. Launch by 15 March.\n\nLaunch by 18 March. I’ll send the course descriptions.",
  },
] satisfies Array<ProjectExample & {
  id: string;
  title: string;
  description: string;
}>;

export const studioExample: ProjectExample = examples[0];
const studioMessage = exampleRequest.split("\n\n", 1)[0];
const studioReview = localReview(getSources(exampleRequest)).items;
const studioChecklist = deliverableChecklist(studioReview);
const studioQuestions = quoteQuestions(studioReview);

export function SiteOverview({ onLoad, busy }: { onLoad: (example: ProjectExample) => void; busy: boolean }) {
  return (
    <section id="overview" className="site-overview" aria-labelledby="overview-title" tabIndex={-1}>
      <div className="overview-copy">
        <h1 id="overview-title">Turn client messages into <em>a clear brief.</em></h1>
        <p>Paste a WhatsApp message, email, or written call note. BriefReady gives you a checklist of the work the client asked for, a record of budget and responsibilities, and questions to send before you quote.</p>
        <div className="actions overview-actions">
          <a className="primary guide-link" href="#workspace">Start a brief</a>
          <button className="quiet" type="button" disabled={busy} onClick={() => onLoad(studioExample)}>Try the studio example</button>
        </div>
      </div>
      <figure className="review-graphic" aria-labelledby="graphic-caption">
        <figcaption id="graphic-caption">What you get <small>Studio example</small></figcaption>
        <div className="graphic-input">
          <span className="graphic-label">Client message</span>
          <blockquote>{studioMessage}</blockquote>
        </div>
        <div className="graphic-connector" aria-hidden="true" />
        <div className="graphic-results">
          <div className="graphic-output graphic-tasks">
            <span className="graphic-label">Deliverables checklist</span>
            <ul className="graphic-checklist">{studioChecklist.map((task) => <li key={task}>{task}</li>)}</ul>
          </div>
          <div className="graphic-output graphic-question">
            <span className="graphic-label">Question for the client</span>
            <p>{studioQuestions.find(({ topic }) => topic === "How it should work")?.text}</p>
          </div>
        </div>
      </figure>
    </section>
  );
}

export function SiteGuide({ onLoad, busy }: { onLoad: (example: ProjectExample) => void; busy: boolean }) {
  const [exampleIndex, setExampleIndex] = useState(0);
  const [exampleOutput, setExampleOutput] = useState<"brief" | "questions">("brief");
  const example = examples[exampleIndex];
  const sampleReview = localReview(getSources(example.request)).items;

  return (
    <>
      <section id="how-it-works" className="guide-section" aria-labelledby="how-title" tabIndex={-1}>
        <div className="guide-heading">
          <h2 id="how-title">How BriefReady works</h2>
          <p>Before quoting, use the draft to check what you can promise and the client reply to settle open decisions. After written approval, save the agreed scope as a file you can reopen when a new request comes in.</p>
        </div>
        <ol className="guide-steps">
          <li>
            <h3>Paste the input</h3>
            <p>Paste the client’s words as they wrote them. If you include your own call notes, put them under a <strong>Phone notes:</strong> heading so BriefReady can flag them for confirmation. You can paste up to {MAX_REQUEST_LENGTH.toLocaleString("en-IN")} characters.</p>
          </li>
          <li>
            <h3>Check the review</h3>
            <p><strong>Confirmed</strong> means the client stated it. <strong>Unclear</strong> means the wording needs a decision. <strong>Missing</strong> means the detail is absent. Click a quote to see it in context, then edit the review if needed.</p>
          </li>
          <li>
            <h3>Copy the brief and client reply</h3>
            <p>The brief lists deliverables, client responsibilities, budget, timing, and exclusions. The separate reply gives you up to three questions to send. You can edit either before copying.</p>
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
            <button key={item.id} className="filter-button" type="button" aria-pressed={index === exampleIndex} aria-controls="example-details" onClick={() => {
              setExampleIndex(index);
              setExampleOutput("brief");
            }}>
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
              <pre className="original example-request" tabIndex={0} aria-label="Example request preview">{example.request}</pre>
            </div>
            <div>
              <div>
                <h4>What BriefReady produces</h4>
                <div className="example-picker" role="group" aria-label="Example output">
                  <button type="button" className="filter-button" aria-pressed={exampleOutput === "brief"} onClick={() => setExampleOutput("brief")}>Product Brief</button>
                  <button type="button" className="filter-button" aria-pressed={exampleOutput === "questions"} onClick={() => setExampleOutput("questions")}>Client questions</button>
                </div>
              </div>
              <pre className="original example-output" tabIndex={0} aria-label={exampleOutput === "brief" ? "Product Brief preview" : "Client questions preview"}>
                {exampleOutput === "brief" ? createBrief(sampleReview) : createQuestions(sampleReview)}
              </pre>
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
