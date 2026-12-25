import type { ReactNode } from "react";

export function Nav({ onHow }: { onHow: boolean }) {
  return (
    <nav className="nav" aria-label="Main">
      <a href="#map" className="brand">
        <span className="mark" aria-hidden="true" />
        Six Degrees
      </a>
      <div className="nav-links">
        <a href="#map" aria-current={onHow ? undefined : "page"}>
          Explorer
        </a>
        <a href="#how-it-works" aria-current={onHow ? "page" : undefined}>
          How it works
        </a>
      </div>
      <a href={onHow ? "#map" : "#search"} className="btn btn-light">
        {onHow ? "Open the map" : "Trace a path"}
      </a>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Six Degrees of Scientific Discovery</span>
      <span>Every link is a statement from Wikidata, shared under CC0.</span>
    </footer>
  );
}

export function Page({ onHow, children }: { onHow: boolean; children: ReactNode }) {
  return (
    <div className="site">
      <Nav onHow={onHow} />
      {children}
      <Footer />
    </div>
  );
}

// Generated once: a fan of curves, drawn behind the hero like a signal sweeping outward.
const curves = Array.from({ length: 26 }, (_, i) => {
  const t = i / 25;
  const lift = 90 + t * 120;
  const sag = 300 - t * 70;
  return `M-20 ${520 - t * 40} C 260 ${sag}, 620 ${lift + 260}, 1060 ${lift} S 1500 ${60 + t * 80}, 1700 ${-20 + t * 60}`;
});

export function HeroLines() {
  return (
    <svg
      className="hero-lines"
      viewBox="0 0 1600 560"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fade" x1="0" x2="1">
          <stop offset="0" stopColor="var(--path)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--path)" stopOpacity="0.7" />
          <stop offset="1" stopColor="var(--path)" stopOpacity="0.15" />
        </linearGradient>
      </defs>
      {curves.map((d) => (
        <path key={d} d={d} fill="none" stroke="url(#fade)" strokeWidth="1" />
      ))}
    </svg>
  );
}
