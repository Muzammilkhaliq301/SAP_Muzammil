"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { makeAccount } from "@/lib/auth";

type Variant = "forgot-password" | "reset-password" | "verify-email";

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export default function AuthUtilityForm({
  variant,
  initialEmail = "",
  next,
}: {
  variant: Variant;
  initialEmail?: string;
  next?: string;
}) {
  const router = useRouter();
  const { signIn } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [newPassword, setNewPassword] = useState("");
  const [retypePassword, setRetypePassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (variant === "forgot-password") {
      if (!email.trim()) {
        setError("Please enter your e-mail address, User ID or login name.");
        return;
      }
      setMessage(`If an account exists for ${email.trim()}, a password reset link has been sent.`);
      return;
    }

    if (variant === "reset-password") {
      if (!newPassword || newPassword !== retypePassword) {
        setError("Please enter matching passwords.");
        return;
      }
      if (newPassword.length < 8) {
        setError("Your password must contain at least 8 characters.");
        return;
      }
      signIn(
        makeAccount({
          email: email || "muzammilinoviotech@gmail.com",
          firstName: "Muzammil",
          lastName: "khaliq",
          displayName: "Muzammil khaliq",
        })
      );
      router.push(safeNext(next));
    }
  }

  function verifyEmail() {
    signIn(
      makeAccount({
        email: email || "muzammilinoviotech@gmail.com",
        firstName: "Muzammil",
        lastName: "khaliq",
        displayName: "Muzammil khaliq",
      })
    );
    router.push(safeNext(next));
  }

  if (variant === "verify-email") {
    return (
      <div className="sap-register-card sap-verify-card">
        <div className="sap-register-steps" aria-label="Registration progress">
          <div className="sap-register-step done">
            <span className="sap-register-step-num">1</span>
            <span>Register</span>
          </div>
          <div className="sap-register-step active">
            <span className="sap-register-step-num">2</span>
            <span>Verify your e-mail</span>
          </div>
          <div className="sap-register-step">
            <span className="sap-register-step-num">3</span>
            <span>Access all resources</span>
          </div>
        </div>

        <div className="sap-register-body sap-verify-body">
          <h1 className="sap-register-heading">Verify your e-mail</h1>
          <p className="sap-register-sub">
            We sent a verification link to <strong>{email || "your e-mail address"}</strong>.
            Open the link in the e-mail to confirm your address.
          </p>
          <p className="sap-auth-error sap-verify-note" role="note">
            Didn&apos;t receive the e-mail? Check your spam folder or return to registration.
          </p>
          <div className="sap-register-actions">
            <button type="button" className="sap-auth-button" onClick={verifyEmail}>
              I verified my e-mail
            </button>
            <Link className="sap-register-back" href="/register">
              Back
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sap-signin-card">
      <div className="sap-signin-brand">
        <span className="sap-signin-mark" aria-hidden="true">
          SAP
        </span>
        <span>SAP.com</span>
      </div>

      <h1 className="sap-signin-title">
        {variant === "forgot-password" ? "Reset Password" : "Change Password"}
      </h1>

      <form onSubmit={onSubmit} noValidate>
        {variant === "forgot-password" ? (
          <>
            <label className="sap-signin-label" htmlFor="utility-email">
              Email, User ID or Login Name
            </label>
            <input
              id="utility-email"
              className="sap-signin-input"
              autoComplete="username"
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <button type="submit" className="sap-signin-button">
              Send
            </button>
          </>
        ) : (
          <>
            <label className="sap-signin-label" htmlFor="new-password">
              New Password
            </label>
            <input
              id="new-password"
              className="sap-signin-input"
              type="password"
              autoComplete="new-password"
              autoFocus
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
            />
            <label className="sap-signin-label sap-signin-label-spaced" htmlFor="retype-password">
              Re-enter New Password
            </label>
            <input
              id="retype-password"
              className="sap-signin-input"
              type="password"
              autoComplete="new-password"
              value={retypePassword}
              onChange={(event) => setRetypePassword(event.target.value)}
            />
            <button type="submit" className="sap-signin-button">
              Change Password
            </button>
          </>
        )}

        {error && (
          <p className="sap-auth-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="account-success" role="status">
            {message}
          </p>
        )}
      </form>

      <p className="sap-signin-register">
        <Link href="/login">Back to Sign In</Link>
      </p>

      <div className="sap-signin-footer">
        <a href="https://www.sap.com/about/legal/privacy.html">Privacy Policy</a>
        <a href="https://www.sap.com/about/legal/terms.html">Terms of Use</a>
        <a href="https://www.sap.com/about/legal/imprint.html">Legal Disclosure</a>
      </div>
    </div>
  );
}
