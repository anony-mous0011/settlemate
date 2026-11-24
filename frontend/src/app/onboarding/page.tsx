"use client";

import React, { useState, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { saveMovePreferences, MovePreferences } from "@/lib/auth";
import "./onboarding.css";

interface CorridorOption {
  name: string;
  desc: string;
  rent: string;
  image: string;
}

const CORRIDOR_ROWS: CorridorOption[] = [
  {
    name: "Old Rajinder Nagar",
    desc: "Coaching & academic study hub with central reading rooms",
    rent: "₹8k – 16k / mo",
    image: "/flats/old-rajinder-nagar.jpg",
  },
  {
    name: "Gurugram Cyber City",
    desc: "Corporate tech corridor near DLF CyberHub & Rapid Metro",
    rent: "₹14k – 28k / mo",
    image: "/flats/gurugram-cyber-city.jpg",
  },
  {
    name: "Hauz Khas",
    desc: "Creative village, South Delhi parks & university culture",
    rent: "₹12k – 22k / mo",
    image: "/flats/hauz-khas.jpg",
  },
  {
    name: "Noida Sector 62",
    desc: "IT institutional sectors, open expressways & colleges",
    rent: "₹7.5k – 14k / mo",
    image: "/flats/noida-sector-62.jpg",
  },
];

const MONTH_OPTIONS = [
  "Dec 2026",
  "Jan 2027",
  "Feb 2027",
  "Mar 2027",
  "Apr 2027",
  "Flexible",
];

interface HabitOption {
  id: string;
  label: string;
  desc: string;
}

const FOOD_HABITS: HabitOption[] = [
  { id: "veg", label: "Vegetarian", desc: "Pure vegetarian household, no meat or eggs in kitchen." },
  { id: "nonveg", label: "Non-vegetarian", desc: "Comfortable with cooking meat and eggs at home." },
  { id: "flexible", label: "Flexible", desc: "Open and comfortable with any food or kitchen culture." },
];

const SCHEDULE_HABITS: HabitOption[] = [
  { id: "early", label: "Early riser", desc: "Regular daytime schedule, quiet mornings and early sleep." },
  { id: "night", label: "Night owl", desc: "Late evening focus, late work shifts or late-night study." },
  { id: "hybrid", label: "Hybrid", desc: "Mixed remote hours and flexible sleep routines." },
];

const CLEANLINESS_HABITS: HabitOption[] = [
  { id: "strict", label: "Strict", desc: "Daily scheduled housekeeping, immediate dish washing." },
  { id: "weekly", label: "Shared weekly", desc: "Shared housekeeping routine or collective maid service." },
  { id: "casual", label: "Casual", desc: "Relaxed standards, tidy shared areas as convenient." },
];

const GUEST_HABITS: HabitOption[] = [
  { id: "welcome", label: "Guests welcome", desc: "Comfortable with weekend visitors and social friends." },
  { id: "quiet", label: "Quiet sanctuary", desc: "Prefer minimal or no overnight guests in flat." },
];

function getRoomTypeDesc(min: number, max: number): string {
  if (max <= 11000) return "Shared room or budget twin-sharing split";
  if (min <= 14000 && max <= 20000) return "Private room in 2BHK or 3BHK shared flat";
  if (min >= 16000) return "Master bedroom or premium ensuite room";
  return "Standard private room in shared accommodation";
}

function OnboardingContent() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Logistics
  const [city] = useState("Delhi NCR");
  const [corridor, setCorridor] = useState("Old Rajinder Nagar");
  const [customLocality, setCustomLocality] = useState("");
  const [minBudget, setMinBudget] = useState(12000);
  const [maxBudget, setMaxBudget] = useState(18000);
  const [moveMonth, setMoveMonth] = useState("Dec 2026");

  // Step 2: Lifestyle
  const [food, setFood] = useState("flexible");
  const [schedule, setSchedule] = useState("early");
  const [cleanliness, setCleanliness] = useState("weekly");
  const [guests, setGuests] = useState("welcome");

  // Submission state
  const [submitting, setSubmitting] = useState(false);

  const effectiveLocality = customLocality.trim() ? customLocality.trim() : corridor;
  const isStep1Valid = Boolean(city && effectiveLocality && minBudget && maxBudget);

  // Range Slider handlers
  const handleMinSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (val <= maxBudget - 1000) {
      setMinBudget(val);
    }
  };

  const handleMaxSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (val >= minBudget + 1000) {
      setMaxBudget(val);
    }
  };

  const minPercent = ((minBudget - 6000) / (30000 - 6000)) * 100;
  const maxPercent = ((maxBudget - 6000) / (30000 - 6000)) * 100;

  // Selected Lifestyle Labels
  const selectedFood = FOOD_HABITS.find((f) => f.id === food)!;
  const selectedSchedule = SCHEDULE_HABITS.find((s) => s.id === schedule)!;
  const selectedCleanliness = CLEANLINESS_HABITS.find((c) => c.id === cleanliness)!;
  const selectedGuests = GUEST_HABITS.find((g) => g.id === guests)!;

  const handleCompleteSetup = () => {
    if (submitting) return;
    setSubmitting(true);

    const budgetString = `₹${minBudget.toLocaleString()} – ${maxBudget.toLocaleString()} / mo`;
    const prefs: MovePreferences = {
      city,
      locality: effectiveLocality,
      budgetRange: budgetString,
      moveInMonth: moveMonth,
      foodPreference: selectedFood.label,
      schedulePreference: selectedSchedule.label,
      cleanlinessPreference: selectedCleanliness.label,
      guestPreference: selectedGuests.label,
    };

    saveMovePreferences(prefs);

    setTimeout(() => {
      router.push("/dashboard");
    }, 1200);
  };

  return (
    <div className="onboarding-page">
      {/* Header & 2px progress bar */}
      <header className="onboarding-header" role="banner">
        <div className="onboarding-container">
          <div className="onboarding-header-inner">
            <Link href="/" className="onboarding-brand" aria-label="SettleMate Home">
              <Image
                src="/logo -bg.png"
                alt="SettleMate Logo"
                width={32}
                height={24}
                className="onboarding-logo-img"
                priority
              />
              <span className="onboarding-brand-name">
                Settle<span className="onboarding-brand-dot">·</span>Mate
              </span>
            </Link>

            <span className="onboarding-step-indicator" aria-live="polite">
              {step} / 2
            </span>
          </div>
        </div>

        <div className="header-progress-track" aria-hidden="true">
          <div
            className="header-progress-fill"
            style={{ width: step === 1 ? "50%" : "100%" }}
          />
        </div>
      </header>

      {/* Main 2-Column Container */}
      <main className="onboarding-main">
        <div className="onboarding-container">
          <div className="onboarding-grid">
            {/* Left Column (Sticky ~40%) */}
            <aside className="onboarding-left-col">
              <div>
                <span className="onboarding-eyebrow">Step {step} of 2</span>
                <h1 className="onboarding-question">
                  {step === 1 ? "Where and when are you moving?" : "How do you like to live?"}
                </h1>
                <p className="onboarding-support-line">
                  {step === 1
                    ? "We match on these first."
                    : "These help rank people who already fit your move."}
                </p>
              </div>

              {/* Live Summary Box (Plain text lines with hairlines, no boxes) */}
              <div className="onboarding-summary" aria-live="polite">
                <span className="summary-heading">
                  {step === 1 ? "Your move" : "How you'll appear to others"}
                </span>

                <div className="summary-list">
                  {step === 1 ? (
                    <>
                      <div className="summary-row">
                        <span className="summary-label">City</span>
                        <span className="summary-value">{city}</span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Corridor</span>
                        <span className="summary-value">{effectiveLocality}</span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Budget</span>
                        <span className="summary-value">
                          ₹{minBudget.toLocaleString()} – {maxBudget.toLocaleString()}
                        </span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Timeline</span>
                        <span className="summary-value">{moveMonth}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="summary-row">
                        <span className="summary-label">Food</span>
                        <span className="summary-value">{selectedFood.label}</span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Schedule</span>
                        <span className="summary-value">{selectedSchedule.label}</span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Housekeeping</span>
                        <span className="summary-value">{selectedCleanliness.label}</span>
                      </div>
                      <div className="summary-row">
                        <span className="summary-label">Guests</span>
                        <span className="summary-value">{selectedGuests.label}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </aside>

            {/* Right Column (~60%) Inputs sit directly on ivory */}
            <section className="onboarding-right-col">
              {step === 1 ? (
                /* ================= STEP 1 ================= */
                <div key="step-1" className="step-animated" style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}>
                  {/* City */}
                  <div className="form-section-group">
                    <label htmlFor="city-input" className="group-title">
                      Destination City
                    </label>
                    <div className="hairline-input-wrap">
                      <input
                        id="city-input"
                        type="text"
                        className="hairline-input"
                        value={city}
                        readOnly
                        disabled
                        aria-label="Destination City"
                      />
                    </div>
                  </div>

                  {/* Target Corridor List Rows */}
                  <div className="form-section-group">
                    <div className="group-title-row">
                      <label className="group-title">Target Corridor</label>
                      <span className="group-subline">Select your primary area</span>
                    </div>

                    <div
                      className="corridor-rows-list"
                      role="radiogroup"
                      aria-label="Target Corridor"
                    >
                      {CORRIDOR_ROWS.map((c) => {
                        const isSelected = corridor === c.name && !customLocality;
                        return (
                          <button
                            key={c.name}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`corridor-row ${isSelected ? "selected" : ""}`}
                            onClick={() => {
                              setCorridor(c.name);
                              setCustomLocality("");
                            }}
                          >
                            <Image
                              src={c.image}
                              alt={c.name}
                              width={56}
                              height={40}
                              className="corridor-thumb"
                            />
                            <div className="corridor-info">
                              <span className="corridor-name">{c.name}</span>
                              <span className="corridor-desc">{c.desc}</span>
                            </div>
                            <span className="corridor-rent">{c.rent}</span>
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      className="custom-locality-field"
                      placeholder="Or enter a specific sector, colony or metro station..."
                      value={customLocality}
                      onChange={(e) => setCustomLocality(e.target.value)}
                      aria-label="Custom locality or colony"
                    />
                  </div>

                  {/* Budget Dual Range Slider */}
                  <div className="form-section-group">
                    <div className="budget-readout-wrap">
                      <label className="group-title">Monthly Rent Budget</label>
                      <div className="budget-readout-num">
                        ₹{minBudget.toLocaleString()} – {maxBudget.toLocaleString()} / month
                      </div>
                      <span className="budget-room-type">
                        {getRoomTypeDesc(minBudget, maxBudget)}
                      </span>
                    </div>

                    <div className="range-slider-container">
                      <div className="range-track-bg" />
                      <div
                        className="range-track-highlight"
                        style={{
                          left: `${minPercent}%`,
                          width: `${maxPercent - minPercent}%`,
                        }}
                      />
                      <input
                        type="range"
                        min={6000}
                        max={30000}
                        step={1000}
                        value={minBudget}
                        onChange={handleMinSliderChange}
                        className="range-slider-input"
                        aria-label="Minimum budget per month"
                      />
                      <input
                        type="range"
                        min={6000}
                        max={30000}
                        step={1000}
                        value={maxBudget}
                        onChange={handleMaxSliderChange}
                        className="range-slider-input"
                        aria-label="Maximum budget per month"
                      />

                      <div className="range-ticks-row" aria-hidden="true">
                        <span>₹6k</span>
                        <span>₹12k</span>
                        <span>₹18k</span>
                        <span>₹24k</span>
                        <span>₹30k</span>
                      </div>
                    </div>
                  </div>

                  {/* Move-in Month Horizontal Buttons */}
                  <div className="form-section-group">
                    <div className="group-title-row">
                      <label className="group-title">Move-in Month</label>
                      <span className="group-subline">Next 6 months</span>
                    </div>

                    <div
                      className="month-buttons-row"
                      role="radiogroup"
                      aria-label="Move-in month"
                    >
                      {MONTH_OPTIONS.map((m) => {
                        const isSelected = moveMonth === m;
                        return (
                          <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`month-btn ${isSelected ? "selected" : ""}`}
                            onClick={() => setMoveMonth(m)}
                          >
                            {m}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="onboarding-actions-row">
                    <button
                      type="button"
                      className="primary-navy-btn"
                      disabled={!isStep1Valid}
                      onClick={() => setStep(2)}
                    >
                      Continue to Lifestyle &rarr;
                    </button>
                  </div>
                </div>
              ) : (
                /* ================= STEP 2 ================= */
                <div key="step-2" className="step-animated" style={{ display: "flex", flexDirection: "column", gap: "2.25rem" }}>
                  {/* Food Preference */}
                  <div className="habit-row">
                    <div className="habit-question">Food preference</div>
                    <div className="habit-control-col">
                      <div className="segmented-control" role="radiogroup" aria-label="Food preference">
                        {FOOD_HABITS.map((opt) => {
                          const isSelected = food === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`segment-btn ${isSelected ? "selected" : ""}`}
                              onClick={() => setFood(opt.id)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="selected-descriptor">{selectedFood.desc}</p>
                    </div>
                  </div>

                  {/* Sleep & Work Rhythm */}
                  <div className="habit-row">
                    <div className="habit-question">Sleep &amp; work rhythm</div>
                    <div className="habit-control-col">
                      <div className="segmented-control" role="radiogroup" aria-label="Sleep and work schedule">
                        {SCHEDULE_HABITS.map((opt) => {
                          const isSelected = schedule === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`segment-btn ${isSelected ? "selected" : ""}`}
                              onClick={() => setSchedule(opt.id)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="selected-descriptor">{selectedSchedule.desc}</p>
                    </div>
                  </div>

                  {/* Housekeeping */}
                  <div className="habit-row">
                    <div className="habit-question">Housekeeping</div>
                    <div className="habit-control-col">
                      <div className="segmented-control" role="radiogroup" aria-label="Housekeeping standards">
                        {CLEANLINESS_HABITS.map((opt) => {
                          const isSelected = cleanliness === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`segment-btn ${isSelected ? "selected" : ""}`}
                              onClick={() => setCleanliness(opt.id)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="selected-descriptor">{selectedCleanliness.desc}</p>
                    </div>
                  </div>

                  {/* Guests */}
                  <div className="habit-row">
                    <div className="habit-question">Guests &amp; gatherings</div>
                    <div className="habit-control-col">
                      <div className="segmented-control" role="radiogroup" aria-label="Guest and visitor policy">
                        {GUEST_HABITS.map((opt) => {
                          const isSelected = guests === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`segment-btn ${isSelected ? "selected" : ""}`}
                              onClick={() => setGuests(opt.id)}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="selected-descriptor">{selectedGuests.desc}</p>
                    </div>
                  </div>

                  {/* Action Row */}
                  <div className="onboarding-actions-row">
                    <button
                      type="button"
                      className="back-text-link"
                      onClick={() => setStep(1)}
                      disabled={submitting}
                    >
                      &larr; Back to Logistics
                    </button>

                    <button
                      type="button"
                      className="primary-navy-btn"
                      disabled={submitting}
                      onClick={handleCompleteSetup}
                    >
                      {submitting ? "Finding matches..." : "See my matches \u2192"}
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="onboarding-page" />}>
      <OnboardingContent />
    </Suspense>
  );
}
