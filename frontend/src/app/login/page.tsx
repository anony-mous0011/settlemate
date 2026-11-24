"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { loginUser, getCurrentUser, getPostLoginUrl } from "@/lib/auth";
import "./login.css";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(
    searchParams.get("expired") ? "Your session has expired. Please log in again." : ""
  );

  // Already signed in with a valid session -> skip the login form.
  useEffect(() => {
    const session = getCurrentUser();
    if (session) router.replace(getPostLoginUrl(session));
  }, [router]);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!email.trim()) {
      setErrorMessage("Please enter your email address.");
      return;
    }
    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const result = await loginUser(email, password);
      if (result.success) {
        router.push(result.redirectUrl);
      } else {
        setErrorMessage(result.error || "Invalid email or password.");
      }
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotSubmitted(true);
  };

  return (
    <div className="login-page">
      {/* Header */}
      <header className="login-header">
        <div className="site-container">
          <div className="login-header-inner">
            <Link href="/" className="login-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="login-logo-img"
                priority
              />
              <span className="login-brand-name">
                Settle<span className="login-brand-dot">·</span>Mate
              </span>
            </Link>
            <Link href="/get-started" className="login-header-link">
              Don&rsquo;t have an account? <strong>Get started</strong>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="login-main">
        <div className="login-card">
          <div className="login-card-header">
            <h1 className="login-title">Welcome back</h1>
            <p className="login-subtitle">
              Sign in to manage your moves, flatmates, or property listings.
            </p>
          </div>

          {errorMessage && <div className="login-error-alert">{errorMessage}</div>}

          <form onSubmit={handleLogin} className="login-form">
            <div className="login-field">
              <label htmlFor="login-email" className="login-field-label">
                Email address
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                className="login-input"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="login-field">
              <div className="login-field-row">
                <label htmlFor="login-password" className="login-field-label">
                  Password
                </label>
                <button
                  type="button"
                  className="login-forgot-btn"
                  onClick={() => {
                    setForgotEmail(email);
                    setForgotSubmitted(false);
                    setForgotModalOpen(true);
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="login-password"
                name="password"
                type="password"
                className="login-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              className="login-submit-btn"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Log in"}
            </button>
          </form>

          <div className="login-card-footer">
            <p className="login-footer-text">
              Don&rsquo;t have an account?{" "}
              <Link href="/get-started" className="login-footer-link">
                Create account
              </Link>
            </p>
          </div>
        </div>
      </main>

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
        <div className="modal-backdrop" onClick={() => setForgotModalOpen(false)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 className="modal-title">Reset your password</h3>
              <button
                className="modal-close-btn"
                onClick={() => setForgotModalOpen(false)}
              >
                ✕
              </button>
            </div>

            {!forgotSubmitted ? (
              <form onSubmit={handleForgotSubmit} className="login-form">
                <p className="modal-desc">
                  Enter your email address and we&rsquo;ll send you instructions to reset your password.
                </p>
                <input
                  type="email"
                  className="login-input"
                  placeholder="Enter your email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  required
                />
                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setForgotModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="login-submit-btn" style={{ flex: 1, marginTop: 0 }}>
                    Send Link
                  </button>
                </div>
              </form>
            ) : (
              <div>
                <p className="modal-desc">
                  If an account exists for <strong>{forgotEmail}</strong>, instructions to reset your password have been sent.
                </p>
                <button
                  type="button"
                  className="login-submit-btn"
                  onClick={() => setForgotModalOpen(false)}
                >
                  Back to Log in
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="login-loading">Loading...</div>}>
      <LoginForm />
    </Suspense>
  );
}
