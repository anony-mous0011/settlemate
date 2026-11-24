"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ContentPage } from "@/components/layout/Navbar";
import { SUPPORT_EMAIL } from "@/lib/constants";

const TOPICS = ["General question", "Account or login help", "Report a listing or user", "Owner / broker support", "Privacy request"];

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(false);

  // No backend inbox yet: compose the message in the user's own email app.
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!name.trim() || !email.trim() || !message.trim()) {
      setError("Please fill in your name, email and message.");
      return;
    }
    const subject = `[SettleMate] ${topic}`;
    const body = `${message.trim()}\n\n— ${name.trim()} (${email.trim()})`;
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setOpened(true);
  };

  return (
    <ContentPage
      eyebrow="Contact"
      title="Get in touch"
      lead="Questions about your account, a listing, or how SettleMate works? Send us a message and we'll reply by email."
    >
      <div className="content-grid-2" style={{ alignItems: "start" }}>
        <form className="content-card content-form" onSubmit={handleSubmit} noValidate>
          {error && <div role="alert" style={{ color: "#b91c1c", fontSize: "0.875rem" }}>{error}</div>}
          {opened && (
            <div role="status" className="content-note">
              Your email app should have opened with the message ready to send. If it didn&rsquo;t, email us at{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
            </div>
          )}
          <label>
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
          </label>
          <label>
            Your email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </label>
          <label>
            Topic
            <select value={topic} onChange={(e) => setTopic(e.target.value)}>
              {TOPICS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Message
            <textarea rows={6} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} required />
          </label>
          <button type="submit" className="btn-primary" style={{ alignSelf: "flex-start" }}>
            Send message →
          </button>
          <p style={{ fontSize: "0.75rem", color: "var(--text-subtle)", margin: 0 }}>
            This opens your email app with the message filled in.
          </p>
        </form>

        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div className="content-card">
            <h2 className="content-h3">Email</h2>
            <p>
              <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--accent)", fontWeight: 600 }}>{SUPPORT_EMAIL}</a>
            </p>
          </div>
          <div className="content-card">
            <h2 className="content-h3">Reporting a problem?</h2>
            <p>
              If a listing or person seems suspicious, choose &ldquo;Report a listing or user&rdquo; and include their name
              or the listing title. Never send money before you&rsquo;ve visited a flat in person.
            </p>
          </div>
          <div className="content-card">
            <h2 className="content-h3">Quick links</h2>
            <p>
              <Link href="/matching">How matching works</Link> · <Link href="/list-property">List a property</Link> ·{" "}
              <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
            </p>
          </div>
        </div>
      </div>
    </ContentPage>
  );
}
