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

**Pastel Industrial × Neo-Brutalism**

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

Gunakan **Pastel Industrial — Soft Colors, Hard Structure** sebagai identitas visual. Seluruh nilai inti didefinisikan sebagai CSS custom properties di `app/globals.css`.

| Token | Hex | Usage |
|---|---|---|
| Sage | `#C9D8C0` | Permukaan brand, status sehat, dan approval |
| Paper | `#F3EDE2` | Latar utama untuk membaca dan bekerja |
| Powder Blue | `#A8B8C8` | Permukaan sekunder, tahap aktif, dan informasi |
| Dusty Rose | `#D9A99B` | Penekanan, insiden kritis, dan kegagalan |
| Charcoal | `#343A36` | Tipografi, outline tebal, dan bayangan keras |
| Pure White | `#FFFFFF` | Kontras dan detail terang bila dibutuhkan |
| Soft Gray | `#E2E0D8` | Permukaan netral pendamping |

### 2.2 Color Rules

- Paper menjadi latar kerja utama. Sage dan Powder Blue membentuk ritme antarbagian.
- Dusty Rose menandai propagasi insiden, kegagalan, dan penekanan kritis.
- Charcoal digunakan untuk teks utama, outline 2–3px, divider, dan bayangan offset tanpa blur.
- Gunakan bayangan keras secara selektif pada panel utama, visual inti, dan CTA.
- Metadata sekunder memakai Charcoal yang cukup gelap untuk terbaca pada permukaan pastel.
- Status tetap memiliki label atau ikon agar warna bukan satu-satunya pembeda.
- Pertahankan sudut tajam dan bidang warna datar. Hindari gradient lembut, glassmorphism massal, serta sudut membulat berlebihan.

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

## TRIASE Landing Page

TRIASE uses Pastel Industrial Neo-Brutalism: soft industrial colors built with heavy Charcoal outlines, sharp geometry, oversized editorial type, and selective hard offset shadows. Dusty Rose marks incidents and failures; Powder Blue marks active investigation; Sage marks healthy and approved states. Paper anchors the hero and reading surfaces, the interactive system topology uses a Paper canvas with Sage healthy nodes, investigation and trace use Powder Blue panels, human approval uses Sage around a Paper workspace, and the final CTA is a Dusty Rose color block.

The “The System” section is an interactive seven-service topology. Dependency arrows run from providers to dependent services; selecting or focusing a node highlights its direct connections and updates the inspector. Its local incident simulation propagates from DB Primary through Payments Worker, Checkout API, Edge Gateway, and Client Application. Pause, resume, reset, and show-all controls only change local demo state. On narrow screens the topology becomes a vertical service sequence with upstream labels and the inspector below it.

The hero is a procedural five-stage Incident Core with source nodes for GitHub, logs, monitoring, deployment, and client communication. Pointer tilt and depth parallax use spring values; segment selection updates one contextual stage annotation measured from the selected SVG segment and clamped inside the core area. Touch and click select a stage persistently, while pointer hover only previews it. Segment geometry is rounded to a fixed precision before rendering so server and browser SVG attributes match. GSAP assembles the hero and draws the topology dependencies on scroll, alongside a single pinned desktop investigation story containing both its headline and stage panel. Timeline progress is the source for the active scroll stage; stage controls seek to their corresponding scroll position on desktop and select directly in the unpinned responsive layout. The headline entrance uses a line reveal without a clipping parent, so its animation cannot leave the headline clipped during scroll. Motion handles topology inspector changes, the measured tooltip transition, trace disclosure, action choice, and local approval feedback. The approval prototype never contacts external services. Small screens retain tap stage selection and the core visualization while disabling desktop pinning. `prefers-reduced-motion` disables nonessential motion.
