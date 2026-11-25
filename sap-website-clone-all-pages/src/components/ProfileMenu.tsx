"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { accountInitials } from "@/lib/auth";

const ACCOUNT_LINKS = [
  { label: "Manage my account", href: "/account/manage" },
  { label: "Dashboard", href: "/dashboard" },
  { label: "E-mail preferences", href: "/dashboard/marketing-preferences" },
  { label: "Free trials", href: "/dashboard/trials" },
  { label: "Learning", href: "/dashboard/learnings" },
  { label: "Orders", href: "/orders" },
  { label: "Shopping cart", href: "/shopping-cart" },
  { label: "Inbox", href: "/inbox", badge: "8" },
];

const PRODUCT_LINKS = [
  { label: "SAP Ariba", href: "/product-login/ariba" },
  { label: "SAP Concur", href: "/product-login/concur" },
  { label: "SAP Fieldglass", href: "/product-login/fieldglass" },
  { label: "SAP SuccessFactors", href: "/product-login/successfactors" },
];

export default function ProfileMenu({ onClose }: { onClose: () => void }) {
  const { account, signOut } = useAuth();
  const router = useRouter();

  function signOutAndClose() {
    signOut();
    onClose();
    router.push("/");
  }

  return (
    <div className="profile-menu" role="menu" aria-label="Account and activity">
      <div className="profile-menu-user">
        <span className="profile-menu-avatar" aria-hidden="true">
          {accountInitials(account)}
        </span>
        <span>
          <strong>{account?.displayName || "Muzammil khaliq"}</strong>
          <small>{account?.email}</small>
        </span>
      </div>

      <div className="profile-menu-section">
        {ACCOUNT_LINKS.map((item) => (
          <Link
            key={item.label}
            className="profile-menu-link"
            href={item.href}
            role="menuitem"
            onClick={onClose}
          >
            <span>{item.label}</span>
            {item.badge && <span className="profile-menu-badge">{item.badge}</span>}
          </Link>
        ))}
      </div>

      <div className="profile-menu-section">
        <p className="profile-menu-heading">Product login</p>
        {PRODUCT_LINKS.map((item) => (
          <Link
            key={item.label}
            className="profile-menu-link"
            href={item.href}
            role="menuitem"
            onClick={onClose}
          >
            <span>{item.label}</span>
          </Link>
        ))}
      </div>

      <div className="profile-menu-section profile-menu-section-last">
        <button
          type="button"
          className="profile-menu-signout"
          role="menuitem"
          onClick={signOutAndClose}
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
