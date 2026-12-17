import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export function AuthModal() {
  const { modal, closeAuthModal, setModalMode, login, register, notifyModalSuccess } = useAuth();
  const { showToast } = useToast();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const usernameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const isRegister = modal.mode === "register";

  useEffect(() => {
    if (!modal.open) return;
    setPassword("");
    setError("");
    const timer = window.setTimeout(() => {
      if (modal.mode === "register") {
        usernameInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [modal.open, modal.mode]);

  useEffect(() => {
    if (!modal.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthModal();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [modal.open, closeAuthModal]);

  if (!modal.open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    const trimmedUsername = username.trim();

    if (isRegister && !trimmedUsername) {
      setError("Please choose a username.");
      usernameInputRef.current?.focus();
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      emailInputRef.current?.focus();
      return;
    }
    if (!password) {
      setError("Password cannot be blank.");
      passwordInputRef.current?.focus();
      return;
    }
    if (isRegister && password.length < 6) {
      setError("Use at least 6 characters for your password.");
      passwordInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const authenticatedUser = isRegister
        ? await register(trimmedEmail, trimmedUsername, password)
        : await login(trimmedEmail, password);

      showToast(
        isRegister
          ? `Welcome to RiffRecords, ${authenticatedUser.username}!`
          : `Signed in as ${authenticatedUser.username}.`,
        "success"
      );
      notifyModalSuccess(authenticatedUser);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Authentication failed.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storeAuthTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className="auth-modal">
        <div className="auth-modal-head">
          <h2 id="storeAuthTitle">{isRegister ? "Create Account" : "Sign In"}</h2>
          <button type="button" className="auth-close-btn" onClick={closeAuthModal}>
            Close
          </button>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab${!isRegister ? " is-active" : ""}`}
            onClick={() => {
              setModalMode("login");
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab${isRegister ? " is-active" : ""}`}
            onClick={() => {
              setModalMode("register");
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        <div className="auth-modal-body">
          {modal.reason && <p className="auth-reason">{modal.reason}</p>}

          {error && (
            <div className="store-alert is-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {isRegister && (
              <div className="auth-form-group">
                <label htmlFor="authUsernameInput">Username</label>
                <input
                  ref={usernameInputRef}
                  id="authUsernameInput"
                  type="text"
                  placeholder="e.g. vinyl_head"
                  maxLength={50}
                  autoComplete="nickname"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            )}

            <div className="auth-form-group">
              <label htmlFor="authEmailInput">Email</label>
              <input
                ref={emailInputRef}
                id="authEmailInput"
                type="email"
                placeholder="you@example.com"
                maxLength={100}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-form-group">
              <label htmlFor="authPasswordInput">Password</label>
              <input
                ref={passwordInputRef}
                id="authPasswordInput"
                type="password"
                placeholder="••••••••"
                maxLength={128}
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting
                ? isRegister
                  ? "Creating Account…"
                  : "Signing In…"
                : isRegister
                  ? "Create Account"
                  : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
