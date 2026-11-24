"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { UserRole, registerUser } from "@/lib/auth";
import "./signup.css";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleParam = (searchParams.get("role") as UserRole) || "relocator";

  const isRelocator = roleParam === "relocator";
  const isBroker = roleParam === "broker";
  const isOwner = roleParam === "owner";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [password, setPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!name.trim()) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!email.trim()) {
      setErrorMessage("Please enter your email address.");
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage("Please enter a password with at least 6 characters.");
      return;
    }
    if (!agreeTerms) {
      setErrorMessage("Please accept the Terms of Service to continue.");
      return;
    }

    setLoading(true);
    try {
      const result = await registerUser({
        name: isBroker && agencyName.trim() ? `${name.trim()} (${agencyName.trim()})` : name,
        email,
        password,
        role: roleParam,
        phone,
      });
      if (result.success) {
        if (isRelocator) {
          router.push("/onboarding");
        } else if (isBroker) {
          router.push("/broker/onboarding");
        } else if (isOwner) {
          router.push("/owner/dashboard");
        } else {
          router.push(result.redirectUrl || "/dashboard");
        }
      } else {
        setErrorMessage(result.error || "Could not create your account. Please try again.");
      }
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="signup-page">
      {/* Header */}
      <header className="signup-header">
        <div className="site-container">
          <div className="signup-header-inner">
            <Link href="/" className="signup-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="signup-logo-img"
                priority
              />
              <span className="signup-brand-name">
                Settle<span className="signup-brand-dot">·</span>Mate
              </span>
            </Link>
            <Link href="/login" className="signup-header-link">
              Already have an account? <strong>Log in</strong>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="signup-main">
        <div className="signup-card">
          <div className="signup-card-header">
            <span className="signup-eyebrow">
              {isBroker
                ? "Broker & Channel Partner Onboarding"
                : isOwner
                ? "Property Owner Onboarding"
                : "Relocator Onboarding"}
            </span>
            <h1 className="signup-title">
              {isBroker
                ? "Create your broker account"
                : isOwner
                ? "Create your owner account"
                : "Create your relocator account"}
            </h1>
            <p className="signup-subtitle">
              {isBroker
                ? "List curated properties, access pre-screened flatmate pairs, and connect with high-intent movers."
                : isOwner
                ? "List your property directly to budget-aligned relocators with zero brokerage."
                : "Find compatible flatmates, match lifestyles, and explore verified shared places."}
            </p>
          </div>

          {errorMessage && <div className="signup-error-alert">{errorMessage}</div>}

          <form onSubmit={handleSignup} className="signup-form">
            <div className="signup-field">
              <label htmlFor="signup-name" className="signup-field-label">
                Full name
              </label>
              <input
                id="signup-name"
                type="text"
                className="signup-input"
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
              />
            </div>

            <div className="signup-field">
              <label htmlFor="signup-email" className="signup-field-label">
                Email address
              </label>
              <input
                id="signup-email"
                type="email"
                className="signup-input"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div className="signup-field">
              <label htmlFor="signup-phone" className="signup-field-label">
                Mobile number{" "}
                <span className="signup-field-label-optional">(optional)</span>
              </label>
              <input
                id="signup-phone"
                type="tel"
                className="signup-input"
                placeholder="Enter phone number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
              />
            </div>

            {isBroker && (
              <div className="signup-field">
                <label htmlFor="signup-agency" className="signup-field-label">
                  Agency / Firm name{" "}
                  <span className="signup-field-label-optional">(optional)</span>
                </label>
                <input
                  id="signup-agency"
                  type="text"
                  className="signup-input"
                  placeholder="e.g. Metro Living Solutions / Independent Agent"
                  value={agencyName}
                  onChange={(e) => setAgencyName(e.target.value)}
                />
              </div>
            )}

            <div className="signup-field">
              <label htmlFor="signup-password" className="signup-field-label">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                className="signup-input"
                placeholder="Enter your password (min 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            <label className="signup-checkbox-row">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
              />
              <span>
                I agree to the{" "}
                <Link href="/terms" className="signup-link-inline">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="signup-link-inline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              className="signup-submit-btn"
              disabled={loading}
            >
              {loading ? "Creating account..." : "Create account →"}
            </button>
          </form>

          <div className="signup-card-footer">
            <p className="signup-footer-text">
              Already registered?{" "}
              <Link href="/login" className="signup-footer-link">
                Log in to your account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="signup-loading">Loading...</div>}>
      <SignupForm />
    </Suspense>
  );
}
