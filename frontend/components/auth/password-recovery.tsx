"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { clearAuthSession, extractApiError, getAuthHeaders } from "@/lib/auth";

const field = "mt-2 block min-h-11 w-full min-w-0 rounded-md border bg-white px-3 font-normal";
const submit = "min-h-11 cursor-pointer rounded-md bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-forest)] disabled:opacity-60";
const errorText = "text-[var(--color-error-text)]";

export function ForgotPassword() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  return <details className="mt-4">
    <summary className="cursor-pointer py-2 font-semibold text-[var(--color-primary)]">Lupa kata sandi?</summary>
    <form className="mt-2 space-y-3 rounded-lg border bg-[var(--color-white)] p-4" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const email = String(new FormData(event.currentTarget).get("email")).trim();
      setBusy(true);
      setNotice("");
      setError("");
      try {
        const response = await api.api.auth["forgot-password"].post({ email });
        if (response.data) setNotice(response.data.message);
        else setError(extractApiError(response.error, "Permintaan gagal. Coba lagi nanti."));
      } catch {
        setError("Server tidak bisa dihubungi. Coba lagi.");
      } finally {
        setBusy(false);
      }
    }}>
      <label className="block font-semibold">Email pemulihan
        <input className={field} type="email" required maxLength={254} name="email" autoComplete="email" placeholder="Email akun TRIASE"/>
      </label>
      <button disabled={busy} className={submit}>{busy ? "Memproses…" : "Kirim link pemulihan"}</button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert" className={errorText}>{error}</p>}
    </form>
  </details>;
}

export function PasswordForm({ token }: { token?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (done) return <div role="status" className="space-y-3 rounded-lg bg-[var(--color-sage)] p-4">
    <p>Kata sandi berhasil diubah. Semua sesi akun ini sudah diakhiri.</p>
    <a className="inline-block font-semibold underline" href="/login">Masuk kembali</a>
  </div>;

  return <form className="space-y-4" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirm")) {
      setError("Kedua kata sandi belum sama.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = token
        ? await api.api.auth["reset-password"].post({ token, password })
        : await api.api.auth["change-password"].post({
            currentPassword: String(form.get("current")), password,
          }, { headers: getAuthHeaders() });
      if (!result.data) {
        setError(extractApiError(result.error, "Kata sandi belum berubah. Coba lagi."));
        return;
      }
      clearAuthSession();
      setDone(true);
      if (!token) window.location.replace("/login");
    } catch {
      setError("Koneksi terputus. Coba masuk kembali untuk memeriksa perubahan.");
    } finally {
      setBusy(false);
    }
  }}>
    <p>Gunakan minimal 8 karakter, dengan huruf besar, angka, dan simbol. Setelah perubahan, Anda harus masuk lagi di semua perangkat.</p>
    {!token && <label className="block font-semibold">Kata sandi saat ini
      <input required type="password" autoComplete="current-password" name="current" className={field} maxLength={128}/>
    </label>}
    <label className="block font-semibold">Kata sandi baru
      <input required type="password" autoComplete="new-password" name="password" className={field} minLength={8} maxLength={128}/>
    </label>
    <label className="block font-semibold">Ulangi kata sandi baru
      <input required type="password" autoComplete="new-password" name="confirm" className={field} minLength={8} maxLength={128}/>
    </label>
    {error && <p role="alert" className={errorText}>{error}</p>}
    <button className={submit} disabled={busy}>{busy ? "Menyimpan…" : "Simpan kata sandi"}</button>
  </form>;
}

export function ResetPassword({ token }: { token: string }) {
  return <main className="grid min-h-svh place-items-center p-4">
    <section className="w-full max-w-md space-y-5 rounded-lg border bg-[var(--color-white)] p-5 sm:p-8">
      <p className="font-mono font-semibold text-[var(--color-primary)]">TRIASE</p>
      <h1 className="text-3xl font-bold">Atur ulang kata sandi</h1>
      {/^[a-f0-9]{64}$/.test(token)
        ? <PasswordForm token={token}/>
        : <p role="alert" className={errorText}>Link tidak lengkap. Minta link baru dari halaman masuk.</p>}
      <a href="/login" className="inline-block font-semibold text-[var(--color-primary)] underline">Kembali ke halaman masuk</a>
    </section>
  </main>;
}
