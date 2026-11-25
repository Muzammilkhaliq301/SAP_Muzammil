"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { makeAccount } from "@/lib/auth";

const COUNTRIES = [
  "Pakistan",
  "Saudi Arabia",
  "United Arab Emirates",
  "India",
  "United States",
  "Germany",
  "United Kingdom",
];

const DEPARTMENTS = [
  "Inform. Technology",
  "Consulting",
  "Sales and Marketing",
  "Customer Service",
  "Finance",
  "Human Resources",
  "Other",
];

const RELATIONSHIPS = ["Consultant", "Customer", "Partner", "Prospect", "Other"];

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export default function RegistrationForm({
  initialEmail = "",
  next,
}: {
  initialEmail?: string;
  next?: string;
}) {
  const router = useRouter();
  const { signIn } = useAuth();
  const [error, setError] = useState("");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    const email = String(data.get("email") || "").trim();
    const firstName = String(data.get("firstName") || "").trim();
    const lastName = String(data.get("lastName") || "").trim();
    const company = String(data.get("company") || "").trim();
    const phone = String(data.get("phone") || "").trim();

    if (!email || !firstName || !lastName || !company) {
      setError("Please complete all required fields.");
      return;
    }
    if (!data.get("terms")) {
      setError("Please read and accept the Terms and Conditions of SAP.com.");
      return;
    }
    if (!data.get("human")) {
      setError("Please confirm that you are not a robot.");
      return;
    }

    setError("");
    signIn(
      makeAccount({
        email,
        firstName,
        lastName,
        country: String(data.get("country") || "Pakistan"),
        company,
        department: String(data.get("department") || "Inform. Technology"),
        relationship: String(data.get("relationship") || "Consultant"),
        phone: phone ? `+92 ${phone}` : "+92 xx xxxxxxxx",
      })
    );
    router.push(safeNext(next));
  }

  const backHref = `/login?email=${encodeURIComponent(
    initialEmail
  )}&next=${encodeURIComponent(safeNext(next))}`;

  return (
    <div className="sap-register-card">
      <div className="sap-register-steps" aria-label="Registration progress">
        <div className="sap-register-step active">
          <span className="sap-register-step-num">1</span>
          <span>Register</span>
        </div>
        <div className="sap-register-step">
          <span className="sap-register-step-num">2</span>
          <span>Verify your e-mail</span>
        </div>
        <div className="sap-register-step">
          <span className="sap-register-step-num">3</span>
          <span>Access all resources</span>
        </div>
      </div>

      <div className="sap-register-body">
        <h1 className="sap-register-heading">We see you&apos;re new to SAP</h1>
        <p className="sap-register-sub">Please tell us a little about yourself.</p>

        <form onSubmit={onSubmit} noValidate>
          <div className="sap-register-grid">
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-first">
                First Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-first"
                className="sap-register-input"
                name="firstName"
                autoComplete="given-name"
                required
              />
            </div>
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-last">
                Last Name <span aria-hidden="true">*</span>
              </label>
              <input
                id="reg-last"
                className="sap-register-input"
                name="lastName"
                autoComplete="family-name"
                required
              />
            </div>
          </div>

          <div className="sap-register-grid">
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-country">
                Country/Region <span aria-hidden="true">*</span>
              </label>
              <select
                id="reg-country"
                className="sap-register-select"
                name="country"
                defaultValue="Pakistan"
              >
                {COUNTRIES.map((country) => (
                  <option key={country}>{country}</option>
                ))}
              </select>
            </div>
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-phone">
                Phone
              </label>
              <div className="sap-phone-row">
                <button type="button" className="sap-phone-prefix" aria-label="Country code">
                  +92
                </button>
                <input
                  id="reg-phone"
                  className="sap-register-input"
                  name="phone"
                  type="tel"
                  placeholder="xx xxxxxxxx"
                  autoComplete="tel"
                />
              </div>
            </div>
          </div>

          <div className="sap-register-field">
            <label className="sap-register-label" htmlFor="reg-email">
              Business e-mail address <span aria-hidden="true">*</span>
            </label>
            <input
              id="reg-email"
              className="sap-register-input"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={initialEmail}
              required
            />
          </div>

          <div className="sap-register-field">
            <label className="sap-register-label" htmlFor="reg-company">
              Company <span aria-hidden="true">*</span>
            </label>
            <input
              id="reg-company"
              className="sap-register-input"
              name="company"
              autoComplete="organization"
              required
            />
          </div>

          <div className="sap-register-grid">
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-department">
                Department <span aria-hidden="true">*</span>
              </label>
              <select
                id="reg-department"
                className="sap-register-select"
                name="department"
                defaultValue="Inform. Technology"
              >
                {DEPARTMENTS.map((department) => (
                  <option key={department}>{department}</option>
                ))}
              </select>
            </div>
            <div className="sap-register-field">
              <label className="sap-register-label" htmlFor="reg-relationship">
                Relationship to SAP <span aria-hidden="true">*</span>
              </label>
              <select
                id="reg-relationship"
                className="sap-register-select"
                name="relationship"
                defaultValue="Consultant"
              >
                {RELATIONSHIPS.map((relationship) => (
                  <option key={relationship}>{relationship}</option>
                ))}
              </select>
            </div>
          </div>

          <p className="sap-register-legal">
            SAP will use the data provided hereunder in accordance with the{" "}
            <a href="https://www.sap.com/about/legal/privacy.html">Privacy Statement</a>. By
            checking the respective channels below, I agree that my contact details can be
            used by SAP to send me news about SAP products and services.
          </p>

          <div className="sap-register-checks">
            <label>
              <input type="checkbox" name="emailNews" /> Email
            </label>
            <label>
              <input type="checkbox" name="phoneNews" /> Phone
            </label>
          </div>

          <label className="sap-register-check">
            <input type="checkbox" name="terms" />
            <span>
              I have read and accept the{" "}
              <a href="https://www.sap.com/about/legal/terms.html">
                Terms and Conditions of SAP.com
              </a>{" "}
              <span aria-hidden="true">*</span>
            </span>
          </label>

          <label className="sap-register-check">
            <input type="checkbox" name="human" />
            <span>I&apos;m not a robot</span>
          </label>
          <p className="sap-register-recaptcha">
            This site is protected by reCAPTCHA and the Google Privacy Policy and Terms of
            Service apply.
          </p>

          {error && (
            <p className="sap-auth-error" role="alert">
              {error}
            </p>
          )}

          <div className="sap-register-actions">
            <button type="submit" className="sap-auth-button">
              Submit
            </button>
            <Link className="sap-register-back" href={backHref}>
              Back
            </Link>
            <a
              className="sap-register-support"
              href="https://www.sap.com/contact.html"
              target="_blank"
              rel="noopener noreferrer"
            >
              Get support
            </a>
          </div>
        </form>
      </div>
    </div>
  );
}
