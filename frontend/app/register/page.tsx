import type { Metadata } from "next";
import { RegisterView } from "@/components/auth/register-view";

export const metadata: Metadata = {
  title: "Create Account — TRIASE",
  description: "Create an operator account for TRIASE incident investigation.",
};

export default function RegisterPage() {
  return (
    <div className="account-page">
      <RegisterView />
    </div>
  );
}
