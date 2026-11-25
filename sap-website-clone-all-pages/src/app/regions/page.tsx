import type { Metadata } from "next";
import Link from "next/link";
import { REGIONS } from "@/data/regions";

export const metadata: Metadata = {
  title: "SAP Worldwide Sites | Local Private Clone",
  description:
    "Index of all captured SAP country and regional sites in this local replica.",
};

export default function RegionsPage() {
  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="eyebrow">Worldwide</div>
          <h1>SAP regional sites</h1>
          <p>
            Every country and regional SAP.com site captured for this local,
            private replica. Choose a market to open its localized homepage.
          </p>
        </div>
      </section>

      <section className="section section-soft">
        <div className="container">
          <div className="section-head">
            <h2>All regions</h2>
            <p className="text-muted">{REGIONS.length} localized sites</p>
          </div>
          <div className="grid grid-4">
            {REGIONS.map(([label, href, locale]) => (
              <Link className="card" key={href} href={href}>
                <h3>{label}</h3>
                <p>{locale}</p>
                <span className="btn-link">Open site →</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
