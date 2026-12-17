import "../auth-actions.css";

"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");

function ResetContent() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!token || !email) {
      setMessage("This reset link is incomplete. Request a new password reset email.");
      return;
    }
    if (password !== confirmation) {
      setMessage("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API}/v1/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, email, newPassword: password }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message ?? "The reset link is invalid or expired.");
      }
      setSuccess(true);
      setMessage("Your password has been updated. Return to the app and sign in again.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Password reset could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-action-shell">
      <section className="auth-action-card">
        <div className="auth-action-mark">♥</div>
        <p className="auth-action-eyebrow">DATING · ACCOUNT SECURITY</p>
        <h1>{success ? "Password updated." : "Choose a new password."}</h1>
        <p className="auth-action-copy">{success ? message : "Use at least 12 characters, including uppercase, lowercase, a number and a symbol."}</p>
        {!success && (
          <form className="auth-action-form" onSubmit={submit}>
            <label>New password<input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
            <button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
          </form>
        )}
        {message && !success && <p className="auth-action-error" role="alert">{message}</p>}
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="auth-action-shell"><section className="auth-action-card">Loading password reset…</section></main>}><ResetContent /></Suspense>;
}
