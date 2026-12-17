import "../auth-actions.css";

"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

function VerifyContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Verifying your email address…");

  useEffect(() => {
    if (!token || !email) {
      setStatus("error");
      setMessage("This verification link is incomplete. Request a new verification email.");
      return;
    }
    let cancelled = false;
    fetch(`${API}/v1/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, email }),
    }).then(async (response) => {
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message ?? "This verification link is invalid or expired.");
      }
      if (!cancelled) {
        setStatus("success");
        setMessage("Your email is verified. You can return to the Dating app and sign in.");
      }
    }).catch((error: unknown) => {
      if (!cancelled) {
        setStatus("error");
        setMessage(error instanceof Error ? error.message : "Verification could not be completed.");
      }
    });
    return () => { cancelled = true; };
  }, [token, email]);

  return (
    <main className="auth-action-shell">
      <section className="auth-action-card">
        <div className="auth-action-mark">♥</div>
        <p className="auth-action-eyebrow">DATING · ACCOUNT SECURITY</p>
        <h1>{status === "success" ? "You’re verified." : status === "error" ? "Verification needs attention." : "Confirming it’s you."}</h1>
        <p className="auth-action-copy">{message}</p>
        {status === "success" && <span className="auth-action-status success">Email verified</span>}
        {status === "error" && <span className="auth-action-status error">Link not verified</span>}
      </section>
    </main>
  );
}

export default function VerifyEmailPage() {
  return <Suspense fallback={<main className="auth-action-shell"><section className="auth-action-card">Loading verification…</section></main>}><VerifyContent /></Suspense>;
}
