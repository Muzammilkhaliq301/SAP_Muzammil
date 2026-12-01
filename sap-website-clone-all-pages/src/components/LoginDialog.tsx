"use client";

import { useEffect } from "react";
import AuthForm from "@/components/AuthForm";

export default function LoginDialog({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="sap-auth-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sap-auth-heading"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sap-auth-modal">
        <div className="sap-auth-header">
          <h2 id="sap-auth-heading">Login or create an SAP account</h2>
          <button
            type="button"
            className="sap-auth-close"
            aria-label="Close login"
            onClick={onClose}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M12.2 13a.8.8 0 0 1-.57-.23L8 9.14l-3.63 3.63a.8.8 0 1 1-1.13-1.13L6.87 8 3.24 4.37A.8.8 0 1 1 4.37 3.24L8 6.87l3.63-3.63A.8.8 0 1 1 12.76 4.37L9.13 8l3.63 3.63c.31.31.31.82 0 1.13A.8.8 0 0 1 12.2 13Z" />
            </svg>
          </button>
        </div>
        <AuthForm />
      </div>
    </div>
  );
}
