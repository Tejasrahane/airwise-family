export function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href="#top" aria-label="AirWise Family home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" focusable="false">
              <path d="M5 12h13c4.5 0 4.5-6 0-6-2.1 0-3.2 1.2-3.5 2.4" />
              <path d="M5 17h19c4.2 0 4.2 6 0 6-2 0-3.1-1.1-3.5-2.3" />
              <path d="M5 22h8" />
            </svg>
          </span>
          <span className="brand-name">AirWise <span>Family</span></span>
        </a>

        <nav className="primary-nav" aria-label="Primary">
          <a href="#household">Household</a>
          <a href="#today-plan">Today’s plan</a>
        </nav>

        <p className="header-note">Winter air guide</p>
      </div>
    </header>
  );
}
