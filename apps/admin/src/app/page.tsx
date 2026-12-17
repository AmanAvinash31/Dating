export default function HomePage() {
  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">D</span><span>Dating <small>OPERATIONS</small></span></div>
        <nav aria-label="Primary navigation">
          <a className="active" href="/">Overview</a>
          <a href="#safety">Safety queue</a>
          <a href="#members">Members</a>
          <a href="#trust">Trust signals</a>
          <a href="#settings">Settings</a>
        </nav>
        <p className="side-note">Restricted access · Staff accounts only</p>
      </aside>
      <section className="content">
        <header className="topbar"><span>PLATFORM CONTROL</span><span className="environment">FOUNDATION PREVIEW</span></header>
        <div className="intro">
          <p className="eyebrow">OPERATIONS OVERVIEW</p>
          <h1>Good decisions start with trust.</h1>
          <p className="subhead">The operations workspace is being established for member safety, moderation quality, and platform health.</p>
        </div>
        <div className="notice"><strong>Not connected to production data.</strong><span>Live member records and moderation actions will remain unavailable until authentication, RBAC, audit logging, and API authorization are implemented and reviewed.</span></div>
        <div className="section-heading"><div><p className="eyebrow">WORKSPACE</p><h2>Core operational areas</h2></div><span className="muted">Phase 0 · Setup</span></div>
        <div className="cards">
          <article><span className="card-index">01</span><h3>Member safety</h3><p>Reports, blocks, urgent escalation, and case history.</p><span className="status">Planned</span></article>
          <article><span className="card-index">02</span><h3>Moderation review</h3><p>Human review, evidence handling, appeals, and decisions.</p><span className="status">Planned</span></article>
          <article><span className="card-index">03</span><h3>Platform health</h3><p>Service availability, queues, delivery, and incident signals.</p><span className="status">Planned</span></article>
        </div>
        <footer>Dating Platform · Internal operations foundation</footer>
      </section>
    </main>
  );
}
