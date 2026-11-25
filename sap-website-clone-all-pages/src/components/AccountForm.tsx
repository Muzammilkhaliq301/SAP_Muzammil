"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useAuth } from "@/components/AuthProvider";
import type { AccountFormVariant } from "@/data/account-pages";

const COUNTRIES = [
  "Pakistan",
  "Saudi Arabia",
  "United Arab Emirates",
  "India",
  "United States",
  "Germany",
  "United Kingdom",
];

const LANGUAGES = ["English", "Arabic", "German", "French", "Urdu"];
const TIME_ZONES = ["Asia/Karachi", "Asia/Riyadh", "Asia/Dubai", "Europe/Berlin", "UTC"];

const INTEREST_GROUPS = [
  {
    title: "Artificial Intelligence",
    items: ["Products", "Business AI Platform"],
  },
  {
    title: "CX and CRM",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Data and Analytics",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Enterprise Resource Planning",
    items: ["Products", "SAP S/4HANA Cloud"],
  },
  {
    title: "Financial Management",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Human Capital Management",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Spend Management",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Supply Chain Management",
    items: ["Portfolio subcategory"],
  },
  {
    title: "Industries",
    items: [
      "Aerospace and Defense",
      "Automotive",
      "Banking",
      "Chemicals",
      "Consumer Products",
      "Education and Research",
      "Healthcare",
      "High Tech",
      "Retail",
      "Travel and Transportation",
    ],
  },
  {
    title: "Company size",
    items: ["Small Businesses", "Midsize Companies", "Large Enterprise"],
  },
];

const INITIAL_SESSIONS = [
  {
    id: 1,
    device: "Chrome 15 on Windows 10",
    ip: "38.249.0.88",
    method: "User name and password",
    expires: "11 hours",
    current: false,
  },
  {
    id: 2,
    device: "Chrome 15 on Windows 10",
    ip: "38.249.0.88",
    method: "Token",
    expires: "10 hours",
    current: true,
  },
];

function FormField({
  label,
  children,
  required,
}: {
  label: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="account-form-field">
      <span className="account-form-label">
        {label} {required && <span aria-hidden="true">*</span>}
      </span>
      {children}
    </label>
  );
}

function Status({ message, error }: { message: string; error?: boolean }) {
  if (!message) return null;
  return (
    <p
      className={error ? "account-form-status account-form-error" : "account-form-status"}
      role={error ? "alert" : "status"}
    >
      {message}
    </p>
  );
}

export default function AccountForm({ variant }: { variant: AccountFormVariant }) {
  const { account, signIn } = useAuth();
  const [status, setStatus] = useState("");
  const [error, setError] = useState(false);

  const [firstName, setFirstName] = useState(account?.firstName ?? "");
  const [lastName, setLastName] = useState(account?.lastName ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [loginName, setLoginName] = useState("");
  const [displayName, setDisplayName] = useState(account?.displayName ?? "");
  const [userId, setUserId] = useState("P2013485534");
  const [phone, setPhone] = useState(account?.phone === "+92 xx xxxxxxxx" ? "" : account?.phone ?? "");
  const [language, setLanguage] = useState("");
  const [timeZone, setTimeZone] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validTo, setValidTo] = useState("");

  const [companyCountry, setCompanyCountry] = useState(account?.country ?? "Pakistan");
  const [companyCity, setCompanyCity] = useState("");
  const [byEmail, setByEmail] = useState(false);
  const [byTelephone, setByTelephone] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [retypePassword, setRetypePassword] = useState("");
  const [certificatePassword, setCertificatePassword] = useState("");
  const [validity, setValidity] = useState("12");
  const [showSecret, setShowSecret] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [mfaActivated, setMfaActivated] = useState(false);

  const [sessions, setSessions] = useState(INITIAL_SESSIONS);
  const [tokens, setTokens] = useState([1, 2, 3, 4, 5, 6]);

  const [interestQuery, setInterestQuery] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>(["SAP S/4HANA Cloud"]);

  function showMessage(message: string, isError = false) {
    setError(isError);
    setStatus(message);
  }

  function savePersonal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      showMessage("Please complete all required fields.", true);
      return;
    }
    if (!account) return;
    signIn({
      ...account,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim(),
      displayName: displayName.trim() || email.trim(),
      phone: phone.trim() || account.phone,
    });
    showMessage("Your personal information has been saved.");
  }

  function saveCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) return;
    signIn({ ...account, country: companyCountry });
    showMessage("Your company information has been saved.");
  }

  function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    showMessage("Your contact preferences have been saved.");
  }

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentPassword || !newPassword || !retypePassword) {
      showMessage("Please complete all password fields.", true);
      return;
    }
    if (newPassword !== retypePassword) {
      showMessage("The new passwords do not match.", true);
      return;
    }
    if (newPassword.length < 8) {
      showMessage("Your password must contain at least 8 characters.", true);
      return;
    }
    showMessage("Your password has been changed.");
  }

  function generateCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!certificatePassword) {
      showMessage("Please enter a certificate password.", true);
      return;
    }
    showMessage(`Your ${validity}-month certificate is ready to download.`);
  }

  function activateMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passcode.trim().length < 6) {
      showMessage("Please enter the 6-digit passcode from your authenticator app.", true);
      return;
    }
    setMfaActivated(true);
    showMessage("TOTP two-factor authentication has been activated.");
  }

  function toggleInterest(item: string) {
    setSelectedInterests((current) =>
      current.includes(item)
        ? current.filter((value) => value !== item)
        : [...current, item]
    );
  }

  if (variant === "interests") {
    const query = interestQuery.trim().toLowerCase();
    return (
      <form className="account-form" onSubmit={(event) => event.preventDefault()}>
        <div className="account-interest-search-row">
          <input
            className="account-form-input"
            type="search"
            placeholder="Search interests"
            aria-label="Search interests"
            value={interestQuery}
            onChange={(event) => setInterestQuery(event.target.value)}
          />
          <span className="account-interest-count">
            {query ? "Search results" : "No results found."}
          </span>
        </div>

        <div className="account-interest-groups">
          {INTEREST_GROUPS.map((group) => {
            const items = group.items.filter((item) =>
              `${group.title} ${item}`.toLowerCase().includes(query)
            );
            if (!items.length) return null;
            return (
              <fieldset className="account-interest-group" key={group.title}>
                <legend>{group.title}</legend>
                {items.map((item) => (
                  <label className="account-interest-option" key={item}>
                    <input
                      type="checkbox"
                      checked={selectedInterests.includes(item)}
                      onChange={() => toggleInterest(item)}
                    />
                    <span>{item}</span>
                    <small>Portfolio subcategory</small>
                  </label>
                ))}
              </fieldset>
            );
          })}
        </div>

        <div className="account-interest-selected">
          <strong>Review your selections:</strong>
          <div className="account-interest-chips">
            {selectedInterests.map((item) => (
              <button
                type="button"
                className="account-interest-chip"
                key={item}
                onClick={() => toggleInterest(item)}
              >
                {item} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        </div>

        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Save and Continue
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (!account) return null;

  if (variant === "personal") {
    return (
      <form className="account-form" onSubmit={savePersonal}>
        <div className="account-form-grid">
          <FormField label="First Name" required>
            <input
              className="account-form-input"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
            />
          </FormField>
          <FormField label="Last Name" required>
            <input
              className="account-form-input"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </FormField>
        </div>
        <div className="account-form-grid">
          <FormField label="Email" required>
            <input
              className="account-form-input"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </FormField>
          <FormField label="Login Name">
            <input
              className="account-form-input"
              value={loginName}
              placeholder="--"
              onChange={(event) => setLoginName(event.target.value)}
            />
          </FormField>
        </div>
        <div className="account-form-grid">
          <FormField label="Display Name" required>
            <input
              className="account-form-input"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </FormField>
          <FormField label="User ID">
            <input
              className="account-form-input"
              value={userId}
              onChange={(event) => setUserId(event.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Phone">
          <div className="account-phone-row">
            <span className="account-phone-prefix">+92</span>
            <input
              className="account-form-input"
              type="tel"
              placeholder="XXX-XXX-XXXX"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>
        </FormField>
        <div className="account-form-grid">
          <FormField label="Language">
            <select
              className="account-form-input"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="">Select...</option>
              {LANGUAGES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Time Zone">
            <select
              className="account-form-input"
              value={timeZone}
              onChange={(event) => setTimeZone(event.target.value)}
            >
              <option value="">Select...</option>
              {TIME_ZONES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </FormField>
        </div>
        <div className="account-form-grid">
          <FormField label="Valid From">
            <input
              className="account-form-input"
              value={validFrom}
              onChange={(event) => setValidFrom(event.target.value)}
            />
          </FormField>
          <FormField label="Valid To">
            <input
              className="account-form-input"
              value={validTo}
              onChange={(event) => setValidTo(event.target.value)}
            />
          </FormField>
        </div>
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => showMessage("")}>
            Cancel
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "company") {
    return (
      <form className="account-form" onSubmit={saveCompany}>
        <div className="account-form-grid">
          <FormField label="Company Country/Region">
            <select
              className="account-form-input"
              value={companyCountry}
              onChange={(event) => setCompanyCountry(event.target.value)}
            >
              {COUNTRIES.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Company City">
            <input
              className="account-form-input"
              value={companyCity}
              onChange={(event) => setCompanyCity(event.target.value)}
            />
          </FormField>
        </div>
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => showMessage("")}>
            Cancel
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "contact") {
    return (
      <form className="account-form" onSubmit={saveContact}>
        <label className="account-form-check">
          <input
            type="checkbox"
            checked={byEmail}
            onChange={(event) => setByEmail(event.target.checked)}
          />
          <span>By email</span>
        </label>
        <label className="account-form-check">
          <input
            type="checkbox"
            checked={byTelephone}
            onChange={(event) => setByTelephone(event.target.checked)}
          />
          <span>By telephone</span>
        </label>
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => showMessage("")}>
            Cancel
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "password") {
    return (
      <form className="account-form" onSubmit={changePassword}>
        <FormField label="Current Password" required>
          <input
            className="account-form-input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </FormField>
        <FormField label="New Password" required>
          <input
            className="account-form-input"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
        </FormField>
        <FormField label="Re-enter New Password" required>
          <input
            className="account-form-input"
            type="password"
            autoComplete="new-password"
            value={retypePassword}
            onChange={(event) => setRetypePassword(event.target.value)}
          />
        </FormField>
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Save
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => showMessage("")}>
            Cancel
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "mfa") {
    return (
      <form className="account-form" onSubmit={activateMfa}>
        <p className="account-form-note">
          An authenticator app must be installed on your mobile device to enable two-factor
          authentication and scan the QR code. Available authenticator apps include MS
          authenticator or Google authenticator.
        </p>
        <FormField label="Your Secret Key">
          <div className="account-phone-row">
            <input
              className="account-form-input"
              type={showSecret ? "text" : "password"}
              readOnly
              value="JBSWY3DPEHPK3PXP"
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowSecret((value) => !value)}
            >
              {showSecret ? "Hide" : "Show"}
            </button>
          </div>
        </FormField>
        <p className="account-form-note">
          Scan the QR code using the Authenticator app on your device, or enter the key
          manually. Once you have scanned or entered the key, enter the passcode generated by
          the Authenticator app below and click “Activate”.
        </p>
        <FormField label="Passcode" required>
          <input
            className="account-form-input"
            inputMode="numeric"
            value={passcode}
            onChange={(event) => setPasscode(event.target.value)}
          />
        </FormField>
        {mfaActivated && (
          <p className="account-form-status" role="status">
            TOTP two-factor authentication is active on this account.
          </p>
        )}
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Activate
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => showMessage("")}>
            Cancel
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "certificates") {
    return (
      <form className="account-form" onSubmit={generateCertificate}>
        <FormField label="Your Password" required>
          <input
            className="account-form-input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
        </FormField>
        <FormField label="Certificate Password" required>
          <input
            className="account-form-input"
            type="password"
            value={certificatePassword}
            onChange={(event) => setCertificatePassword(event.target.value)}
          />
        </FormField>
        <FormField label="Validity">
          <select
            className="account-form-input"
            value={validity}
            onChange={(event) => setValidity(event.target.value)}
          >
            <option value="12">12 months</option>
            <option value="24">24 months</option>
            <option value="36">36 months</option>
          </select>
        </FormField>
        <div className="account-form-actions">
          <button type="submit" className="btn btn-primary">
            Apply
          </button>
        </div>
        <Status message={status} error={error} />
      </form>
    );
  }

  if (variant === "sessions") {
    return (
      <div className="account-form">
        <div className="account-table-wrap">
          <table className="account-table account-session-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>IP</th>
                <th>Sign in with</th>
                <th>Expires</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id}>
                  <td>
                    {session.device}
                    {session.current && <span className="account-current-label">Current</span>}
                  </td>
                  <td>{session.ip}</td>
                  <td>{session.method}</td>
                  <td>{session.expires}</td>
                  <td>
                    <button
                      type="button"
                      className="account-inline-button"
                      onClick={() =>
                        setSessions((current) => current.filter((item) => item.id !== session.id))
                      }
                    >
                      Sign Out
                    </button>
                  </td>
                </tr>
              ))}
              {!sessions.length && (
                <tr>
                  <td colSpan={5}>No active sessions.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Status message={status} error={error} />
      </div>
    );
  }

  if (variant === "tokens") {
    return (
      <div className="account-form">
        <div className="account-table-wrap">
          <table className="account-table account-session-table">
            <thead>
              <tr>
                <th>Application</th>
                <th>Expires</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {tokens.map((token) => (
                <tr key={token}>
                  <td>SAP.com</td>
                  <td>30 days</td>
                  <td>
                    <button
                      type="button"
                      className="account-inline-button"
                      onClick={() => setTokens((current) => current.filter((id) => id !== token))}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {!tokens.length && (
                <tr>
                  <td colSpan={3}>No application access tokens.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Status message={status} error={error} />
      </div>
    );
  }

  if (variant === "data") {
    const data = {
      userID: "P2013485534",
      globalUserID: "cc980515-6980-4266-8646-b56f35a45a66",
      email: account.email,
      mailVerified: true,
      firstName: account.firstName,
      lastName: account.lastName,
      displayName: account.displayName,
      country: account.country,
      company: account.company,
      department: account.department,
      relationship: account.relationship,
      status: "active",
    };

    function download() {
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "sap-id-profile.json";
      link.click();
      URL.revokeObjectURL(url);
    }

    return (
      <div className="account-form">
        <div className="account-panel account-rows account-data-rows">
          {Object.entries(data).map(([key, value]) => (
            <div className="account-row" key={key}>
              <dt>{key}</dt>
              <dd>{String(value)}</dd>
            </div>
          ))}
        </div>
        <div className="account-form-actions">
          <button type="button" className="btn btn-primary" onClick={download}>
            Download
          </button>
        </div>
        <Status message={status} error={error} />
      </div>
    );
  }

  return (
    <div className="account-form">
      <p className="account-form-note">
        Your account does not currently use social sign-on. To link your account with a social
        sign-on provider, click one of the social network buttons next time you log on.
      </p>
      <div className="account-social-buttons">
        <button type="button" className="btn btn-secondary" disabled>
          Facebook
        </button>
        <button type="button" className="btn btn-secondary" disabled>
          Google
        </button>
        <button type="button" className="btn btn-secondary" disabled>
          Microsoft
        </button>
      </div>
    </div>
  );
}
