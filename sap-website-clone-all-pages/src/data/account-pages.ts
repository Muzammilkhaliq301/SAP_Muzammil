import type { Metadata } from "next";

export type AccountCard = {
  title: string;
  description: string;
  href: string;
  action?: string;
  badge?: string;
};

export type AccountSection = {
  title: string;
  description?: string;
  cards?: AccountCard[];
  rows?: { label: string; value: string }[];
  table?: { headers: string[]; rows: string[][] };
  messages?: { subject: string; from: string; date: string; unread?: boolean }[];
  preferences?: { label: string; description: string; defaultOn?: boolean }[];
};

export type AccountPageConfig = {
  eyebrow: string;
  title: string;
  subtitle: string;
  sections: AccountSection[];
  product?: { label: string; placeholder: string; help: string };
};

export const ACCOUNT_PAGES = {
  dashboard: {
    eyebrow: "My SAP",
    title: "Welcome back, {name}",
    subtitle:
      "Manage your SAP account, trials, learning, orders and product logins in one place.",
    sections: [
      {
        title: "Your account",
        description: "Keep your details and communication preferences up to date.",
        cards: [
          {
            title: "Account and activity",
            description: "Review your profile, sign-ins and recent SAP activity.",
            href: "/account",
            action: "Open",
          },
          {
            title: "Manage my E-mail preferences",
            description: "Choose which SAP news, events and updates you receive.",
            href: "/account/email-preferences",
            action: "Manage",
          },
        ],
      },
      {
        title: "Get started",
        cards: [
          {
            title: "trials",
            description: "Explore SAP software with free, no-commitment trials.",
            href: "/trials",
            action: "Explore",
          },
          {
            title: "Learning",
            description: "Build skills with guided courses, missions and tutorials.",
            href: "/learning",
            action: "Learn",
          },
          {
            title: "Orders",
            description: "Track your SAP Store orders and subscriptions.",
            href: "/orders",
            action: "View",
          },
          {
            title: "Shopping cart",
            description: "Pick up where you left off with saved items.",
            href: "/shopping-cart",
            action: "Open",
          },
          {
            title: "Inbox",
            description: "Messages and notifications from SAP.",
            href: "/inbox",
            action: "Open",
            badge: "8",
          },
        ],
      },
      {
        title: "Product login",
        description: "Jump straight into the SAP applications you use.",
        cards: [
          {
            title: "SAP Ariba",
            description: "Procurement and supplier collaboration.",
            href: "/product-login/ariba",
            action: "Log on",
          },
          {
            title: "SAP concur",
            description: "Travel and expense management.",
            href: "/product-login/concur",
            action: "Log on",
          },
          {
            title: "SAP Fieldglass",
            description: "Contingent workforce and services.",
            href: "/product-login/fieldglass",
            action: "Log on",
          },
          {
            title: "SAP SuccessFactors",
            description: "Human experience management.",
            href: "/product-login/successfactors",
            action: "Log on",
          },
        ],
      },
    ],
  },

  account: {
    eyebrow: "My account",
    title: "Account and activity",
    subtitle: "Your SAP Universal ID details and recent activity.",
    sections: [
      {
        title: "Profile details",
        rows: [
          { label: "Name", value: "{name}" },
          { label: "E-mail", value: "{email}" },
          { label: "Country/Region", value: "{country}" },
          { label: "Company", value: "{company}" },
          { label: "Department", value: "{department}" },
          { label: "Relationship to SAP", value: "{relationship}" },
          { label: "Phone", value: "{phone}" },
        ],
      },
      {
        title: "Recent activity",
        table: {
          headers: ["Activity", "Application", "When"],
          rows: [
            ["Signed in", "SAP.com", "Today"],
            ["Viewed learning recommendation", "SAP Learning", "Yesterday"],
            ["Started trial", "SAP BTP", "3 days ago"],
            ["Updated e-mail preferences", "SAP.com", "1 week ago"],
          ],
        },
      },
    ],
  },

  "email-preferences": {
    eyebrow: "My account",
    title: "Manage my E-mail preferences",
    subtitle: "Choose the SAP communications you want to receive.",
    sections: [
      {
        title: "News and updates",
        description: "Your choices are saved for this demo session.",
        preferences: [
          {
            label: "SAP product news",
            description: "Announcements, releases and product updates.",
            defaultOn: true,
          },
          {
            label: "Events and webinars",
            description: "Invitations to SAP events near you.",
            defaultOn: true,
          },
          {
            label: "Learning recommendations",
            description: "Courses and learning journeys picked for you.",
          },
          {
            label: "Trials and demos",
            description: "New trials, demos and premium content.",
            defaultOn: true,
          },
          {
            label: "Customer stories",
            description: "How other customers use SAP solutions.",
          },
        ],
      },
    ],
  },

  trials: {
    eyebrow: "Get started",
    title: "trials",
    subtitle: "Try SAP software for yourself, at no cost and with no commitment.",
    sections: [
      {
        title: "Popular trials",
        cards: [
          {
            title: "SAP S/4HANA Cloud",
            description: "Run a live enterprise resource planning system.",
            href: "/product-login/ariba",
            action: "Start trial",
          },
          {
            title: "SAP Business Technology Platform",
            description: "Build, integrate and extend with a trial account.",
            href: "/product-login/fieldglass",
            action: "Start trial",
          },
          {
            title: "SAP Analytics Cloud",
            description: "Explore planning and analytics in one solution.",
            href: "/product-login/successfactors",
            action: "Start trial",
          },
          {
            title: "SAP SuccessFactors",
            description: "Experience cloud HR and talent management.",
            href: "/product-login/successfactors",
            action: "Start trial",
          },
        ],
      },
    ],
  },

  learning: {
    eyebrow: "Get started",
    title: "Learning",
    subtitle: "Grow your SAP skills with free learning for every role.",
    sections: [
      {
        title: "Recommended for you",
        cards: [
          {
            title: "SAP Learning Journey",
            description: "A guided path from basics to certification.",
            href: "/learning",
            action: "Continue",
          },
          {
            title: "SAP Discovery Center missions",
            description: "Hands-on scenarios using trial environments.",
            href: "/trials",
            action: "Explore",
          },
          {
            title: "SAP Help Portal",
            description: "Product documentation and implementation guides.",
            href: "/account",
            action: "Open",
          },
          {
            title: "SAP TechEd sessions",
            description: "Discover the latest from SAP experts.",
            href: "/inbox",
            action: "Browse",
          },
        ],
      },
    ],
  },

  orders: {
    eyebrow: "My account",
    title: "Orders",
    subtitle: "Review your SAP Store orders and subscriptions.",
    sections: [
      {
        title: "Recent orders",
        table: {
          headers: ["Order", "Date", "Product", "Status", "Total"],
          rows: [
            ["SAP-104892", "12 Nov 2026", "SAP Analytics Cloud", "Completed", "$1,200"],
            ["SAP-104301", "28 Oct 2026", "SAP BTP trial credits", "Completed", "$0"],
            ["SAP-103776", "04 Oct 2026", "SAP Learning subscription", "Completed", "$450"],
          ],
        },
      },
    ],
  },

  "shopping-cart": {
    eyebrow: "My account",
    title: "Shopping cart",
    subtitle: "Items you have saved in your SAP Store cart.",
    sections: [
      {
        title: "Your items",
        table: {
          headers: ["Item", "Type", "Price"],
          rows: [
            ["SAP SuccessFactors Employee Central", "Subscription", "$980"],
            ["SAP Fiori design pack", "Download", "$120"],
          ],
        },
      },
    ],
  },

  inbox: {
    eyebrow: "My account",
    title: "Inbox",
    subtitle: "Messages and notifications from SAP.",
    sections: [
      {
        title: "8 messages",
        messages: [
          {
            subject: "Your SAP ID is ready",
            from: "SAP Universal ID",
            date: "Today",
            unread: true,
          },
          {
            subject: "Welcome to SAP MENA",
            from: "SAP",
            date: "Today",
            unread: true,
          },
          {
            subject: "New learning recommendations",
            from: "SAP Learning",
            date: "Yesterday",
            unread: true,
          },
          {
            subject: "Your trial is available",
            from: "SAP Business Technology Platform",
            date: "Yesterday",
            unread: true,
          },
          {
            subject: "SAP NOW AI Tour Riyadh",
            from: "SAP Events",
            date: "3 days ago",
            unread: true,
          },
          {
            subject: "Order confirmation",
            from: "SAP Store",
            date: "1 week ago",
            unread: true,
          },
          {
            subject: "E-mail preferences updated",
            from: "SAP.com",
            date: "1 week ago",
            unread: true,
          },
          {
            subject: "Your weekly SAP digest",
            from: "SAP",
            date: "2 weeks ago",
            unread: true,
          },
        ],
      },
    ],
  },

  ariba: {
    eyebrow: "Product login",
    title: "SAP Ariba",
    subtitle: "Sign in to your SAP Ariba procurement account.",
    sections: [],
    product: {
      label: "Company ID",
      placeholder: "Enter your company ID",
      help: "Use the Company ID from your SAP Ariba invitation e-mail.",
    },
  },

  concur: {
    eyebrow: "Product login",
    title: "SAP concur",
    subtitle: "Sign in to manage your travel and expenses.",
    sections: [],
    product: {
      label: "Company ID",
      placeholder: "Enter your company ID",
      help: "Your company ID is usually the same as your work e-mail domain.",
    },
  },

  fieldglass: {
    eyebrow: "Product login",
    title: "SAP Fieldglass",
    subtitle: "Sign in to your contingent workforce account.",
    sections: [],
    product: {
      label: "Company ID",
      placeholder: "Enter your company ID",
      help: "Enter the Company ID provided by your SAP Fieldglass administrator.",
    },
  },

  successfactors: {
    eyebrow: "Product login",
    title: "SAP SuccessFactors",
    subtitle: "Sign in to your human experience management account.",
    sections: [],
    product: {
      label: "Company ID",
      placeholder: "Enter your company ID",
      help: "Use the Company ID from your SAP SuccessFactors welcome e-mail.",
    },
  },
} satisfies Record<string, AccountPageConfig>;

export type AccountPageKey = keyof typeof ACCOUNT_PAGES;

export function getAccountPage(key: AccountPageKey): AccountPageConfig {
  return ACCOUNT_PAGES[key] as AccountPageConfig;
}

export function accountMetadata(key: AccountPageKey): Metadata {
  const page = getAccountPage(key);
  return {
    title: `${page.title.replace("{name}", "My account")} | SAP`,
    description: page.subtitle,
  };
}
