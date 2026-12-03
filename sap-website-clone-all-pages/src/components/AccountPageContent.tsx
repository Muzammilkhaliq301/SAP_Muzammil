"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import AccountForm from "@/components/AccountForm";
import { useAuth } from "@/components/AuthProvider";
import { getAccountPage, type AccountPageKey } from "@/data/account-pages";
import type { SapAccount } from "@/lib/auth";

function fill(template: string, account: SapAccount) {
  return template
    .replaceAll("{name}", account.displayName)
    .replaceAll("{firstName}", account.firstName)
    .replaceAll("{lastName}", account.lastName)
    .replaceAll("{email}", account.email)
    .replaceAll("{company}", account.company)
    .replaceAll("{country}", account.country)
    .replaceAll("{department}", account.department)
    .replaceAll("{relationship}", account.relationship)
    .replaceAll("{phone}", account.phone);
}

function AccountGate({ path }: { path: string }) {
  return (
    <section className="account-gate">
      <div className="account-gate-card">
        <div className="account-gate-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28">
            <path d="M12 1.75a4.25 4.25 0 0 1 4.25 4.25V9h.75c1.24 0 2.25 1.01 2.25 2.25v8.5c0 1.24-1.01 2.25-2.25 2.25h-10A2.25 2.25 0 0 1 5 19.75v-8.5C5 10.01 6.01 9 7.25 9H8V6A4.25 4.25 0 0 1 12 1.75Zm0 1.5A2.75 2.75 0 0 0 9.25 6v3h5.5V6A2.75 2.75 0 0 0 12 3.25Z" />
          </svg>
        </div>
        <p className="account-gate-kicker">SAP MENA</p>
        <h1>The requested content is gated</h1>
        <p>Authentication is required in order to proceed.</p>
        <Link
          className="btn btn-primary account-gate-button"
          href={`/login?next=${encodeURIComponent(path)}`}
        >
          Access Premium Content
        </Link>
      </div>
    </section>
  );
}

export default function AccountPageContent({
  pageKey,
}: {
  pageKey: AccountPageKey;
}) {
  const { account, ready } = useAuth();
  const pathname = usePathname();
  const page = getAccountPage(pageKey);

  const [preferences, setPreferences] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const section of page.sections) {
      for (const preference of section.preferences ?? []) {
        initial[preference.label] = Boolean(preference.defaultOn);
      }
    }
    return initial;
  });
  const [choiceValues, setChoiceValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const section of page.sections) {
      for (const choice of section.choices ?? []) {
        initial[choice.label] = choice.defaultValue ?? choice.options[0] ?? "";
      }
    }
    return initial;
  });
  const [productValue, setProductValue] = useState("");
  const [productDone, setProductDone] = useState(false);

  if (!ready) {
    return <div className="account-loading">Loading your SAP account…</div>;
  }

  if (!account) {
    return <AccountGate path={pathname} />;
  }

  return (
    <div className="account-shell">
      <nav className="account-breadcrumb" aria-label="Breadcrumb">
        <Link href="/dashboard">My SAP</Link>
        <span aria-hidden="true">/</span>
        <span>{page.title.replace("{name}", "Dashboard")}</span>
      </nav>

      <header className="account-hero">
        <p className="eyebrow">{page.eyebrow}</p>
        <h1>{fill(page.title, account)}</h1>
        <p>{page.subtitle}</p>
      </header>

      {page.sections.map((section) => (
        <section className="account-section" key={section.title}>
          <h2>{section.title}</h2>
          {section.description && (
            <p className="account-section-description">{section.description}</p>
          )}

          {section.cards && (
            <div className="account-grid">
              {section.cards.map((card) => (
                <Link className="account-card" href={card.href} key={card.title}>
                  <div className="account-card-top">
                    <h3>{card.title}</h3>
                    {card.badge && <span className="account-badge">{card.badge}</span>}
                  </div>
                  <p>{card.description}</p>
                  <span className="account-card-action">
                    {card.action || "Open"} <span aria-hidden="true">→</span>
                  </span>
                </Link>
              ))}
            </div>
          )}

          {section.rows && (
            <dl className="account-panel account-rows">
              {section.rows.map((row) => (
                <div className="account-row" key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{fill(row.value, account)}</dd>
                </div>
              ))}
            </dl>
          )}

          {section.table && (
            <div className="account-table-wrap">
              <table className="account-table">
                <thead>
                  <tr>
                    {section.table.headers.map((header) => (
                      <th key={header}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex}>{fill(cell, account)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section.messages && (
            <div className="account-panel account-messages">
              {section.messages.map((message) => (
                <div className="account-message" key={message.subject}>
                  {message.unread && <span className="account-unread" aria-label="Unread" />}
                  <div>
                    <strong>{message.subject}</strong>
                    <small>{message.from}</small>
                  </div>
                  <span className="account-message-date">{message.date}</span>
                </div>
              ))}
            </div>
          )}

          {section.preferences && (
            <div className="account-panel account-preferences">
              {section.preferences.map((preference) => (
                <label className="account-pref" key={preference.label}>
                  <input
                    type="checkbox"
                    checked={preferences[preference.label] ?? false}
                    onChange={(event) =>
                      setPreferences((current) => ({
                        ...current,
                        [preference.label]: event.target.checked,
                      }))
                    }
                  />
                  <span>
                    <strong>{preference.label}</strong>
                    <small>{preference.description}</small>
                  </span>
                </label>
              ))}
            </div>
          )}

          {section.choices && (
            <div className="account-panel account-choices">
              {section.choices.map((choice) => (
                <fieldset className="account-choice" key={choice.label}>
                  <legend>{choice.label}</legend>
                  <div className="account-choice-options">
                    {choice.options.map((option) => (
                      <label key={option}>
                        <input
                          type="radio"
                          name={`choice-${choice.label}`}
                          value={option}
                          checked={(choiceValues[choice.label] ?? "") === option}
                          onChange={() =>
                            setChoiceValues((current) => ({
                              ...current,
                              [choice.label]: option,
                            }))
                          }
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div className="account-form-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setProductDone(true)}
                >
                  Save
                </button>
              </div>
              {productDone && (
                <p className="account-success" role="status">
                  Your preferences have been saved.
                </p>
              )}
            </div>
          )}
        </section>
      ))}

      {page.form && (
        <section className="account-section">
          <div className="account-panel">
            <AccountForm variant={page.form} />
          </div>
        </section>
      )}

      {page.product && (
        <section className="account-section">
          <div className="account-panel account-product-card">
            <h2>Log on</h2>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setProductDone(true);
              }}
            >
              <label className="account-product-label" htmlFor="product-company">
                {page.product.label}
              </label>
              <input
                id="product-company"
                className="account-product-input"
                placeholder={page.product.placeholder}
                value={productValue}
                onChange={(event) => setProductValue(event.target.value)}
              />
              <button type="submit" className="btn btn-primary">
                Log on
              </button>
            </form>
            <p className="account-product-help">{page.product.help}</p>
            {productDone && (
              <p className="account-success" role="status">
                Signed in to {page.title}.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
