import type { ReactNode } from "react";
import { Link } from "./Link";

const repo = "https://github.com/MisbahAN/Six-Degrees-of-Scientific-Discovery";

export function Nav() {
  const onHow = location.pathname === "/how-it-works";
  return (
    <header className="nav">
      <div className="wrap">
        <Link to="/" className="brand">
          Six Degrees
        </Link>
        <nav aria-label="Main">
          <Link to="/how-it-works" current={onHow}>
            How it works
          </Link>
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
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Nav />
      {children}
      <Footer />
    </>
  );
}
