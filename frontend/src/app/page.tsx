"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import "./page.css";
import { DELHI_CORRIDORS, LOCALITY_DATA } from "@/lib/localities";

const FAQ_ITEMS = [
  {
    question: "How does matching work?",
    answer:
      "Logistics match first: your target corridor, timeline, and budget must align. Then lifestyle habits rank compatibility.",
  },
  {
    question: "Is my phone number public?",
    answer:
      "Never. In-app requests protect your privacy. You only exchange contact details after mutually accepting a connection.",
  },
  {
    question: "Is SettleMate free?",
    answer:
      "Yes. Finding roommates, browsing listings, and sending connection requests is completely free.",
  },
  {
    question: "Can I list an available room?",
    answer:
      "Yes. If you have a flat and need a flatmate, list your room and connect directly with relocators.",
  },
  {
    question: "Can property owners list flats?",
    answer:
      "Yes. Owners can list properties directly to pre-screened, budget-matched tenant pairs with zero brokerage.",
  },
];

export default function LandingPage() {
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [destinationCity, setDestinationCity] = useState("Delhi NCR");
  const [selectedArea, setSelectedArea] = useState("");
  const [moveMonth, setMoveMonth] = useState("December 2026");
  const [activeLocality, setActiveLocality] = useState("Old Rajinder Nagar");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const currentLocality = LOCALITY_DATA[activeLocality];

  const handleMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({
      role: "relocator",
      city: destinationCity.trim() || "Delhi NCR",
      ...(selectedArea.trim() ? { area: selectedArea.trim() } : {}),
      month: moveMonth.trim() || "December 2026",
    });
    router.push(`/signup?${params.toString()}`);
  };

  return (
    <div className="page-wrapper">
      {/* Navigation */}
      <header className="site-header" role="banner">
        <div className="site-container">
          <div className="header-inner">
            <Link href="/" className="header-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="brand-logo-img"
                priority
              />
              <span className="brand-name">
                Settle<span className="brand-dot">·</span>Mate
              </span>
            </Link>

            <nav className="header-nav" aria-label="Main navigation">
              <a href="#matching" className="header-nav-link">
                Matching
              </a>
              <a href="#how-it-works" className="header-nav-link">
                How It Works
              </a>
              <a href="#localities" className="header-nav-link">
                Localities
              </a>
              <a href="#for-owners" className="header-nav-link">
                For Owners
              </a>
              <a href="#consent" className="header-nav-link">
                Safety
              </a>
              <a href="#faq" className="header-nav-link">
                FAQ
              </a>
            </nav>

            <div className="header-actions">
              <Link href="/login" className="header-login-link">
                Log in
              </Link>
              <Link href="/get-started" className="btn-primary">
                Get started
              </Link>
            </div>

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                {mobileMenuOpen ? (
                  <path d="M18 6L6 18M6 6l12 12" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="mobile-nav-panel">
              <a href="#matching" className="mobile-nav-link" onClick={() => setMobileMenuOpen(false)}>
                Matching
              </a>
              <a href="#localities" className="mobile-nav-link" onClick={() => setMobileMenuOpen(false)}>
                Localities
              </a>
              <a href="#for-owners" className="mobile-nav-link" onClick={() => setMobileMenuOpen(false)}>
                For Owners
              </a>
              <a href="#consent" className="mobile-nav-link" onClick={() => setMobileMenuOpen(false)}>
                Safety
              </a>
              <a href="#faq" className="mobile-nav-link" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
              <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }}>
                <Link href="/login" className="btn-secondary" style={{ flex: 1 }}>
                  Log in
                </Link>
                <Link href="/get-started" className="btn-primary" style={{ flex: 1 }}>
                  Get started
                </Link>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* 1. Hero Section (Compact & Proportional) */}
      <section className="hero-section" aria-label="Hero">
        <div className="site-container">
          <div className="hero-header">
            <h1 className="hero-heading">
              Find your people.
              <br />
              <span className="hero-highlight">Find your place.</span>
            </h1>
            <p className="hero-subtext">
              Location-first roommate matching and shared living in Delhi NCR.
            </p>
          </div>

          <div className="hero-grid">
            {/* Left Box: Compact Move Form */}
            <form className="hero-move-form" onSubmit={handleMoveSubmit}>
              <div className="hero-form-header">
                <span className="hero-form-title">Where are you moving?</span>
                <span className="hero-form-badge">Step 1 of your move</span>
              </div>

              <div className="hero-form-fields">
                <div className="hero-field">
                  <label htmlFor="hero-city-select" className="hero-field-label">
                    Destination City
                  </label>
                  <select
                    id="hero-city-select"
                    className="hero-select"
                    value={destinationCity}
                    onChange={(e) => setDestinationCity(e.target.value)}
                  >
                    <option value="Delhi NCR">Delhi NCR</option>
                    <option value="Bengaluru" disabled>
                      Bengaluru (Coming soon)
                    </option>
                    <option value="Mumbai" disabled>
                      Mumbai (Coming soon)
                    </option>
                  </select>
                </div>

                <div className="hero-field">
                  <label htmlFor="hero-month-select" className="hero-field-label">
                    Move-in Month
                  </label>
                  <select
                    id="hero-month-select"
                    className="hero-select"
                    value={moveMonth}
                    onChange={(e) => setMoveMonth(e.target.value)}
                  >
                    <option value="Immediate (within 1–2 weeks)">Immediate (within 1–2 weeks)</option>
                    <option value="December 2026">December 2026</option>
                    <option value="January 2027">January 2027</option>
                    <option value="February 2027">February 2027</option>
                    <option value="Flexible / Within 60 days">Flexible / Within 60 days</option>
                  </select>
                </div>

                <div className="hero-field hero-field-full">
                  <label htmlFor="hero-area-input" className="hero-field-label">
                    Preferred Locality
                  </label>
                  <input
                    id="hero-area-input"
                    type="text"
                    className="hero-input"
                    placeholder="e.g. Old Rajinder Nagar, Gurugram Cyber City, Hauz Khas"
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                  />
                </div>
              </div>

              <div className="hero-form-submit-row">
                <button type="submit" className="public-hero-btn-primary">
                  Get started &rarr;
                </button>
                <div className="hero-owner-link-wrapper">
                  Have a place to offer?{" "}
                  <Link href="/get-started?side=place" className="public-hero-quiet-link">
                    I have a place &rarr;
                  </Link>
                </div>
              </div>
            </form>

            {/* Right Box: Product Interface Preview */}
            <div className="public-preview-shell" aria-label="Sample move match preview">
              <div className="preview-top-bar">
                <div className="preview-destination-pill">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M12 21s-7-4.5-7-10.5A7 7 0 0112 3a7 7 0 017 7.5C19 16.5 12 21 12 21z" />
                    <circle cx="12" cy="10.5" r="2.5" />
                  </svg>
                  <span>Delhi NCR · Old Rajinder Nagar</span>
                </div>
                <span className="preview-target-badge">December 2026</span>
              </div>

              <div className="preview-section-tag">
                <span>SAMPLE</span>
                <span className="preview-tag-detail">Based on your move preferences</span>
              </div>

              <div className="preview-cards-row">
                {/* Person Card */}
                <div className="preview-person-row">
                  <div className="preview-person-left">
                    <div className="preview-person-avatar">AR</div>
                    <div>
                      <div className="preview-person-name">Aditi R., 23</div>
                      <div className="preview-person-detail">UPSC preparation · ₹12,000–15,000 / mo</div>
                    </div>
                  </div>
                  <span className="preview-compat-chip">Lifestyle compatible</span>
                </div>

                {/* Property Card */}
                <div className="preview-property-row">
                  <div className="preview-property-thumb">
                    <Image
                      src="/flats/old-rajinder-nagar.jpg"
                      alt="2BHK apartment in Old Rajinder Nagar"
                      width={220}
                      height={147}
                      className="preview-property-img"
                      priority
                    />
                  </div>
                  <div className="preview-property-info">
                    <div className="preview-property-title">2BHK · Old Rajinder Nagar</div>
                    <div className="preview-property-meta">₹16,000 / month total</div>
                    <div className="preview-split-badge">₹8,000 / person split</div>
                  </div>
                </div>
              </div>

              <div className="preview-footer-note">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0110 0v4" />
                </svg>
                <span>Connections unlock direct chat only after mutual consent.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Ultra-Minimal Matching Logic Section */}
      <section id="matching" className="landing-section" aria-label="Matching Logic and Workflow">
        <div className="site-container">
          <div className="section-header">
            <h2 className="section-title">Location first. Lifestyle second.</h2>
            <p className="section-subtext">
              Logistics narrow the pool. Lifestyle determines compatibility.
            </p>
          </div>

          <div className="matching-tiers-columns">
            {/* Column 1: Logistics */}
            <div className="matching-tier-col">
              <div className="tier-col-header">
                <span className="tier-col-title">01 / Logistics</span>
                <span className="tier-col-badge">First priority</span>
              </div>

              <div className="tier-table-plain">
                <div className="tier-row-plain">
                  <span className="tier-field-label">Locality</span>
                  <span className="tier-field-val">Same neighborhood or daily commute</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Timeline</span>
                  <span className="tier-field-val">Overlapping move-in month</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Budget</span>
                  <span className="tier-field-val">Matching rent &amp; deposit split</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Format</span>
                  <span className="tier-field-val">2BHK or 3BHK shared flat</span>
                </div>
              </div>
            </div>

            {/* Column 2: Lifestyle */}
            <div className="matching-tier-col">
              <div className="tier-col-header">
                <span className="tier-col-title">02 / Lifestyle</span>
                <span className="tier-col-badge">Mutual harmony</span>
              </div>

              <div className="tier-table-plain">
                <div className="tier-row-plain">
                  <span className="tier-field-label">Food</span>
                  <span className="tier-field-val">Veg, non-veg, or flexible</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Schedule</span>
                  <span className="tier-field-val">Early riser or night owl</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Habits</span>
                  <span className="tier-field-val">Shared housekeeping standards</span>
                </div>
                <div className="tier-row-plain">
                  <span className="tier-field-label">Guests</span>
                  <span className="tier-field-val">Weekend visitor comfort</span>
                </div>
              </div>
            </div>
          </div>

          {/* Four Numbered Steps - How It Works Process */}
          <div id="how-it-works" className="matching-steps-container">
            <div className="steps-header">
              <h3 className="steps-title">How it works</h3>
              <p className="steps-subtext">The four-step process from search to move-in.</p>
            </div>

            <div className="matching-steps-row">
              <div className="step-item-plain">
                <span className="step-num-serif">01</span>
                <h4 className="step-title-plain">Set your move</h4>
                <p className="step-desc-plain">Choose locality, budget, and move date.</p>
              </div>
              <div className="step-item-plain">
                <span className="step-num-serif">02</span>
                <h4 className="step-title-plain">Match</h4>
                <p className="step-desc-plain">Find compatible movers heading to the same area.</p>
              </div>
              <div className="step-item-plain">
                <span className="step-num-serif">03</span>
                <h4 className="step-title-plain">Connect</h4>
                <p className="step-desc-plain">Chat unlocks only when both parties accept.</p>
              </div>
              <div className="step-item-plain">
                <span className="step-num-serif">04</span>
                <h4 className="step-title-plain">Settle in</h4>
                <p className="step-desc-plain">Tour places together and split the lease.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Localities Section (Side by Side: Text on Left, Smaller Photo on Right) */}
      <section id="localities" className="landing-section" aria-label="Locality Insights">
        <div className="site-container">
          <div className="section-header">
            <h2 className="section-title">Popular Delhi NCR areas</h2>
            <p className="section-subtext">Transit corridors and neighborhood profiles.</p>
          </div>

          {/* Plain text tabs with active underline */}
          <div className="locality-tabs-plain" role="tablist">
            {DELHI_CORRIDORS.map((corridor) => (
              <button
                key={corridor}
                type="button"
                className={`locality-tab-btn ${activeLocality === corridor ? "active" : ""}`}
                onClick={() => setActiveLocality(corridor)}
              >
                {corridor}
              </button>
            ))}
          </div>

          {currentLocality && (
            <div className="locality-split-grid">
              {/* Left Side: Information */}
              <div className="locality-info-side">
                <div className="locality-headline-row">
                  <h3 className="locality-plain-title">{currentLocality.name}</h3>
                  <span className="locality-plain-price">{currentLocality.rent}</span>
                </div>

                <div className="locality-details-list">
                  <div className="locality-detail-block">
                    <span className="locality-col-label">Transit</span>
                    <p className="locality-col-text">{currentLocality.transit}</p>
                  </div>
                  <div className="locality-detail-block">
                    <span className="locality-col-label">Living environment</span>
                    <p className="locality-col-text">{currentLocality.vibe}</p>
                  </div>
                  <div className="locality-detail-block">
                    <span className="locality-col-label">Key hubs</span>
                    <p className="locality-col-text">{currentLocality.hubs}</p>
                  </div>
                </div>
              </div>

              {/* Right Side: Smaller 3:2 Photo */}
              {currentLocality.photo && (
                <div className="locality-photo-side">
                  <div className="locality-photo-wrapper">
                    <Image
                      key={currentLocality.photo.src}
                      src={currentLocality.photo.src}
                      alt={currentLocality.photo.alt}
                      width={currentLocality.photo.width}
                      height={currentLocality.photo.height}
                      className="locality-photo"
                      loading="lazy"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 4. Owners Section with Listing Photo */}
      <section id="for-owners" className="landing-section" aria-label="For Owners">
        <div className="site-container">
          <div className="owners-card">
            <div className="owners-left">
              <span className="section-eyebrow">For Property Owners</span>
              <h2 className="section-title">Have a place to offer?</h2>
              <p className="owners-desc">
                Connect directly with relocators actively searching in your area. No spam calls.
              </p>
              <ul className="owners-checklist">
                <li className="owners-check-item">
                  <span className="check-dot">✓</span> Direct inquiries from budget-matched pairs
                </li>
                <li className="owners-check-item">
                  <span className="check-dot">✓</span> Clear move-in timelines
                </li>
                <li className="owners-check-item">
                  <span className="check-dot">✓</span> Zero hidden listing fees
                </li>
              </ul>
              <Link href="/signup?role=owner" className="owners-cta-btn">
                List your property &rarr;
              </Link>
            </div>

            <div className="owner-photo-wrapper">
              <Image
                src="/flats/owner-listing.jpg"
                alt="Furnished apartment available for rent to relocators"
                width={420}
                height={280}
                className="owner-listing-img"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Consent Section (Directly Above FAQ) */}
      <section id="consent" className="landing-section" aria-label="Mutual Consent and Privacy">
        <div className="site-container">
          <div className="section-header">
            <h2 className="section-title">Built around mutual consent</h2>
            <p className="section-subtext">Your personal contact information is never published.</p>
          </div>

          <div className="consent-row">
            <div className="consent-block-plain">
              <h3 className="consent-block-title">Private Details</h3>
              <p className="consent-block-desc">
                Phone numbers and exact addresses remain private until you mutually choose to share them.
              </p>
            </div>
            <div className="consent-block-plain">
              <h3 className="consent-block-title">Mutual Consent Chat</h3>
              <p className="consent-block-desc">
                Unsolicited messaging is disabled. Conversations unlock only when both individuals accept.
              </p>
            </div>
            <div className="consent-block-plain">
              <h3 className="consent-block-title">Transparent Terms</h3>
              <p className="consent-block-desc">
                Every listing displays exact rent, deposit terms, and split costs upfront with zero surprises.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FAQ Section */}
      <section id="faq" className="landing-section" aria-label="FAQ">
        <div className="site-container">
          <div className="section-header">
            <h2 className="section-title">Common questions</h2>
            <p className="section-subtext">Brief answers to key questions.</p>
          </div>

          <div className="faq-container-full">
            <div className="faq-list-hairline">
              {FAQ_ITEMS.map((item, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <div key={item.question} className="faq-row-hairline">
                    <button
                      type="button"
                      className="faq-question-btn"
                      onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                      aria-expanded={isOpen}
                    >
                      <span>{item.question}</span>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        className={`faq-chevron ${isOpen ? "open" : ""}`}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    {isOpen && <p className="faq-answer-hairline">{item.answer}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

    </div>
  );
}
