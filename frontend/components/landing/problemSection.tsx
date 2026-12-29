const signals = [
  { source: "PERINGATAN", detail: "Gangguan checkout mencapai tingkat P1", reading: "14:30:04" },
  {
    source: "DEPLOY",
    detail: "Jumlah tugas paralel naik dari 4 menjadi 12",
    reading: "14:29:52",
  },
  { source: "DATABASE", detail: "Seluruh 12 koneksi database terpakai", reading: "14:30:08" },
  {
    source: "DAMPAK PELANGGAN",
    detail: "42 permintaan gagal",
    reading: "14:30:11",
  },
];

export function ProblemSection() {
  return (
    <section className="failure-section" id="problem" aria-labelledby="problem-title">
      <div className="problem-topline">
        <span>02 / MENCARI PENYEBAB</span>
        <span>INSIDEN / TR-0814-CHK</span>
        <span className="problem-rule" data-scroll-reveal="line" aria-hidden="true" />
      </div>
      <div className="problem-layout">
        <div className="problem-heading" data-scroll-reveal="rise">
          <p className="eyebrow">MELIHAT GEJALA AWAL</p>
          <h2 id="problem-title">
            CHECKOUT
            <br />
            <em>
              GAGAL.
              <br />
              KENAPA?
            </em>
          </h2>
          <div className="failure-callout">
            <strong>42</strong>
            <span>
              PERMINTAAN GAGAL
              <br />
              DALAM 4,8 DETIK
            </span>
          </div>
        </div>
        <div className="problem-reading">
          <p className="problem-lead" data-scroll-reveal="rise">
            Untuk menemukan penyebabnya, tim perlu memeriksa beberapa layanan, membaca log, dan meninjau perubahan terakhir.
          </p>
          <div className="problem-signals" data-scroll-stagger aria-label="Gejala selama insiden">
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
            SETELAH DEPLOY, TUGAS PARALEL NAIK 3 KALI LIPAT. <span>MASALAH BERMULA DI DATABASE.</span>
          </p>
        </div>
      </div>
    </section>
  );
}
