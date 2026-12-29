import type { Metadata } from "next";
import { LoginView } from "@/components/auth/login-view";

export const metadata: Metadata = {
  title: "Masuk — TRIASE",
  description: "Masuk ke ruang kerja TRIASE untuk menyelidiki insiden.",
};

export default function LoginPage() {
  return (
    <div className="account-page">
      <LoginView />
    </div>
  );
}
