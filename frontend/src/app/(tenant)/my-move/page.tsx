"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  getCurrentUser,
  getMovePreferences,
  getUserDetailedProfile,
  getRegisteredMovers,
  UserSession,
  MovePreferences,
  DetailedUserProfile,
  RegisteredMover,
} from "@/lib/auth";
import {
  getConnectedMovers,
  syncConnectionsFromApi,
} from "@/lib/connections";
import "./my-move.css";

interface ChecklistItem {
  id: string;
  category: "flatmate" | "housing" | "logistics";
  title: string;
  description: string;
  isCompleted: boolean;
}

const DEFAULT_CHECKLIST: ChecklistItem[] = [
  {
    id: "task-1",
    category: "flatmate",
    title: "Connect with a compatible relocator in your corridor",
    description: "Exchange messages and confirm matching daily schedules, study hours, and noise tolerances.",
    isCompleted: true,
  },
  {
    id: "task-2",
    category: "flatmate",
    title: "Align on kitchen and dietary expectations",
    description: "Agree whether the flat will maintain a strict vegetarian kitchen or allow flexible cooking.",
    isCompleted: true,
  },
  {
    id: "task-3",
    category: "flatmate",
    title: "Decide on shared 2BHK/3BHK budget ceiling",
    description: "Ensure both flatmates are aligned on individual monthly contributions (e.g. ₹8,000 to ₹10,000 per person).",
    isCompleted: false,
  },
  {
    id: "task-4",
    category: "housing",
    title: "Shortlist direct owner flats with power backup & AC",
    description: "Explore verified listings in Old Rajinder Nagar near library reading rooms and metro.",
    isCompleted: true,
  },
  {
    id: "task-5",
    category: "housing",
    title: "Schedule joint in-person flat inspection with flatmate",
    description: "Visit together to check water pressure, natural sunlight, Wi-Fi connectivity, and room sizes.",
    isCompleted: false,
  },
  {
    id: "task-6",
    category: "housing",
    title: "Verify proximity to coaching institutes & metro station",
    description: "Ensure the commute to Karol Bagh / Rajinder Nagar Metro is under 10 minutes on foot.",
    isCompleted: false,
  },
  {
    id: "task-7",
    category: "logistics",
    title: "Review 11-month rental agreement draft",
    description: "Check lock-in period, 1-month notice clause, security deposit refund terms, and maintenance charges.",
    isCompleted: false,
  },
  {
    id: "task-8",
    category: "logistics",
    title: "Submit tenant police verification & ID documentation",
    description: "Provide Aadhaar copies, admission letters, or employment proof to society management.",
    isCompleted: false,
  },
  {
    id: "task-9",
    category: "logistics",
    title: "Book luggage transport & plan move-in day",
    description: "Coordinate delivery time with landlord to receive keys and complete society move-in gate pass.",
    isCompleted: false,
  },
];

export default function MyMovePage() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [prefs, setPrefs] = useState<MovePreferences | null>(null);
  const [profile, setProfile] = useState<DetailedUserProfile | null>(null);
  const [connectedPartners, setConnectedPartners] = useState<RegisteredMover[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(DEFAULT_CHECKLIST);
  const [filterCategory, setFilterCategory] = useState<"all" | "flatmate" | "housing" | "logistics">("all");
  const [customTaskTitle, setCustomTaskTitle] = useState("");

  // Cost Estimator state
  const [flatRent, setFlatRent] = useState(16000);
  const [numRoommates, setNumRoommates] = useState(2);
  const [depositMonths, setDepositMonths] = useState(1);
  const [estimatedUtilities, setEstimatedUtilities] = useState(1500);

  useEffect(() => {
    const currentUser = getCurrentUser();
    setUser(currentUser);
    const userPrefs = getMovePreferences();
    setPrefs(userPrefs);

    if (currentUser) {
      setProfile(getUserDetailedProfile(currentUser.id));
      syncConnectionsFromApi().then(() => {
        const conns = getConnectedMovers(currentUser.id);
        setConnectedPartners(conns);
      });

      // Load user-specific checklist from localStorage if exists
      const storageKey = `settlemate_move_checklist_${currentUser.id}`;
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setChecklist(parsed);
          }
        }
      } catch {
        // Fall back to default
      }
    }
  }, []);

  const saveChecklistState = (updated: ChecklistItem[]) => {
    setChecklist(updated);
    if (user && typeof window !== "undefined") {
      const storageKey = `settlemate_move_checklist_${user.id}`;
      localStorage.setItem(storageKey, JSON.stringify(updated));
    }
  };

  const toggleTask = (id: string) => {
    const updated = checklist.map((item) =>
      item.id === id ? { ...item, isCompleted: !item.isCompleted } : item
    );
    saveChecklistState(updated);
  };

  const handleAddCustomTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTaskTitle.trim()) return;

    const newItem: ChecklistItem = {
      id: `task-custom-${Date.now()}`,
      category: filterCategory === "all" ? "logistics" : filterCategory,
      title: customTaskTitle.trim(),
      description: "Custom personal task added by you.",
      isCompleted: false,
    };

    saveChecklistState([...checklist, newItem]);
    setCustomTaskTitle("");
  };

  const completedCount = checklist.filter((item) => item.isCompleted).length;
  const progressPercent = Math.round((completedCount / (checklist.length || 1)) * 100);

  const filteredChecklist =
    filterCategory === "all"
      ? checklist
      : checklist.filter((item) => item.category === filterCategory);

  // Split calculation
  const roommatesCount = Math.max(1, numRoommates);
  const rentShare = Math.round(flatRent / roommatesCount);
  const utilitiesShare = Math.round(estimatedUtilities / roommatesCount);
  const totalMonthlyShare = rentShare + utilitiesShare;
  const depositShare = Math.round((flatRent * depositMonths) / roommatesCount);

  const activePartner = connectedPartners.length > 0 ? connectedPartners[0] : null;

  return (
    <div className="mymove-container">
      {/* 1. Page Header & Blueprint Hero */}
      <section className="mymove-hero">
        <div className="mymove-hero-header">
          <div>
            <span className="mymove-eyebrow">Relocation Command Center</span>
            <h1 className="mymove-title">My Move Blueprint</h1>
            <p className="mymove-subtitle">
              Plan and coordinate your relocation to {prefs?.locality || "Old Rajinder Nagar"}, track milestones, and split living costs with flatmates.
            </p>
          </div>

          <div className="mymove-progress-badge">
            <div className="mymove-progress-num">{progressPercent}%</div>
            <div className="mymove-progress-meta">
              <span className="mymove-progress-label">Move Readiness</span>
              <span className="mymove-progress-sub">
                {completedCount} of {checklist.length} milestones complete
              </span>
            </div>
            <div className="mymove-progress-bar-wrap">
              <div
                className="mymove-progress-bar-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* 4 Key Relocation Vital Metric Cards */}
        <div className="mymove-vitals-grid">
          <div className="mymove-vital-card">
            <span className="mymove-vital-label">Target Corridor</span>
            <span className="mymove-vital-value">
              {prefs?.locality || "Old Rajinder Nagar"}
            </span>
            <span className="mymove-vital-hint">Delhi NCR</span>
          </div>

          <div className="mymove-vital-card">
            <span className="mymove-vital-label">Move-in Month</span>
            <span className="mymove-vital-value">
              {prefs?.moveInMonth || "Dec 2026"}
            </span>
            <span className="mymove-vital-hint">~3 weeks remaining</span>
          </div>

          <div className="mymove-vital-card">
            <span className="mymove-vital-label">Budget Range</span>
            <span className="mymove-vital-value">
              {prefs?.budgetRange || "₹12k–18k / mo"}
            </span>
            <span className="mymove-vital-hint">Per relocator</span>
          </div>

          <div className="mymove-vital-card">
            <span className="mymove-vital-label">Connected Flatmate</span>
            <span className="mymove-vital-value">
              {activePartner ? activePartner.name : "Finding Flatmates"}
            </span>
            <span className="mymove-vital-hint">
              {activePartner ? "Mutual Connection Active" : "1 pending request"}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Main Two-Column Layout */}
      <div className="mymove-content-grid">
        {/* Left Column: Move Pipeline & Interactive Checklist */}
        <div className="mymove-main-col">
          {/* Relocation Timeline Pipeline */}
          <section className="mymove-card">
            <h2 className="mymove-card-title">Relocation Pipeline</h2>
            <p className="mymove-card-desc">
              Your 4 structured steps from finding a flatmate to moving in.
            </p>

            <div className="mymove-pipeline-steps">
              <div className="mymove-pipeline-step completed">
                <div className="mymove-step-badge">1</div>
                <div className="mymove-step-content">
                  <div className="mymove-step-title">
                    Flatmate Alignment <span className="mymove-status-tag done">Complete</span>
                  </div>
                  <div className="mymove-step-desc">
                    Connected with {activePartner ? activePartner.name : "compatible flatmate"} for shared flat hunt.
                  </div>
                </div>
              </div>

              <div className="mymove-pipeline-step active">
                <div className="mymove-step-badge">2</div>
                <div className="mymove-step-content">
                  <div className="mymove-step-title">
                    Flat Shortlisting <span className="mymove-status-tag current">Active</span>
                  </div>
                  <div className="mymove-step-desc">
                    Filtering verified 2BHK/3BHK shared spaces in Old Rajinder Nagar.
                  </div>
                </div>
              </div>

              <div className="mymove-pipeline-step upcoming">
                <div className="mymove-step-badge">3</div>
                <div className="mymove-step-content">
                  <div className="mymove-step-title">
                    Joint Flat Visits <span className="mymove-status-tag upcoming">Next</span>
                  </div>
                  <div className="mymove-step-desc">
                    Coordinate visit times with landlord and your flatmate this weekend.
                  </div>
                </div>
              </div>

              <div className="mymove-pipeline-step upcoming">
                <div className="mymove-step-badge">4</div>
                <div className="mymove-step-content">
                  <div className="mymove-step-title">
                    Agreement & Move-in <span className="mymove-status-tag upcoming">Pending</span>
                  </div>
                  <div className="mymove-step-desc">
                    Review 11-month rent agreement, verify deposit terms, and receive keys.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive Checklist */}
          <section className="mymove-card">
            <div className="mymove-card-header-row">
              <div>
                <h2 className="mymove-card-title">Relocation Checklist</h2>
                <p className="mymove-card-desc">
                  Essential steps verified by successful relocators in your corridor.
                </p>
              </div>

              <span className="mymove-checklist-counter">
                {completedCount} / {checklist.length} Completed
              </span>
            </div>

            {/* Checklist Category Filter Tabs */}
            <div className="mymove-tabs-row" role="tablist">
              <button
                type="button"
                className={`mymove-tab-btn ${filterCategory === "all" ? "active" : ""}`}
                onClick={() => setFilterCategory("all")}
              >
                All Milestones ({checklist.length})
              </button>
              <button
                type="button"
                className={`mymove-tab-btn ${filterCategory === "flatmate" ? "active" : ""}`}
                onClick={() => setFilterCategory("flatmate")}
              >
                Roommate (3)
              </button>
              <button
                type="button"
                className={`mymove-tab-btn ${filterCategory === "housing" ? "active" : ""}`}
                onClick={() => setFilterCategory("housing")}
              >
                Flat Search (3)
              </button>
              <button
                type="button"
                className={`mymove-tab-btn ${filterCategory === "logistics" ? "active" : ""}`}
                onClick={() => setFilterCategory("logistics")}
              >
                Move-in Day (3)
              </button>
            </div>

            {/* Checklist Items List */}
            <div className="mymove-tasks-list">
              {filteredChecklist.map((task) => (
                <label
                  key={task.id}
                  className={`mymove-task-row ${task.isCompleted ? "completed" : ""}`}
                >
                  <input
                    type="checkbox"
                    className="mymove-checkbox"
                    checked={task.isCompleted}
                    onChange={() => toggleTask(task.id)}
                  />
                  <div className="mymove-task-info">
                    <span className="mymove-task-title">{task.title}</span>
                    <span className="mymove-task-desc">{task.description}</span>
                  </div>
                  <span className={`mymove-task-badge ${task.category}`}>
                    {task.category === "flatmate"
                      ? "Roommate"
                      : task.category === "housing"
                      ? "Housing"
                      : "Logistics"}
                  </span>
                </label>
              ))}
            </div>

            {/* Add Custom Personal Task Form */}
            <form onSubmit={handleAddCustomTask} className="mymove-add-task-form">
              <input
                type="text"
                className="mymove-add-task-input"
                placeholder="Add a custom personal task (e.g. Order study chair, buy induction cooktop)..."
                value={customTaskTitle}
                onChange={(e) => setCustomTaskTitle(e.target.value)}
              />
              <button type="submit" className="mymove-add-task-btn">
                + Add Task
              </button>
            </form>
          </section>
        </div>

        {/* Right Column: Connected Team, Split Calculator & Quick Preferences */}
        <aside className="mymove-side-col">
          {/* Active Flatmate Connection Card */}
          <div className="mymove-card">
            <h2 className="mymove-card-title">Your Move Partner</h2>
            <p className="mymove-card-desc">
              Coordinate flat visits and agree on budget splits directly.
            </p>

            {activePartner ? (
              <div className="mymove-partner-card">
                <div className="mymove-partner-top">
                  <div className="mymove-partner-avatar">{activePartner.initials}</div>
                  <div>
                    <h3 className="mymove-partner-name">{activePartner.name}</h3>
                    <span className="mymove-partner-sub">
                      {activePartner.occupation || "Relocator"} &middot; {activePartner.age || 22} yrs
                    </span>
                  </div>
                </div>

                <div className="mymove-partner-tags">
                  {activePartner.habits?.slice(0, 3).map((h, i) => (
                    <span key={i} className="mymove-pill">{h}</span>
                  ))}
                </div>

                <div className="mymove-partner-actions">
                  <Link
                    href={`/messages?with=${activePartner.id}`}
                    className="mymove-btn primary"
                  >
                    Open Chat &rarr;
                  </Link>
                  <Link
                    href={`/people?id=${activePartner.id}`}
                    className="mymove-btn secondary"
                  >
                    View Profile
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mymove-partner-empty">
                <p style={{ margin: "0 0 0.75rem", fontSize: "0.875rem", color: "var(--text-muted)" }}>
                  You do not have an accepted flatmate connection yet. Explore relocators heading to your corridor to team up!
                </p>
                <Link href="/people" className="mymove-btn primary">
                  Explore Compatible Movers &rarr;
                </Link>
              </div>
            )}
          </div>

          {/* Interactive Shared Flat Cost Split Calculator */}
          <div className="mymove-card">
            <h2 className="mymove-card-title">Shared Flat Cost Estimator</h2>
            <p className="mymove-card-desc">
              Calculate your exact monthly share and security deposit for a 2BHK flat.
            </p>

            <div className="mymove-calc-form">
              <div className="mymove-calc-field">
                <label className="mymove-calc-label">Total Flat Rent (₹/month)</label>
                <input
                  type="number"
                  step="500"
                  min="8000"
                  max="50000"
                  className="mymove-calc-input"
                  value={flatRent}
                  onChange={(e) => setFlatRent(Number(e.target.value) || 0)}
                />
              </div>

              <div className="mymove-calc-row">
                <div className="mymove-calc-field">
                  <label className="mymove-calc-label">Flatmates</label>
                  <select
                    className="mymove-calc-select"
                    value={numRoommates}
                    onChange={(e) => setNumRoommates(Number(e.target.value))}
                  >
                    <option value={2}>2 Flatmates (Split 50-50)</option>
                    <option value={3}>3 Flatmates (Split 3-way)</option>
                    <option value={1}>1 Solo Occupant</option>
                  </select>
                </div>

                <div className="mymove-calc-field">
                  <label className="mymove-calc-label">Deposit Months</label>
                  <select
                    className="mymove-calc-select"
                    value={depositMonths}
                    onChange={(e) => setDepositMonths(Number(e.target.value))}
                  >
                    <option value={1}>1 Month Deposit</option>
                    <option value={2}>2 Months Deposit</option>
                  </select>
                </div>
              </div>

              <div className="mymove-calc-field">
                <label className="mymove-calc-label">Estimated Utilities & Wi-Fi (₹/mo)</label>
                <input
                  type="number"
                  step="100"
                  min="0"
                  max="5000"
                  className="mymove-calc-input"
                  value={estimatedUtilities}
                  onChange={(e) => setEstimatedUtilities(Number(e.target.value) || 0)}
                />
              </div>

              {/* Live Calculated Breakdown Results */}
              <div className="mymove-calc-results">
                <div className="mymove-calc-line">
                  <span>Your Monthly Rent Share</span>
                  <span className="mymove-calc-val">₹{rentShare.toLocaleString("en-IN")}/mo</span>
                </div>
                <div className="mymove-calc-line">
                  <span>Your Utilities & Wi-Fi Share</span>
                  <span className="mymove-calc-val">₹{utilitiesShare.toLocaleString("en-IN")}/mo</span>
                </div>
                <div className="mymove-calc-line total">
                  <span>Total Monthly Commitment</span>
                  <span className="mymove-calc-val-highlight">₹{totalMonthlyShare.toLocaleString("en-IN")}/mo</span>
                </div>
                <div className="mymove-calc-line deposit">
                  <span>One-time Security Deposit Share</span>
                  <span className="mymove-calc-val">₹{depositShare.toLocaleString("en-IN")}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Preferences Overview Card */}
          <div className="mymove-card">
            <h2 className="mymove-card-title">Move Preferences</h2>
            <p className="mymove-card-desc">
              Your active move parameters saved for corridor matching.
            </p>

            <div className="mymove-prefs-summary">
              <div className="mymove-pref-item">
                <span className="mymove-pref-key">Destination Corridor</span>
                <span className="mymove-pref-val">{prefs?.locality || "Old Rajinder Nagar"}</span>
              </div>
              <div className="mymove-pref-item">
                <span className="mymove-pref-key">Housing Format</span>
                <span className="mymove-pref-val">{profile?.houseFormat || "Private room in 2BHK/3BHK"}</span>
              </div>
              <div className="mymove-pref-item">
                <span className="mymove-pref-key">Daily Work/Study Rhythm</span>
                <span className="mymove-pref-val">{profile?.studyWorkHours || "Daytime / Focused"}</span>
              </div>
              <div className="mymove-pref-item">
                <span className="mymove-pref-key">Kitchen Preference</span>
                <span className="mymove-pref-val">{profile?.cooking || prefs?.foodPreference || "Vegetarian kitchen"}</span>
              </div>
            </div>

            <Link href="/profile" className="mymove-edit-prefs-btn">
              Edit Full Preferences in Profile &rarr;
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
