# TRIASE — Frontend Documentation

Selamat datang di repository frontend **TRIASE**.

Dokumen ini berisi panduan untuk memahami struktur proyek, menjalankan aplikasi, mengembangkan fitur, mengedit komponen, dan menjaga konsistensi kode.

Dokumentasi ini ditujukan untuk seluruh anggota tim yang terlibat dalam pengembangan frontend.

> **PENTING — WAJIB DIBACA**
>
> Setiap anggota tim yang melakukan perubahan pada frontend bertanggung jawab untuk memperbarui dokumentasi yang berkaitan dengan perubahan tersebut.
>
> Jangan hanya mengubah kode tanpa memperbarui dokumentasi apabila perubahan tersebut memengaruhi struktur proyek, komponen, dependensi, desain, routing, interaksi, atau cara kerja aplikasi.
>
> Dokumentasi yang tidak sesuai dengan implementasi aktual harus dianggap sebagai pekerjaan yang belum selesai.

---

## 1. Project Overview

### Apa itu TRIASE?

TRIASE adalah platform AI-assisted DevOps Incident Investigation & Response.

Platform ini dirancang untuk membantu tim engineering dalam menangani insiden produksi melalui satu alur kerja terintegrasi:

1. Mendeteksi insiden.
2. Mengumpulkan bukti.
3. Melakukan investigasi menggunakan AI.
4. Mengidentifikasi root cause.
5. Menyiapkan rekomendasi remediasi.
6. Meminta persetujuan manusia.
7. Menjalankan tindakan yang telah disetujui.
8. Menyimpan hasil investigasi sebagai knowledge base.

### Human-in-the-Loop

TRIASE menerapkan prinsip Human-in-the-Loop (HITL).

AI boleh melakukan investigasi, menganalisis bukti, dan menyiapkan rekomendasi. Namun, tindakan eksternal tetap memerlukan persetujuan Tech Lead.

Developer hanya memiliki akses untuk mengamati dan melakukan simulasi sesuai hak aksesnya.

**AI tidak boleh melakukan deployment, membuat tindakan eksternal, atau mengirim komunikasi kepada pengguna secara otomatis tanpa persetujuan yang diwajibkan.**

---

## 2. Technology Stack

Teknologi utama frontend:

| Technology   | Purpose                                      |
| ------------ | -------------------------------------------- |
| Next.js      | React framework dan routing                  |
| React        | UI development                               |
| TypeScript   | Type safety                                  |
| Tailwind CSS | Styling                                      |
| Bun          | Package manager dan project scripts          |
| GSAP         | Complex animation dan scroll-based animation |
| Motion       | UI interaction dan transition                |
| Lucide React | Icon library                                 |

Catatan:

- Gunakan Bun untuk instalasi package dan menjalankan script proyek.
- Jangan mengganti package manager tanpa persetujuan tim.
- Jangan menambahkan dependency baru apabila kebutuhan dapat diselesaikan menggunakan teknologi yang sudah tersedia.
- Selalu periksa `package.json` sebelum menambahkan package.
- Lockfile monorepo (`../bun.lock`) harus ikut diperbarui apabila dependensi berubah.
- Eden Treaty menyediakan klien bertipe di `lib/api-client.ts`. Atur `NEXT_PUBLIC_API_URL` melalui `.env.local`.

---

## 3. Project Setup

### Requirements

Pastikan perangkat telah memiliki:

- Bun.
- Git.
- Code editor.
- Browser modern.

### Install Dependencies

Jalankan dari root monorepo:

```bash
bun install
```

### Run Development Server

Dari root monorepo:

```bash
bun run dev:fe
```

### Build Production

```bash
bun run build
```

### Start Production Server

```bash
bun run start
```

### Lint

Periksa script yang tersedia di `package.json`, kemudian jalankan perintah lint yang sesuai.

Contoh:

```bash
bun run lint
```

Jangan mengasumsikan seluruh script tersedia tanpa memeriksa `package.json`.

---

## 4. Project Structure

Struktur utama frontend:

```text
app-fe/
├── app/
│   ├── layout.tsx
│   ├── page.tsx
│   ├── globals.css
│   ├── login/
│   │   └── page.tsx
│   ├── status/
│   │   └── page.tsx
│   ├── incidents/
│   │   ├── page.tsx
│   │   └── [id]/
│   │       └── page.tsx
│   ├── services/
│   │   └── page.tsx
│   ├── runbooks/
│   │   └── page.tsx
│   └── audit-logs/
│       └── page.tsx
│
├── components/
│   ├── navbar.tsx
│   ├── footer.tsx
│   ├── landing/
│   │   ├── agentTraceSection.tsx
│   │   ├── approvalSection.tsx
│   │   ├── finalCtaSection.tsx
│   │   ├── heroSection.tsx
│   │   ├── incidentCore.tsx
│   │   ├── investigationSection.tsx
│   │   └── problemSection.tsx
│   ├── login/
│   ├── incidents/
│   ├── investigation/
│   ├── status/
│   ├── services/
│   ├── runbooks/
│   ├── auditLogs/
│   └── ui/
│
├── hooks/
├── lib/
├── public/
├── types/
│
├── DESIGN.md
├── README.md
├── package.json
└── tsconfig.json
```

Struktur di atas merupakan pedoman arsitektur. Apabila struktur aktual berkembang, README ini harus diperbarui agar selalu mencerminkan repository yang sebenarnya.

### Penjelasan Folder

#### `app/`

Digunakan untuk routing dan komposisi halaman Next.js App Router.

Setiap route memiliki `page.tsx` masing-masing.

Contoh:

- `app/page.tsx` — Landing Page.
- `app/login/page.tsx` — Login.
- `app/incidents/page.tsx` — Incident Inbox.
- `app/incidents/[id]/page.tsx` — Investigation Workspace.

File `page.tsx` sebaiknya berisi komposisi halaman dan tidak menjadi tempat menumpuk seluruh implementasi komponen.

#### `components/`

Tempat menyimpan komponen UI.

Komponen yang hanya digunakan oleh satu halaman ditempatkan pada folder halaman terkait.

Contoh:

- `components/landing/`
- `components/incidents/`
- `components/investigation/`

Komponen global yang digunakan lintas halaman dapat ditempatkan langsung di folder `components/`.

#### `components/ui/`

Berisi reusable UI primitives.

Contohnya:

- Button.
- Badge.
- Drawer.
- Tooltip.
- Dialog.
- Input.

Komponen di sini harus cukup reusable dan tidak terlalu terikat dengan satu halaman tertentu.

#### `hooks/`

Berisi custom React hooks yang digunakan untuk memisahkan reusable logic dari komponen.

#### `lib/`

Berisi utility functions, helper, konfigurasi, mock data, dan logic pendukung yang bukan merupakan UI component.

#### `types/`

Berisi TypeScript types dan interfaces yang digunakan lintas bagian aplikasi.

#### `public/`

Berisi asset statis seperti gambar, logo, dan file pendukung lainnya.

---

## 5. Application Routes

| Route             | Page                    | Description                                       |
| ----------------- | ----------------------- | ------------------------------------------------- |
| `/`               | Landing Page            | Pengenalan produk dan fitur utama                 |
| `/login`          | Login                   | Login dan akses demo                              |
| `/status`         | Status Page             | Informasi kesehatan layanan dan laporan pelanggan |
| `/incidents`      | Incident Inbox          | Daftar dan pengelolaan insiden                    |
| `/incidents/[id]` | Investigation Workspace | Investigasi, bukti, rekomendasi, dan approval     |
| `/services`       | Service Registry        | Daftar layanan dan konfigurasi dampak             |
| `/runbooks`       | Knowledge Base          | Arsip investigasi yang telah diselesaikan         |
| `/audit-logs`     | Audit Logs              | Riwayat keputusan dan tindakan                    |

Jika route baru ditambahkan, route dihapus, atau tanggung jawab halaman berubah, perbarui bagian ini.

---

## 6. Architecture & Coding Rules

### 6.1 Component Structure

Gunakan prinsip berikut:

- Satu komponen memiliki tanggung jawab yang jelas.
- Pisahkan komponen berdasarkan fungsi.
- Hindari file komponen yang terlalu besar.
- Hindari duplikasi UI dan logic.
- Gunakan shared component apabila memang digunakan oleh beberapa bagian aplikasi.
- Jangan membuat abstraksi yang terlalu kompleks untuk kebutuhan sederhana.

### 6.2 Component Placement

Gunakan aturan berikut:

| Component Type          | Location               |
| ----------------------- | ---------------------- |
| Global component        | `components/`          |
| Page-specific component | `components/<page>/`   |
| Shared UI primitive     | `components/ui/`       |
| Route page              | `app/<route>/page.tsx` |
| Custom hook             | `hooks/`               |
| Utility                 | `lib/`                 |
| Shared types            | `types/`               |

Jangan meletakkan seluruh komponen di dalam satu folder.

Jangan membuat folder atau file kosong tanpa kebutuhan nyata.

### 6.3 Naming Convention

Gunakan:

- File component: `camelCase.tsx`.
- Function dan variable: `camelCase`.
- React component: `PascalCase`.
- Type dan interface: `PascalCase`.
- Constant: `UPPER_SNAKE_CASE` jika memang merupakan konstanta global.

Contoh:

```tsx
export function IncidentSummary() {
  return <section>...</section>;
}
```

Nama file:

```text
incidentSummary.tsx
```

### 6.4 Server & Client Components

Gunakan React Server Components sebagai default.

Tambahkan `"use client"` hanya ketika komponen benar-benar membutuhkan:

- React state.
- Event handlers.
- Browser APIs.
- Client-side interaction.
- Motion atau GSAP yang berjalan di browser.

Jangan menjadikan seluruh halaman sebagai Client Component tanpa alasan.

Perhatikan lifecycle, cleanup animation, dan event listener agar tidak terjadi memory leak.

---

## 7. Clean Code Standards

Kode harus ditulis seperti kode produksi yang dirawat oleh developer profesional.

**Dilarang menghasilkan kode yang terlihat seperti output AI yang berlebihan, repetitif, dan penuh penjelasan yang tidak diperlukan.**

### 7.1 Code Quality

Wajib:

- Gunakan penamaan yang jelas dan kontekstual.
- Buat fungsi dengan tanggung jawab yang terfokus.
- Hindari nested conditional yang tidak diperlukan.
- Hindari duplikasi kode.
- Gunakan TypeScript dengan tipe yang tepat.
- Hindari penggunaan `any` tanpa alasan yang kuat.
- Hindari hardcoded values apabila seharusnya menggunakan shared constants atau design tokens.
- Hapus import, variable, dan dependency yang tidak digunakan.
- Jangan mempertahankan kode mati.
- Jangan menambahkan abstraksi yang tidak memberikan manfaat.
- Jangan mengorbankan readability demi kode yang terlalu singkat.

### 7.2 Comments Policy

Komentar hanya digunakan apabila benar-benar membantu menjelaskan sesuatu yang tidak langsung terlihat dari kode.

Dilarang:

- Komentar yang menjelaskan setiap baris kode.
- Komentar yang hanya mengulang nama fungsi.
- Komentar dekoratif.
- Komentar pembatas kode seperti `// ---------- SECTION ----------`.
- Komentar berlebihan untuk memisahkan bagian dalam satu file.
- Komentar yang tidak lagi sesuai dengan implementasi.

Contoh yang tidak diinginkan:

```tsx
// -------------------- INCIDENT HEADER --------------------

// This function renders the incident header
function IncidentHeader() {
  // Return the header component
  return <header>Incident</header>;
}
```

Lebih baik:

```tsx
function IncidentHeader() {
  return <header>Incident</header>;
}
```

Gunakan nama komponen, fungsi, dan struktur file untuk menjelaskan maksud kode.

Komentar tetap diperbolehkan untuk menjelaskan keputusan teknis yang kompleks, workaround, atau perilaku yang tidak intuitif.

### 7.3 Avoid Generated-Looking Code

Hindari:

- Markup yang terlalu panjang dalam satu komponen.
- Pengulangan struktur JSX yang seharusnya menjadi komponen reusable.
- Terlalu banyak wrapper tanpa alasan.
- Utility function yang hanya membungkus satu operasi sederhana tanpa manfaat.
- Conditional rendering yang sulit dibaca.
- Props yang tidak digunakan.
- Data dummy yang tersebar langsung di banyak komponen.
- Styling inline yang tidak diperlukan.
- Animasi berlebihan hanya untuk memberi kesan interaktif.
- Kode yang terlihat rapi secara visual tetapi sulit dipelihara.

Hasil akhir harus terasa natural, konsisten, dan mudah dipahami oleh developer lain.

---

## 8. Styling Guidelines

- Gunakan Tailwind CSS sesuai konfigurasi proyek.
- Gunakan design tokens untuk nilai yang digunakan berulang.
- Simpan global styling dan shared visual tokens di `app/globals.css`.
- Hindari menduplikasi nilai warna, spacing, dan typography.
- Hindari penggunaan inline style jika dapat diselesaikan dengan class atau token.
- Jangan menambahkan CSS global untuk kebutuhan satu komponen.
- Jangan menggunakan `!important` sebagai solusi utama konflik styling.

**Seluruh keputusan visual wajib mengikuti `DESIGN.md`.**

Jika ada kebutuhan desain yang belum tercakup di `DESIGN.md`, diskusikan dan perbarui dokumen tersebut sebelum membuat pola baru yang berpotensi digunakan lintas halaman.

---

## 9. Animation Guidelines

Gunakan dua library utama:

### GSAP

Digunakan untuk:

- Complex animation timelines.
- ScrollTrigger.
- Hero storytelling.
- Coordinated sequences.
- SVG path animation.
- Scroll-based interactions.

### Motion

Digunakan untuk:

- Hover dan tap interaction.
- Expand dan collapse.
- Layout transitions.
- Spring animation.
- Component-level interaction.
- Gesture-based interaction.

Aturan:

- Jangan mengontrol properti animasi yang sama pada elemen yang sama menggunakan GSAP dan Motion secara bersamaan.
- Pastikan GSAP timeline dan ScrollTrigger dibersihkan ketika komponen unmount.
- Hindari animasi yang tidak memiliki tujuan.
- Hormati `prefers-reduced-motion`.
- Jangan mengorbankan performa demi animasi.

---

## 10. Frontend Data & Mock Implementation

Pada tahap pengembangan frontend, gunakan mock data dan simulated interaction apabila backend belum tersedia.

Contoh:

- Simulated incident generation.
- Simulated agent trace.
- Simulated investigation progress.
- Simulated approval flow.
- Simulated execution result.
- Local state untuk interaksi UI.

Aturan:

- Pisahkan mock data dari UI component apabila digunakan di beberapa tempat.
- Gunakan TypeScript types untuk struktur data.
- Jangan menyebarkan data dummy secara acak di berbagai file.
- Berikan penanda yang jelas apabila suatu proses masih berupa simulasi.
- Jangan menghubungkan tindakan eksternal sungguhan tanpa requirement dan persetujuan proyek.

### Human Approval Rule

Tindakan eksternal seperti GitHub, deployment, pembaruan Status Page, dan pengiriman email harus mengikuti mekanisme persetujuan Tech Lead.

Developer memiliki akses read-only terhadap proses approval.

Jangan membuat simulasi frontend seolah-olah telah menjalankan tindakan eksternal sungguhan.

---

## 11. UI State & Error Handling

Setiap halaman atau komponen yang memuat data atau melakukan proses interaktif harus mempertimbangkan:

- Loading state.
- Empty state.
- Error state.
- Success feedback.
- Disabled state.
- Retry behavior jika relevan.

Gunakan feedback yang jelas dan konsisten.

Jangan membiarkan pengguna menekan tombol berkali-kali ketika proses sedang berlangsung.

Untuk aksi yang sensitif, perhatikan kemungkinan double submission dan state yang tidak konsisten.

---

## 12. Responsive & Accessibility

Target pengujian:

- Desktop: 1440px.
- Laptop: 1280px.
- Tablet: 768px.
- Mobile: 375px.

Wajib:

- Tidak ada horizontal overflow yang tidak disengaja.
- Layout beradaptasi dengan ukuran layar.
- Navigasi tetap dapat digunakan.
- Teks tetap terbaca.
- Interactive elements memiliki focus state.
- Gunakan semantic HTML.
- Input memiliki label yang jelas.
- Pastikan penggunaan keyboard tetap memungkinkan.
- Hormati reduced motion.

---

## 13. Git & Team Workflow

Sebelum mengedit:

1. Periksa struktur folder dan file terkait.
2. Baca komponen yang sudah ada.
3. Periksa dependensi dan pola implementasi yang digunakan.
4. Baca `DESIGN.md` jika perubahan berhubungan dengan UI.
5. Hindari mengganti implementasi yang sudah berfungsi tanpa alasan.

Setelah mengedit:

1. Pastikan perubahan tidak merusak halaman lain.
2. Periksa TypeScript dan lint.
3. Periksa tampilan pada ukuran layar yang relevan.
4. Pastikan interaksi berfungsi.
5. Hapus kode dan import yang tidak digunakan.
6. Perbarui dokumentasi terkait.
7. Pastikan dokumentasi sesuai dengan implementasi aktual.

---

## 14. Documentation Update Policy

Bagian ini wajib dipatuhi oleh seluruh anggota tim.

### Kapan README.md harus diperbarui?

Perbarui README apabila terdapat perubahan pada:

- Technology stack.
- Dependencies utama.
- Project structure.
- Routing.
- Setup dan installation.
- Development scripts.
- Architecture.
- Coding convention.
- Development workflow.
- Mock data strategy.
- Integrasi frontend.
- Cara menjalankan atau menguji aplikasi.

### Kapan DESIGN.md harus diperbarui?

Perbarui DESIGN.md apabila terdapat perubahan pada:

- Design philosophy.
- Visual identity.
- Color palette.
- Typography.
- Layout system.
- Component visual standards.
- Motion principles.
- Responsive design.
- Accessibility standards.

### Aturan Wajib

1. Jangan mengubah implementasi tanpa memperbarui dokumentasi yang terdampak.
2. Jangan menulis dokumentasi berdasarkan asumsi. Periksa implementasi aktual.
3. Jangan menambahkan informasi yang sudah tidak berlaku.
4. Jangan menghapus aturan penting tanpa alasan yang jelas.
5. Apabila perubahan berdampak pada kedua dokumen, perbarui keduanya.
6. Dokumentasi harus diperbarui dalam rangkaian pekerjaan yang sama dengan perubahan kode.
7. Sebelum menyelesaikan pekerjaan, pastikan tidak ada dokumentasi yang tertinggal.

**Update kode tanpa update dokumentasi yang relevan dianggap belum selesai.**

---

## 15. Development Checklist

Sebelum menyatakan pekerjaan selesai:

- [ ] Implementasi sesuai requirement.
- [ ] Struktur file mengikuti arsitektur proyek.
- [ ] Kode clean dan mudah dipelihara.
- [ ] Tidak ada komentar dekoratif atau berlebihan.
- [ ] Tidak ada dependency yang tidak diperlukan.
- [ ] Tidak ada import atau variable yang tidak digunakan.
- [ ] TypeScript tidak memiliki error.
- [ ] Tidak ada error runtime yang diketahui.
- [ ] UI sesuai dengan `DESIGN.md`.
- [ ] Responsive layout sudah diperiksa.
- [ ] Interaksi dan UI states berfungsi.
- [ ] Animasi memiliki cleanup dan memperhatikan reduced motion.
- [ ] Tidak ada tindakan eksternal yang berjalan tanpa persetujuan.
- [ ] README.md diperbarui jika terdampak.
- [ ] DESIGN.md diperbarui jika terdampak.

---

## 16. Final Note

TRIASE dikembangkan sebagai produk yang memiliki identitas visual kuat sekaligus arsitektur frontend yang dapat dirawat bersama.

Setiap anggota tim bertanggung jawab untuk menjaga:

- Kualitas implementasi.
- Konsistensi visual.
- Keterbacaan kode.
- Struktur proyek.
- Pengalaman pengguna.
- Akurasi dokumentasi.

Jangan hanya berfokus membuat fitur terlihat selesai.

Pastikan kode, desain, dan dokumentasi tetap berjalan selaras.

**Build with intention. Keep it maintainable. Document every meaningful change.**

## Landing Page (`/`)

The homepage is composed in `app/page.tsx`. Global navigation and footer live in `components/`; the interactive Incident Core, failure map, pinned investigation sequence, agent trace, approval workspace, and final CTA live in `components/landing/`. GSAP and ScrollTrigger orchestrate the hero assembly and scroll sequences. Motion handles spring-based pointer response, stage changes, trace expansion, and approval feedback. Simulated data and local state only; no backend or external integrations are used.

TRIASE uses locally generated SVG and CSS visuals; no raster assets are currently required in `public/image/`. The `/login` and `/status` links remain destinations for their respective product pages, which are outside this landing page scope.
