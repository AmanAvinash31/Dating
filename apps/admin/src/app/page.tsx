'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';

type Report = {
  reportId: string;
  reporterName: string | null;
  reportedName: string | null;
  category: string;
  description: string | null;
  status: string;
  createdAt: string;
};

type RiskCase = {
  caseId: string;
  userId: string;
  status: string;
  riskScore: number;
  signalSummary: Record<string, number>;
  firstSeenAt: string;
  lastSeenAt: string;
};

type Photo = {
  photoId: string;
  userId: string;
  displayName: string;
  contentType: string;
  byteSize: number;
  createdAt: string;
  uploadedAt: string;
  previewUrl: string;
  previewExpiresInSeconds: number;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

async function apiRequest<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/v1${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.message ?? `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export default function HomePage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [riskCases, setRiskCases] = useState<RiskCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState('');
  const [busyReport, setBusyReport] = useState('');
  const [busyRisk, setBusyRisk] = useState('');
  const [riskNotes, setRiskNotes] = useState<Record<string, string>>({});
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const loadQueue = useCallback(async (accessToken: string) => {
    setLoading(true);
    setError('');
    try {
      const [photoResult, reportResult, riskResult] = await Promise.all([
        apiRequest<{ items: Photo[] }>('/admin/moderation/photos/pending', accessToken),
        apiRequest<{ items: Report[] }>('/admin/moderation/user-reports/open', accessToken),
        apiRequest<{ items: RiskCase[] }>('/admin/moderation/trust-risk/open', accessToken),
      ]);
      setPhotos(photoResult.items);
      setReports(reportResult.items);
      setRiskCases(riskResult.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load moderation queue');
      if (err instanceof Error && /unauthorized|forbidden|expired/i.test(err.message)) setToken('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) void loadQueue(token);
  }, [token, loadQueue]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`${API_BASE}/v1/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.message ?? 'Sign-in failed');
      setToken(payload.accessToken);
      setPassword('');
      setNotice('Signed in. Staff permissions are checked by the API on every moderation request.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  }

  async function review(photo: Photo, decision: 'approved' | 'rejected') {
    const reason = reasons[photo.photoId]?.trim() ?? '';
    if (decision === 'rejected' && !reason) {
      setError('Add a reason before rejecting a photo.');
      return;
    }
    setBusyPhoto(photo.photoId);
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/moderation/photos/review', token, {
        method: 'POST',
        body: JSON.stringify({ photoId: photo.photoId, decision, ...(reason ? { reason } : {}) }),
      });
      setPhotos((current) => current.filter((item) => item.photoId !== photo.photoId));
      setNotice(`Photo ${decision}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review action failed');
    } finally {
      setBusyPhoto('');
    }
  }

  async function reviewReport(report: Report, status: 'triage' | 'investigating' | 'actioned' | 'dismissed') {
    const resolutionNote = resolutionNotes[report.reportId]?.trim() ?? '';
    if ((status === 'actioned' || status === 'dismissed') && !resolutionNote) {
      setError('Add a resolution note before closing a safety report.');
      return;
    }
    setBusyReport(report.reportId);
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/moderation/user-reports/review', token, {
        method: 'POST',
        body: JSON.stringify({
          reportId: report.reportId,
          status,
          ...(resolutionNote ? { resolutionNote } : {}),
        }),
      });
      if (status === 'actioned' || status === 'dismissed') {
        setReports((current) => current.filter((item) => item.reportId !== report.reportId));
      } else {
        setReports((current) => current.map((item) => item.reportId === report.reportId ? { ...item, status } : item));
      }
      setNotice(`Safety report moved to ${status.replace('_', ' ')}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Safety report review failed');
    } finally {
      setBusyReport('');
    }
  }


  async function reviewRiskCase(item: RiskCase, action: 'investigating' | 'cleared' | 'actioned') {
    const note = riskNotes[item.caseId]?.trim() ?? '';
    if (!note) {
      setError('Add a staff review note before updating a risk case.');
      return;
    }
    setBusyRisk(item.caseId);
    setError('');
    setNotice('');
    try {
      await apiRequest('/admin/moderation/trust-risk/review', token, {
        method: 'POST',
        body: JSON.stringify({ caseId: item.caseId, action, note }),
      });
      if (action === 'investigating') {
        setRiskCases((current) => current.map((row) => row.caseId === item.caseId ? { ...row, status: action } : row));
      } else {
        setRiskCases((current) => current.filter((row) => row.caseId !== item.caseId));
      }
      setNotice(`Risk case marked ${action.replace('_', ' ')}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Risk case review failed');
    } finally {
      setBusyRisk('');
    }
  }

  async function signOut() {
    try {
      await fetch(`${API_BASE}/v1/auth/logout`, { method: 'POST', credentials: 'include' });
    } finally {
      setToken('');
      setPhotos([]);
      setReports([]);
      setRiskCases([]);
      setRiskNotes({});
      setResolutionNotes({});
      setReasons({});
      setNotice('Signed out.');
    }
  }

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">D</span><span>Dating <small>OPERATIONS</small></span></div>
        <nav aria-label="Primary navigation">
          <a className="active" href="/">Photo moderation</a>
          <a href="#queue">Review queue</a>
        </nav>
        <p className="side-note">Restricted staff workspace · API-enforced permissions</p>
      </aside>
      <section className="content">
        <header className="topbar">
          <span>TRUST &amp; SAFETY / OPERATIONS</span>
          <span className="environment">STAFF CONSOLE</span>
        </header>
        <div className="intro">
          <p className="eyebrow">MODERATION WORKSPACE</p>
          <h1>Review with care.<br />Keep the community safe.</h1>
          <p className="subhead">Uploaded profile photos remain private until an authorised moderator approves them. Every decision is recorded in the moderation audit trail.</p>
        </div>

        {!token ? (
          <section className="login-panel" aria-labelledby="login-title">
            <div><p className="eyebrow">STAFF ACCESS</p><h2 id="login-title">Sign in to continue</h2><p className="muted-copy">Use an active, email-verified staff account. Member accounts cannot access moderation actions.</p></div>
            <form onSubmit={signIn} className="login-form">
              <label>Email address<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
              <button className="primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in securely'}</button>
            </form>
          </section>
        ) : (
          <section id="queue">
            <div className="section-heading">
              <div><p className="eyebrow">HUMAN REVIEW</p><h2>Pending profile photos</h2></div>
              <div className="queue-actions"><span className="queue-count">{photos.length} awaiting review</span><button className="quiet" onClick={() => void loadQueue(token)} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh queue'}</button><button className="quiet" onClick={() => void signOut()}>Sign out</button></div>
            </div>
            {loading && photos.length === 0 ? <div className="empty-state">Loading the secure review queue…</div> : null}
            {!loading && photos.length === 0 ? <div className="empty-state"><strong>You're all caught up.</strong><span>No uploaded photos are waiting for review.</span></div> : null}
            <div className="review-grid">
              {photos.map((photo) => (
                <article className="review-card" key={photo.photoId}>
                  <div className="photo-frame"><img src={photo.previewUrl} alt={`Profile photo submitted by ${photo.displayName}`} /></div>
                  <div className="review-meta">
                    <div><h3>{photo.displayName || 'Member'}</h3><span>{new Date(photo.uploadedAt).toLocaleString()}</span></div>
                    <span className="file-tag">{photo.contentType} · {(photo.byteSize / 1024 / 1024).toFixed(1)} MB</span>
                  </div>
                  <label className="reason-field">Review note / rejection reason<textarea rows={2} maxLength={500} value={reasons[photo.photoId] ?? ''} onChange={(event) => setReasons((current) => ({ ...current, [photo.photoId]: event.target.value }))} placeholder="Required when rejecting" /></label>
                  <div className="decision-actions">
                    <button className="approve" disabled={busyPhoto === photo.photoId} onClick={() => void review(photo, 'approved')}>{busyPhoto === photo.photoId ? 'Saving…' : 'Approve photo'}</button>
                    <button className="reject" disabled={busyPhoto === photo.photoId || !(reasons[photo.photoId] ?? '').trim()} onClick={() => void review(photo, 'rejected')}>Reject</button>
                  </div>
                  <p className="expiry-note">Private preview expires after {photo.previewExpiresInSeconds}s.</p>
                </article>
              ))}
            </div>
            <div className="section-heading" style={{ marginTop: 48 }}>
              <div><p className="eyebrow">MEMBER SAFETY</p><h2>Open safety reports</h2></div>
              <span className="queue-count">{reports.length} open reports</span>
            </div>
            {reports.length === 0 ? (
              <div className="empty-state"><strong>No open reports.</strong><span>New member safety reports will appear here for staff review.</span></div>
            ) : (
              <div className="safety-report-list">
                {reports.map((report) => (
                  <article className="review-card" key={report.reportId}>
                    <div className="review-meta">
                      <div><h3>{report.category.replaceAll('_', ' ')}</h3><span>{new Date(report.createdAt).toLocaleString()}</span></div>
                      <span className="file-tag">{report.status}</span>
                    </div>
                    <p className="muted-copy">Reported member: <strong>{report.reportedName || 'Member'}</strong> · Submitted by {report.reporterName || 'Member'}</p>
                    {report.description ? <p>{report.description}</p> : null}
                    <label className="reason-field">Internal resolution note<textarea rows={2} maxLength={1000} value={resolutionNotes[report.reportId] ?? ''} onChange={(event) => setResolutionNotes((current) => ({ ...current, [report.reportId]: event.target.value }))} placeholder="Required to action or dismiss" /></label>
                    <div className="decision-actions">
                      <button className="quiet" disabled={busyReport === report.reportId} onClick={() => void reviewReport(report, 'triage')}>Triage</button>
                      <button className="quiet" disabled={busyReport === report.reportId} onClick={() => void reviewReport(report, 'investigating')}>Investigate</button>
                      <button className="approve" disabled={busyReport === report.reportId || !(resolutionNotes[report.reportId] ?? '').trim()} onClick={() => void reviewReport(report, 'actioned')}>Action</button>
                      <button className="reject" disabled={busyReport === report.reportId || !(resolutionNotes[report.reportId] ?? '').trim()} onClick={() => void reviewReport(report, 'dismissed')}>Dismiss</button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="section-heading" style={{ marginTop: 48 }}>
              <div><p className="eyebrow">AUTOMATED SIGNALS · HUMAN DECISIONS</p><h2>Behavioral risk review</h2></div>
              <span className="queue-count">{riskCases.length} open cases</span>
            </div>
            <p className="muted-copy">Heuristic signals identify unusual swipe volume and repetitive messaging. A score creates a review case only; it does not automatically suspend or permanently ban a member.</p>
            {riskCases.length === 0 ? (
              <div className="empty-state"><strong>No behavioral risk cases.</strong><span>New cases will appear when activity crosses the review thresholds.</span></div>
            ) : (
              <div className="safety-report-list">
                {riskCases.map((item) => (
                  <article className="review-card" key={item.caseId}>
                    <div className="review-meta">
                      <div><h3>Risk score {item.riskScore}/100</h3><span>Member ID: {item.userId}</span></div>
                      <span className="file-tag">{item.status}</span>
                    </div>
                    <p className="muted-copy">Signals: {Object.entries(item.signalSummary).map(([key, value]) => `${key.replaceAll('_', ' ')}: ${value}`).join(' · ')}</p>
                    <p className="muted-copy">Last observed: {new Date(item.lastSeenAt).toLocaleString()}</p>
                    <label className="reason-field">Staff review note<textarea rows={2} maxLength={1000} value={riskNotes[item.caseId] ?? ''} onChange={(event) => setRiskNotes((current) => ({ ...current, [item.caseId]: event.target.value }))} placeholder="Document evidence and decision" /></label>
                    <div className="decision-actions">
                      <button className="quiet" disabled={busyRisk === item.caseId} onClick={() => void reviewRiskCase(item, 'investigating')}>Investigate</button>
                      <button className="approve" disabled={busyRisk === item.caseId || !(riskNotes[item.caseId] ?? '').trim()} onClick={() => void reviewRiskCase(item, 'cleared')}>Clear case</button>
                      <button className="reject" disabled={busyRisk === item.caseId || !(riskNotes[item.caseId] ?? '').trim()} onClick={() => void reviewRiskCase(item, 'actioned')}>Record action</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
        {error ? <p className="feedback error" role="alert">{error}</p> : null}
        {notice ? <p className="feedback success" role="status">{notice}</p> : null}
        <footer>Dating Platform · Staff operations · Review decisions are audited</footer>
      </section>
    </main>
  );
}
