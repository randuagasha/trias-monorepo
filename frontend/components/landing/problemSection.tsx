const signals = [
  { source: "ALERTING", detail: "Checkout errors cross the P1 threshold", reading: "14:30:04" },
  {
    source: "DEPLOYMENT",
    detail: "Worker concurrency changed from 4 to 12",
    reading: "14:29:52",
  },
  { source: "DATABASE", detail: "Connection pool holds at 12 / 12", reading: "14:30:08" },
  {
    source: "CUSTOMER IMPACT",
    detail: "42 requests fail before the cause is clear",
    reading: "14:30:11",
  },
];

export function ProblemSection() {
  return (
    <section className="failure-section" id="problem" aria-labelledby="problem-title">
      <div className="problem-topline">
        <span>02 / THE INVESTIGATION GAP</span>
        <span>INCIDENT / TR-0814-CHK</span>
        <span className="problem-rule" data-scroll-reveal="line" aria-hidden="true" />
      </div>
      <div className="problem-layout">
        <div className="problem-heading" data-scroll-reveal="rise">
          <p className="eyebrow">THE FIRST ERROR IS NEVER THE WHOLE STORY.</p>
          <h2 id="problem-title">
            ONE FAILURE.
            <br />
            <em>
              A THOUSAND
              <br />
              QUESTIONS.
            </em>
          </h2>
          <div className="failure-callout">
            <strong>42</strong>
            <span>
              REQUESTS FAILED
              <br />
              IN 4.8 SECONDS
            </span>
          </div>
        </div>
        <div className="problem-reading">
          <p className="problem-lead" data-scroll-reveal="rise">
            The signal is easy to find. The cause is buried across services, logs, and a change
            that looked harmless on its own.
          </p>
          <div className="problem-signals" data-scroll-stagger aria-label="Signals collected during the incident">
            {signals.map((signal, index) => (
              <article className="problem-signal" key={signal.source} data-scroll-reveal="rise">
                <span className="problem-signal-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <small>{signal.source}</small>
                  <strong>{signal.detail}</strong>
                </div>
                <code>{signal.reading}</code>
              </article>
            ))}
          </div>
          <p className="problem-foot">
            ONE DEPLOY. WORKER CONCURRENCY +3×. <span>THE CAUSE IS TWO SERVICES AWAY.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
