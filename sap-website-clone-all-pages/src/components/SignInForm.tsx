"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { makeAccount } from "@/lib/auth";

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export default function SignInForm({
  initialEmail = "",
  next,
}: {
  initialEmail?: string;
  next?: string;
}) {
  const router = useRouter();
  const { signIn } = useAuth();
  const [email, setEmail] = useState(initialEmail);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (!value) return;

    signIn(
      makeAccount({
        email: value,
        firstName: "Muzammil",
        lastName: "khaliq",
        displayName: "Muzammil khaliq",
      })
    );
    router.push(safeNext(next));
  }

  const registerHref = `/register?email=${encodeURIComponent(
    initialEmail
  )}&next=${encodeURIComponent(safeNext(next))}`;

  return (
    <div className="sap-signin-card">
      <div className="sap-signin-brand">
        <span className="sap-signin-mark" aria-hidden="true">
          SAP
        </span>
        <span>SAP.com</span>
      </div>

      <h1 className="sap-signin-title">Sign In</h1>

      <form onSubmit={onSubmit} noValidate>
        <label className="sap-signin-label" htmlFor="sap-signin-email">
          Email, User ID or Login Name
        </label>
        <input
          id="sap-signin-email"
          className="sap-signin-input"
          type="text"
          name="email"
          autoComplete="username"
          autoFocus
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <button type="submit" className="sap-signin-button">
          Continue
        </button>
      </form>

      <p className="sap-signin-register">
        Don&apos;t have a SAP ID? <Link href={registerHref}>Register</Link>
      </p>

      <p className="sap-signin-forgot">
        <Link
          href={`/forgot-password?email=${encodeURIComponent(email)}&next=${encodeURIComponent(
            safeNext(next)
          )}`}
        >
          Forgot your password?
        </Link>
      </p>

      <div className="sap-signin-footer">
        <a href="https://www.sap.com/about/legal/privacy.html">Privacy Policy</a>
        <a href="https://www.sap.com/about/legal/terms.html">Terms of Use</a>
        <a href="https://www.sap.com/about/legal/imprint.html">Legal Disclosure</a>
      </div>
    </div>
  );
}
