import { demoMode } from "@/lib/mode";
import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";
import { MoveUpRight } from "lucide-react";

export function FinalCtaSection() {
  return (
    <section className="final-cta" id="enter">
      <div className="final-cta-grid" data-scroll-reveal="mask" aria-hidden="true" />
      <div className="final-cta-meta">
        <span>TRIASE / PENANGANAN INSIDEN</span>
        <span>{demoMode ? "05" : "02"} / PENYELESAIAN</span>
      </div>
      <p className="eyebrow">DARI INVESTIGASI HINGGA PEMULIHAN</p>
      <h2 data-scroll-reveal="rise">
        PELAJARI
        <br />
        SETIAP
        <br />
        <em>INSIDEN.</em>
      </h2>
      <div className="final-cta-bottom">
        <p data-scroll-reveal="rise">
          Tinjau bukti bersama tim.
          <br />
          Simpan langkah perbaikan untuk insiden berikutnya.
        </p>
        <Link className="final-cta-button" href="/login">
          <span>MASUK</span>
          <MoveUpRight size={19} />
        </Link>
      </div>
      <BrandMark size={256} className="final-brand-mark" />
      {demoMode && <span className="final-cta-coord">
        13°45&apos;N / 100°31&apos;E <i>·</i> TR-0814-CHK <i>·</i> SIAP MEMANTAU
      </span>}
    </section>
  );
}
