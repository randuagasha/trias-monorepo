import type { Metadata } from "next";
import { RegisterView } from "@/components/auth/register-view";

export const metadata: Metadata = {
  title: "Buat Akun — TRIAS",
  description: "Buat akun untuk mengakses ruang kerja TRIAS.",
};

export default function RegisterPage() {
  return (
    <div className="account-page">
      <RegisterView />
    </div>
  );
}
