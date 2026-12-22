import Link from "next/link";
import { MoveUpRight } from "lucide-react";

export function FinalCtaSection() {
  return (
    <section className="final-cta" id="enter">
      <div className="final-cta-grid" data-scroll-reveal="mask" aria-hidden="true" />
      <div className="final-cta-meta">
        <span>TRIASE / INCIDENT RESPONSE SYSTEM</span>
        <span>FIELD NOTE 05 / RESOLUTION</span>
      </div>
      <p className="eyebrow">FROM PRODUCTION FAILURE TO SHARED UNDERSTANDING.</p>
      <h2 data-scroll-reveal="rise">
        MAKE EVERY
        <br />
        INCIDENT LEAVE
        <br />
        <em>AN ANSWER.</em>
      </h2>
      <div className="final-cta-bottom">
        <p data-scroll-reveal="rise">
          Evidence you can inspect.
          <br />
          Decisions that stay human.
        </p>
        <Link className="final-cta-button" href="/login">
          <span>ENTER THE SYSTEM</span>
          <MoveUpRight size={19} />
        </Link>
      </div>
      <div className="final-wordmark" aria-hidden="true">
        TRIASE<span>®</span>
      </div>
      <span className="final-cta-coord">
        13°45&apos;N / 100°31&apos;E <i>·</i> TR-0814-CHK <i>·</i> READY FOR THE NEXT SIGNAL
      </span>
    </section>
  );
}
