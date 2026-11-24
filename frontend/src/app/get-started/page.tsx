"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import "./get-started.css";

function GetStartedContent() {
  const searchParams = useSearchParams();
  const step = searchParams.get("step");
  const side = searchParams.get("side");
  const isProviderStep = step === "provider" || side === "place";

  return (
    <div className="get-started-page">
      {/* Header */}
      <header className="get-started-header">
        <div className="site-container">
          <div className="get-started-header-inner">
            <Link href="/" className="get-started-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="get-started-logo-img"
                priority
              />
              <span className="get-started-brand-name">
                Settle<span className="get-started-brand-dot">·</span>Mate
              </span>
            </Link>
            <Link href="/login" className="get-started-header-link">
              Already have an account? <strong>Log in</strong>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="get-started-main">
        <div className="site-container">
          {isProviderStep ? (
            /* STEP 2: Provider Sub-Selection (Owner vs Broker) */
            <>
              <div className="get-started-intro">
                <Link href="/get-started" className="get-started-back-link">
                  &larr; Back to Role Selection
                </Link>
                <span className="get-started-eyebrow">Housing Providers &middot; Step 2</span>
                <h1 className="get-started-title">How would you like to list on SettleMate?</h1>
                <p className="get-started-subtitle">
                  Choose whether you are listing your personal property as an individual owner, or managing verified inventory as a licensed real estate broker.
                </p>
              </div>

              <div className="get-started-grid">
                {/* 1. Individual Property Owner Card */}
                <div className="role-card provider-card is-active">
                  <div className="role-card-top">
                    <span className="role-badge owner-badge">Zero Brokerage &bull; Direct Owner</span>
                    <div className="role-icon" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                        <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                        <polyline points="9 22 9 12 15 12 15 22" />
                      </svg>
                    </div>
                  </div>

                  <h2 className="role-title">I am an Individual Owner</h2>
                  <p className="role-desc">
                    You own a 1BHK, 2BHK flat, builder floor, or spare room and want to rent directly to verified, respectful student and working professional relocators.
                  </p>

                  <div className="role-perks">
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>100% Zero Brokerage</strong> &mdash; Connect directly with tenants with no commission</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>Lifestyle & Habit Filter</strong> &mdash; Screen for quiet study rhythms and vegetarian kitchens</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>High-Intent Relocators</strong> &mdash; Reach movers with confirmed move-in timelines</span>
                    </div>
                  </div>

                  <div className="role-actions">
                    <Link href="/signup?role=owner" className="role-btn-primary">
                      Continue as Property Owner &rarr;
                    </Link>
                  </div>
                </div>

                {/* 2. Real Estate Broker / Channel Partner Card */}
                <div className="role-card provider-card">
                  <div className="role-card-top">
                    <span className="role-badge broker-badge">Licensed Agency &bull; Channel Partner</span>
                    <div className="role-icon" aria-hidden="true">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                        <path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
                      </svg>
                    </div>
                  </div>

                  <h2 className="role-title">I am a Real Estate Broker</h2>
                  <p className="role-desc">
                    You are a licensed agent, broker, or property management firm with curated residential inventory across high-demand corridors like Old Rajinder Nagar and Gurugram.
                  </p>

                  <div className="role-perks">
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>Paired Relocator Demand</strong> &mdash; Match connected flatmate pairs ready to rent 2BHK/3BHKs</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>Multi-Listing Management</strong> &mdash; List multiple properties across target corridors</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span><strong>Mutual Consent Introductions</strong> &mdash; Professional tenant pipeline with clear budgets</span>
                    </div>
                  </div>

                  <div className="role-actions">
                    <Link href="/signup?role=broker" className="role-btn-primary">
                      Continue as Verified Broker &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* STEP 1: Main Role Selection (Relocator vs Housing Provider) */
            <>
              <div className="get-started-intro">
                <span className="get-started-eyebrow">Onboarding</span>
                <h1 className="get-started-title">What brings you to SettleMate?</h1>
                <p className="get-started-subtitle">
                  Choose your path so we can tailor the matching and verification experience to your move.
                </p>
              </div>

              <div className="get-started-grid">
                {/* Relocator Card */}
                <div className="role-card is-active">
                  <div className="role-card-top">
                    <span className="role-badge">Moving Soon</span>
                    <div className="role-icon" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                        <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
                        <circle cx="9" cy="7" r="4" />
                        <path d="M22 21v-2a4 4 0 00-3-3.87" />
                        <path d="M16 3.13a4 4 0 010 7.75" />
                      </svg>
                    </div>
                  </div>

                  <h2 className="role-title">I&rsquo;m moving to a new city</h2>
                  <p className="role-desc">
                    Find compatible flatmates heading to the same corridor, split rent, and connect safely with zero brokerage.
                  </p>

                  <div className="role-perks">
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Logistics-first corridor and move-in timeline matching</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Lifestyle and daily habit compatibility ranking</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Mutual consent chat protection</span>
                    </div>
                  </div>

                  <div className="role-actions">
                    <Link href="/signup?role=relocator" className="role-btn-primary">
                      Continue as Relocator &rarr;
                    </Link>
                  </div>
                </div>

                {/* Place / Space Card (Owner & Broker gateway) */}
                <div className="role-card">
                  <div className="role-card-top">
                    <span className="role-badge">Housing Providers</span>
                    <div className="role-icon" aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                        <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                        <polyline points="9 22 9 12 15 12 15 22" />
                      </svg>
                    </div>
                  </div>

                  <h2 className="role-title">I have a place to offer</h2>
                  <p className="role-desc">
                    List a spare room, PG, flat, or managed property to connect directly with pre-screened, budget-aligned movers.
                  </p>

                  <div className="role-perks">
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Direct reach to relocators actively planning moves</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Supports both individual owners and verified brokers</span>
                    </div>
                    <div className="role-perk-item">
                      <span className="role-perk-dot" />
                      <span>Clear move-in dates, budget splits, and verified profiles</span>
                    </div>
                  </div>

                  <div className="role-actions">
                    <Link href="/get-started?step=provider" className="role-btn-primary">
                      Continue as Property Provider &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function GetStartedPage() {
  return (
    <Suspense fallback={<div className="get-started-loading">Loading...</div>}>
      <GetStartedContent />
    </Suspense>
  );
}
