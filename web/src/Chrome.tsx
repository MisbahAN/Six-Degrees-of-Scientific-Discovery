import type { ReactNode } from "react";

const repo = "https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery";

export function Nav() {
  return (
    <header className="nav">
      <div className="wrap">
        <a href="/" className="brand">
          Six Degrees
        </a>
        <nav aria-label="Main">
          <a href="#how-it-works">How it works</a>
          <a href={repo}>GitHub</a>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <span>Six Degrees of Scientific Discovery</span>
        <span>Every link is a statement from Wikidata, shared under CC0.</span>
      </div>
    </footer>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <>
      <Nav />
      {children}
      <Footer />
    </>
  );
}
