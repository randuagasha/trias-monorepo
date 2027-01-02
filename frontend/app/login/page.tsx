import type { Metadata } from "next";
import { LoginView } from "@/components/auth/login-view";

export const metadata: Metadata = {
  title: "Masuk — TRIAS",
  description: "Masuk ke ruang kerja TRIAS untuk menyelidiki insiden.",
};

export default function LoginPage() {
  return (
    <div className="account-page">
      <LoginView />
    </div>
  );
}
