import type { Metadata } from "next";
import { LoginView } from "@/components/auth/login-view";

export const metadata: Metadata = {
  title: "Sign In — TRIASE",
  description: "Sign in to TRIASE incident investigation workspace.",
};

export default function LoginPage() {
  return (
    <div className="account-page">
      <LoginView />
    </div>
  );
}
