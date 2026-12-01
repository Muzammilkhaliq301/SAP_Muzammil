"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();

    if (!EMAIL_PATTERN.test(value)) {
      setError("Please enter a valid business e-mail address.");
      return;
    }

    setError("");
    router.push(`/login?email=${encodeURIComponent(value)}`);
  }

  return (
    <div className="sap-auth-body">
      <form onSubmit={onSubmit} noValidate>
        <div className="sap-auth-field">
          <label htmlFor="sap-auth-email">
            Business e-mail address <span aria-hidden="true">*</span>
          </label>
          <input
            id="sap-auth-email"
            className="sap-auth-input"
            type="email"
            name="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
          />
        </div>

        {error && (
          <p className="sap-auth-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="sap-auth-button">
          Continue
        </button>
      </form>
    </div>
  );
}
