const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

const fieldHints = new Map([
  ["email", "Masukkan alamat email yang valid."],
  ["clientEmailRecipient", "Periksa alamat email penerima."],
  ["projectName", "Nama project harus terdiri dari 2–100 karakter."],
  ["name", "Nama harus terdiri dari 2–100 karakter."],
  ["currentPassword", "Masukkan kata sandi saat ini."],
  ["token", "Buka kembali tautan lengkap yang Anda terima."],
  ["inviteToken", "Gunakan tautan undangan lengkap dari Tech Lead."],
  ["affectedRequests", "Jumlah permintaan harus berupa bilangan bulat antara 0 dan 2.147.483.647."],
  ["eventId", "Gunakan 1–128 huruf, angka, titik, garis bawah, titik dua, atau tanda hubung untuk ID kejadian."],
  ["stackTrace", "Batasi stack trace hingga 12.000 karakter."],
  ["projectId", "Periksa ID project di tautan status."],
  ["reporterName", "Nama pelapor harus terdiri dari 2–100 karakter."],
  ["slug", "Slug layanan harus terdiri dari 2–64 karakter."],
  ["serviceSlug", "Periksa slug layanan yang terdaftar di project."],
  ["endpointPath", "Isi jalur layanan, maksimal 160 karakter."],
  ["criticality", "Pilih prioritas layanan dari P0 sampai P3."],
  ["statusPageState", "Pilih tahap penanganan yang tersedia."],
  ["targetHealth", "Pilih kondisi layanan terganggu atau tidak tersedia."],
  ["severity", "Pilih tingkat keparahan dari P0 sampai P3."],
  ["status", "Pilih status insiden yang tersedia."],
  ["preventionNotes", "Batasi catatan pencegahan hingga 2.000 karakter."],
]);

export function validationHint(pathname: string, path = "") {
  const field = path.split("/").pop() ?? "";
  if (field === "password") {
    return pathname.endsWith("/login") ? "Masukkan kata sandi." : "Gunakan kata sandi sepanjang 8–128 karakter.";
  }
  if (pathname.endsWith("/incidents/report")) {
    if (field === "title") return "Judul insiden harus terdiri dari 3–200 karakter.";
    if (field === "description") return "Jelaskan insiden dalam 5–4.000 karakter.";
  }
  if (pathname.endsWith("/status/report")) {
    if (field === "title") return "Judul laporan harus terdiri dari 3–180 karakter.";
    if (field === "description") return "Jelaskan gangguan dalam 5–2.000 karakter.";
  }
  if (field === "description" && pathname.includes("/services")) return "Deskripsi layanan harus terdiri dari 2–500 karakter.";
  return fieldHints.get(field) ?? "Lengkapi kolom wajib dan periksa format data yang dikirim.";
}
