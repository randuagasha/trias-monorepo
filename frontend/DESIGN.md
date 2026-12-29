# TRIASE — Design System & Visual Guidelines

> Dokumen ini merupakan pedoman utama desain visual dan pengalaman pengguna untuk TRIASE. Seluruh halaman, komponen, interaksi, dan animasi frontend harus mengikuti prinsip yang ditetapkan di sini.
>
> **Aturan pemeliharaan:** Setiap perubahan pada identitas visual, design token, tipografi, sistem layout, komponen visual, pola interaksi, atau standar animasi wajib diikuti dengan pembaruan dokumen ini.

---

## 1. Design Philosophy

### 1.1 Product Identity

TRIASE adalah platform AI-assisted DevOps Incident Investigation & Response.

Produk ini membantu tim engineering memahami insiden produksi melalui pengumpulan bukti, investigasi AI, analisis akar masalah, persiapan remediasi, dan persetujuan manusia sebelum tindakan eksternal dijalankan.

Identitas visual harus mencerminkan karakter tersebut:

- Technical.
- Expressive.
- Experimental.
- Premium.
- Precise.
- High-impact.
- Confident.
- Operational.

### 1.2 Creative Direction

**Experimental Engineering / Digital Industrial Luxury**

TRIASE tidak boleh terlihat seperti template dashboard SaaS yang mudah ditemukan di internet.

Desain harus memiliki karakter visual yang kuat, dengan komposisi yang berani, hierarki visual yang tidak monoton, serta detail teknis yang terasa menjadi bagian dari identitas produk.

Karakter yang diharapkan:

- Dramatic and expressive composition.
- Oversized typography dengan hierarki yang kuat.
- Asymmetrical layouts yang tetap memiliki struktur.
- Dense technical visualization.
- Layering dan kedalaman visual.
- Kontras yang tegas.
- Penggunaan ruang kosong secara sengaja.
- Interaksi yang responsif dan terasa hidup.
- Detail visual yang memiliki fungsi, bukan dekorasi tanpa alasan.

### 1.3 Design Principles

1. **Character over convention**  
   Jangan memilih layout generik hanya karena lebih mudah dibuat. Setiap halaman harus mempunyai komposisi dan karakter sendiri.

2. **Visual hierarchy matters**  
   Informasi penting harus langsung terlihat melalui ukuran, kontras, posisi, dan komposisi.

3. **Function before decoration**  
   Setiap elemen visual harus mempunyai tujuan. Detail teknis boleh menjadi bagian dari estetika selama tidak mengganggu pemahaman.

4. **Controlled complexity**  
   Desain boleh kompleks dan ekspresif, tetapi informasi tetap harus mudah dipahami.

5. **Consistency without repetition**  
   Seluruh halaman harus terasa berasal dari produk yang sama tanpa harus menggunakan layout yang identik.

6. **Interaction is part of the design**  
   Animasi, transisi, hover, feedback, dan perubahan state merupakan bagian dari pengalaman produk, bukan tambahan belakangan.

---

## 2. Visual Identity

### 2.1 Color Palette

Gunakan **Pastel Industrial Neo-Brutalism** sebagai identitas warna. Seluruh nilai inti didefinisikan sebagai CSS custom properties di `app/globals.css`.

| Token | Hex | Usage |
|---|---|---|
| Sage | `#C9D8C0` | Permukaan brand dan status sehat |
| Paper | `#F3EDE2` | Latar utama untuk membaca dan bekerja |
| Powder Blue | `#A8B8C8` | Informasi teknis sekunder dan status degraded |
| Dusty Rose | `#D9A99B` | Insiden kritis dan penekanan kegagalan |
| Charcoal | `#343A36` | Tipografi utama, garis, dan detail teknis |
| White | `#FFFFFF` | Permukaan inspector dan panel terangkat |
| Soft Gray | `#E2E0D8` | Divider dan bidang sekunder yang lembut |

### 2.2 Color Rules

- Paper dan Sage menjadi bidang terang utama dengan pergantian permukaan yang disengaja.
- Powder Blue menandai informasi teknis sekunder dan service yang degraded.
- Dusty Rose hanya untuk propagasi insiden, kegagalan, dan keadaan kritis.
- Charcoal digunakan untuk teks utama, batas tebal, serta detail gelap berukuran kecil.
- Muted Steel digunakan untuk metadata pada latar terang; jangan menggunakannya untuk teks penting pada latar gelap.
- Status tetap memiliki label atau ikon agar warna bukan satu-satunya pembeda.
- Gunakan bidang warna datar dan batas tegas. Hindari gradient lembut, glassmorphism massal, dan shadow dekoratif berlebihan.

### 2.3 Colors to Avoid

Hindari penggunaan berikut sebagai identitas utama:

- Purple atau blue AI gradients.
- Rainbow gradients.
- Neon berlebihan.
- Glassmorphism yang digunakan secara massal.
- Glow effects pada hampir semua komponen.
- Gradient dekoratif yang tidak memiliki fungsi visual.

Warna tambahan diperbolehkan apabila dibutuhkan oleh fungsi produk, misalnya status incident, severity, atau visualisasi data.

---

## 3. Typography

### 3.1 Typography Direction

Tipografi harus memiliki karakter yang kuat dan modern.

Rekomendasi:

- **Display:** Geist atau geometric sans-serif dengan karakter tegas.
- **Interface:** Geist Sans atau Inter.
- **Technical Data:** Geist Mono atau monospace yang mudah dibaca.

### 3.2 Typography Hierarchy

Gunakan perbedaan ukuran dan weight yang jelas untuk:

- Hero headline.
- Section heading.
- Page heading.
- Component heading.
- Body text.
- Supporting text.
- Metadata.
- Technical labels.
- Code dan log output.

### 3.3 Typography Rules

- Jangan menggunakan seluruh teks dengan ukuran yang hampir sama.
- Headline boleh sangat besar dan ekspresif jika sesuai konteks.
- Informasi teknis harus tetap mudah dibaca.
- Gunakan monospace untuk identifier, timestamp, log, code, dan technical metadata.
- Hindari terlalu banyak variasi font weight tanpa alasan.
- Perhatikan line-height, letter-spacing, dan panjang baris.

### 3.4 Keterbacaan halaman operasional dan publik

- Di Layanan, Peta Layanan, Runbook, dan Riwayat Aktivitas, gunakan token ruang kerja untuk membedakan kode dan waktu (13–14 px), label (14 px), kontrol (15 px), serta isi panduan (16 px).
- Saat peta diperkecil, sesuaikan skala label sampai 3,5 kali agar nama layanan tetap terbaca. Daftar di samping peta menyediakan nama lengkap pada peta padat.
- Di layar sempit, letakkan metadata panjang dan nilai JSON di baris tersendiri. Beri ruang untuk teks yang membungkus dan sediakan area sentuh 44 px pada kontrol utama.
- Gunakan teks 15–16 px untuk deskripsi status publik dan isian formulir. Ukuran input, select, dan textarea di layar hingga 560 px adalah 16 px. Pertahankan huruf asli pada contoh isian.

---

## 4. Layout & Composition

### 4.1 General Layout Rules

Tidak ada satu template layout yang wajib digunakan untuk semua halaman.

Setiap halaman harus memiliki komposisi yang disesuaikan dengan fungsi dan karakter informasinya.

Gunakan:

- Asymmetrical composition.
- Split layouts.
- Layered sections.
- Oversized visual elements.
- Dense information panels.
- Full-width sections.
- Controlled negative space.
- Strong alignment systems.
- Varied content proportions.

### 4.2 Avoid Generic SaaS Layout

Hindari pola berulang seperti:

- Sidebar + page title + empat KPI cards + chart + activity list.
- Seluruh informasi dibungkus dalam card yang identik.
- Semua section menggunakan tiga kolom.
- Semua halaman memiliki struktur visual yang sama.
- Dashboard yang hanya terlihat seperti kumpulan tabel dan kartu statistik.

Komponen berbentuk card tetap boleh digunakan apabila memang sesuai dengan kebutuhan informasi.

### 4.3 Page Composition Direction

| Page | Composition Direction |
|---|---|
| Landing | Immersive, expressive, oversized, visual storytelling |
| Login | Focused, distinctive, minimal distraction |
| Incident Inbox | Dense operational explorer |
| Investigation Workspace | Multi-layer forensic workstation |
| Status Page | Clear, trustworthy, customer-facing |
| Services | Structured technical registry |
| Runbooks | Search-driven knowledge archive |
| Audit Logs | Chronological data console |

Setiap halaman boleh mempunyai pola layout yang berbeda, tetapi harus tetap konsisten dengan identitas visual TRIASE.

---

## 5. Components & UI Patterns

### 5.1 Component Design

Komponen harus dirancang berdasarkan fungsi dan konteks penggunaannya.

Hindari membuat seluruh komponen memiliki bentuk, ukuran, radius, dan treatment visual yang sama.

Perhatikan:

- Hierarki informasi.
- Visual grouping.
- Density.
- Readability.
- Interactive states.
- Accessibility.
- Responsive behavior.

### 5.2 Surface & Container

Gunakan kombinasi surface yang bervariasi:

- Solid surfaces.
- Border-based panels.
- Elevated surfaces.
- Layered containers.
- Transparent technical overlays jika memang dibutuhkan.

Jangan menggunakan border, shadow, radius, atau background yang sama secara otomatis pada semua elemen.

### 5.3 UI States

Setiap komponen interaktif yang relevan harus mempertimbangkan:

- Default.
- Hover.
- Active.
- Focus.
- Disabled.
- Loading.
- Success.
- Error.
- Empty.

State harus memiliki perbedaan visual yang jelas dan konsisten.

---

## 6. Motion & Interaction Design

### 6.1 Motion Philosophy

Animasi merupakan bagian dari karakter TRIASE.

Gerakan harus terasa:

- Precise.
- Mechanical.
- Kinetic.
- Responsive.
- Intentional.
- Spatial.

Hindari animasi yang hanya digunakan untuk membuat elemen bergerak tanpa memberikan nilai terhadap pengalaman pengguna.

### 6.2 Animation Tools

Gunakan:

- **GSAP:** complex timelines, ScrollTrigger, hero storytelling, coordinated sequences, SVG path animation.
- **Motion:** component interaction, hover, tap, layout transitions, spring animation, expandable elements.

Jangan biarkan GSAP dan Motion mengontrol properti animasi yang sama pada elemen DOM yang sama.

### 6.3 Animation Rules

- Gunakan animasi sesuai konteks.
- Perhatikan timing dan easing.
- Gunakan stagger secara terukur.
- Hindari fade-up generik pada seluruh elemen.
- Hindari floating animation yang terus berjalan tanpa tujuan.
- Hindari parallax berlebihan.
- Jangan membuat animasi menghambat interaksi.
- Pastikan animasi tidak menyebabkan layout shift.
- Sediakan alternatif melalui `prefers-reduced-motion`.

### 6.4 Interaction Feedback

Setiap aksi pengguna harus memberikan feedback yang jelas.

Contohnya:

- Button memberikan feedback ketika ditekan.
- Expandable panel mempunyai transisi yang jelas.
- Loading state menunjukkan proses yang sedang berjalan.
- Approval action menunjukkan status proses.
- Error memberikan informasi dan opsi pemulihan.
- Perubahan data memberikan feedback yang konsisten.

Modal dan drawer tidak boleh selalu menggunakan transisi fade sederhana. Gunakan motion yang sesuai dengan konteks dan hierarki interaksi.

---

## 7. Incident & Operational Visualization

Visualisasi teknis merupakan bagian penting dari identitas produk.

Elemen yang dapat digunakan:

- Incident timeline.
- Agent execution trace.
- System telemetry.
- Service dependency.
- Error signal.
- Stack trace.
- Code diff.
- Approval workflow.
- Execution state.
- Audit event.

Visualisasi harus mengutamakan keterbacaan dan hubungan antar-informasi.

Jangan membuat visualisasi teknis hanya sebagai dekorasi.

### Severity & Status

Status incident harus memiliki representasi visual yang konsisten.

Severity:

- P0
- P1
- P2
- P3

Incident lifecycle:

`OPEN` → `INVESTIGATING` → `WAITING_APPROVAL` → `EXECUTING` → `MITIGATED` → `RESOLVED`

Jangan menggunakan warna sebagai satu-satunya pembeda status. Sertakan label atau indikator lain.

---

## 8. Responsive Design

Desain harus berfungsi pada:

- Desktop: 1440px.
- Laptop: 1280px.
- Tablet: 768px.
- Mobile: 375px.

Desktop menjadi prioritas utama, tetapi bukan alasan untuk mengabaikan perangkat lain.

Responsive design bukan sekadar mengecilkan ukuran komponen.

Lakukan penyesuaian terhadap:

- Layout composition.
- Navigation.
- Content density.
- Typography scale.
- Interaction pattern.
- Panel arrangement.
- Data presentation.

Pastikan tidak ada horizontal overflow yang tidak disengaja.

---

## 9. Accessibility & Usability

- Gunakan semantic HTML.
- Pastikan kontras teks memadai.
- Sediakan focus state yang terlihat.
- Gunakan label yang jelas pada input.
- Pastikan interaksi dapat digunakan melalui keyboard.
- Jangan hanya mengandalkan warna untuk menyampaikan informasi.
- Hormati `prefers-reduced-motion`.
- Gunakan ukuran target interaksi yang nyaman.
- Pastikan informasi penting tidak tersembunyi hanya karena animasi.

---

## 10. Design Quality Checklist

Sebelum menyelesaikan halaman atau komponen, pastikan:

- [ ] Identitas visual TRIASE tetap terasa.
- [ ] Komposisi tidak terlihat seperti template SaaS generik.
- [ ] Hierarki visual jelas.
- [ ] Layout sesuai dengan fungsi halaman.
- [ ] Tidak semua elemen dibungkus dalam card.
- [ ] Penggunaan warna memiliki tujuan.
- [ ] Typography memiliki hierarki yang jelas.
- [ ] Animasi terasa disengaja dan tidak berlebihan.
- [ ] Seluruh interactive state diperhatikan.
- [ ] Responsive layout berfungsi.
- [ ] Accessibility tidak diabaikan.
- [ ] Tidak ada elemen dekoratif yang mengganggu usability.

---

## 11. Documentation Maintenance

Dokumen ini wajib diperbarui apabila terdapat perubahan pada:

- Design philosophy.
- Color palette.
- Typography.
- Layout system.
- Component visual standards.
- Motion principles.
- Responsive rules.
- Accessibility standards.
- Visual identity.

Jangan membiarkan implementasi aktual berbeda dari dokumentasi.

Apabila sebuah keputusan desain berubah, perbarui dokumen ini pada pekerjaan yang sama sebelum perubahan dianggap selesai.

**`DESIGN.md` adalah sumber acuan utama untuk keputusan desain visual frontend TRIASE.**

## Incident Inbox dan Detail Insiden

Rute `/incidents` dan `/incidents/[id]` memakai IBM Plex Sans Condensed untuk judul dan angka utama, IBM Plex Sans untuk antarmuka, serta IBM Plex Mono untuk identitas kasus, SLA, commit, dan jejak agen. Paper menjadi latar utama. Charcoal menandai aksi primer, Sage menandai pilihan atau hasil positif, Powder Blue memberi konteks teknis, dan Dusty Rose menandai kegagalan atau eskalasi.

Incident Inbox memakai kepala halaman ringkas dengan metrik dari hasil saat ini. Pencarian kode, judul, dan layanan berdampingan dengan filter status dan keparahan. Baris daftar memisahkan identitas insiden, keparahan dan status, layanan, SLA, serta waktu laporan dan tautan detail.

Detail Insiden menempatkan judul, SLA, dan layanan terdampak sebelum ringkasan dan diagnosis awal AI. Tautan bagian hanya muncul untuk konten yang tersedia. Linimasa menampilkan urutan, waktu yang tercatat, dan hasil langkah. Bukti GitHub dan kecocokan runbook memakai label yang menunjukkan sifat temuannya. Persetujuan dan pemulihan memiliki area tersendiri. Pada layar sempit, kolom disusun vertikal dan jejak teknis panjang memakai pembungkusan atau gulir lokal.

## Service Registry

Rute `/services` menampilkan ringkasan inventaris di atas daftar editorial. Identitas, kesehatan, kritikalitas, endpoint, dan konteks insiden memiliki kolom tersendiri. Warna dan tanda lingkaran menghubungkan indikator kesehatan secara visual dengan Topology. Panel detail dapat dibuka oleh kedua peran. Editor registrasi dan perubahan layanan tetap tersedia untuk Tech Lead.

## Topology

Rute `/topology` menempatkan ringkasan data dan filter di atas kanvas yang dapat digeser dan diperbesar. Layanan tampil sebagai simpul lingkaran berlabel di luar, dengan warna kesehatan dan kode kritikalitas P0–P3. Simpul insiden lebih kecil, bercabang dari layanan yang dirujuk oleh `serviceId`. Layanan tanpa insiden berdiri sendiri. Posisi dihitung dari data lengkap agar simpul yang terlihat tetap di tempatnya saat filter berubah. Pada skala rendah, label sekunder disembunyikan untuk menjaga peta terbaca. Panel inspeksi menampilkan detail dan referensi operasional terkait, di bawah peta pada layar sempit.

## TRIASE Landing Page

TRIASE uses Pastel Industrial Neo-Brutalism for its landing-page section rhythm, with hard Charcoal borders, asymmetrical scale, compressed headline blocks, heavy section numbers, and alternating Paper, Sage, and Powder Blue surfaces. The Hero uses a softer industrial instrument treatment: a quiet Sage grid, muted circular segments, warm Ivory center, and fine Charcoal measurement lines. Dusty Rose marks incidents and critical failures; Powder Blue marks secondary technical information and degraded services; Sage marks healthy services and approval states. The system topology uses Sage with a Paper graph field, the investigation stage panel uses Powder Blue, the trace console uses Charcoal, human approval uses a Powder Blue field with a Paper workspace, and the final CTA returns to Sage.

The Hero is a procedural five-stage Incident Core with source nodes for GitHub, logs, monitoring, deployment, and client communication. Its calm Sage field and low contrast guide marks keep the circular instrument as the focal point. Pointer tilt and depth parallax use restrained spring values; segment selection updates one contextual stage annotation measured from the selected SVG segment and clamped inside the core area. Touch and click select a stage persistently, while pointer hover only previews it. Segment geometry is rounded to a fixed precision before rendering so server and browser SVG attributes match. CSS fades in the Core as a single layer. Scrolling during the Hero entrance finishes the reveal immediately, and `prefers-reduced-motion` skips the entrance. Pointer events share one position update per animation frame. The System section uses a deterministic SVG service graph on larger screens and a dependency-labeled service list on small screens. Selecting a service highlights its upstream and downstream paths and updates its inspector. A local incident simulation advances from DB PRIMARY to PAYMENTS WORKER, CHECKOUT API, and CLIENT APPLICATION. It can be paused, resumed, and replayed; the topology view can be reset without contacting external services. GSAP drives one pinned desktop investigation story containing its headline and stage panel. Timeline progress is the source for the active scroll stage; stage controls seek to their corresponding scroll position on desktop and select directly in the unpinned responsive layout. The headline rises and fades in with a short stagger, using CSS opacity and translation. The Core tooltip goes directly to its measured position when it mounts, then uses Motion transforms between subsequent positions. Motion also handles trace disclosure, action choice, and local approval feedback. Small screens retain tap selection and the core visualization while disabling desktop pinning.
