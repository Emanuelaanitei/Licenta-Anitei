import { useState } from 'react';

interface LoginProps {
  onLogin: (token: string) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const formData = new URLSearchParams();
      formData.append('username', username);
      formData.append('password', password);

      const response = await fetch('http://localhost:8000/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      });

      if (!response.ok) {
        setError('Username sau parolă greșite');
        setLoading(false);
        return;
      }

      const data = await response.json();
      localStorage.setItem('auth_token', data.access_token);
      onLogin(data.access_token);
    } catch {
      setError('Nu s-a putut conecta la server');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lg-page">
      <aside className="lg-brand">
        <div className="lg-logo">
          <div className="lg-mark">
            <svg viewBox="0 0 24 24" fill="none" stroke="#06231a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12h3l2-5 3 10 2.5-7 1.5 2H21" />
            </svg>
          </div>
          <div className="lg-name">VitalMonitor</div>
        </div>

        <div className="lg-brand-copy">
          <h1>Parametri <em>fiziologici</em>, în timp real.</h1>
          <p>Sistem portabil pentru evaluarea și monitorizarea continuă a semnelor vitale.</p>
        </div>

        <div className="lg-ecg" aria-hidden="true">
          <svg viewBox="0 0 600 56" preserveAspectRatio="none">
            <path d="M0,28 L120,28 L150,28 L165,10 L180,46 L200,28 L320,28 L345,28 L360,6 L378,50 L396,28 L520,28 L600,28" />
            <circle className="lg-dot" cx="378" cy="50" r="4" />
          </svg>
        </div>
      </aside>

      <main className="lg-form-wrap">
        <form className="lg-card" onSubmit={handleSubmit}>
          <div className="lg-eyebrow"><span></span> Sistem securizat</div>
          <h2>Bine ai revenit</h2>
          <p className="lg-sub">Autentifică-te pentru a accesa panoul de monitorizare.</p>

          <div className="lg-field">
            <label htmlFor="user">Utilizator</label>
            <div className="lg-input">
              <div className="lg-ic">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
                </svg>
              </div>
              <input
                id="user"
                type="text"
                placeholder="admin"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
              />
            </div>
          </div>

          <div className="lg-field">
            <label htmlFor="pass">Parolă</label>
            <div className="lg-input">
              <div className="lg-ic">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="10" width="16" height="11" rx="2.2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
              </div>
              <input
                id="pass"
                type={showPass ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="lg-toggle"
                aria-label={showPass ? 'Ascunde parola' : 'Afișează parola'}
                onClick={() => setShowPass((s) => !s)}
                style={showPass ? { color: '#1fae73' } : undefined}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>
          </div>

          {error && <div className="lg-error">{error}</div>}

          <button className="lg-btn" type="submit" disabled={loading}>
            {loading ? 'Se autentifică...' : 'Autentifică-te'}
          </button>

          <p className="lg-foot">Acces destinat <b>personalului autorizat</b>.</p>
        </form>
      </main>
    </div>
  );
}
