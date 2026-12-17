import { useEffect, useRef, useState, type FormEvent } from "react";
import { API_BASE_URL, STOREFRONT_URL } from "../api/endpoints";
import { useAdmin } from "../context/AdminContext";

export function LoginScreen() {
  const { login, loginAlert, setLoginAlert } = useAdmin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPassword("");
    emailRef.current?.focus();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoginAlert("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLoginAlert("Enter both admin email and password.");
      return;
    }

    setSubmitting(true);
    try {
      await login(trimmedEmail, password);
    } catch (err) {
      setLoginAlert(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="login-screen">
      <div className="login-card">
        <div className="login-header">
          <div className="brand">
            <span className="disc" aria-hidden="true" />
            <span>RIFFRECORDS</span>
            <span className="admin-tag">ADMIN</span>
          </div>
          <p className="eyebrow">Operations &amp; Catalog Console</p>
          <p>Sign in with your administrator account to manage orders, bands, and vinyl inventory.</p>
        </div>

        {loginAlert && (
          <div className="form-alert" role="alert">
            {loginAlert}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="loginEmail">Admin Email</label>
            <input
              ref={emailRef}
              id="loginEmail"
              className="form-control"
              type="email"
              autoComplete="username"
              placeholder="admin@riffrecords.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="loginPassword">Password</label>
            <input
              id="loginPassword"
              className="form-control"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-block"
            disabled={submitting}
          >
            {submitting ? "Signing in…" : "Sign In to Console"}
          </button>
        </form>

        <div className="login-footer">
          <span>API: {API_BASE_URL}</span>
          <a href={STOREFRONT_URL} target="_blank" rel="noopener noreferrer">
            Storefront ↗
          </a>
        </div>
      </div>
    </section>
  );
}
