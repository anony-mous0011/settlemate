"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getCurrentUser,
  getUserDetailedProfile,
  saveUserDetailedProfile,
  getMovePreferences,
  saveMovePreferences,
  UserSession,
  DetailedUserProfile,
  MovePreferences,
} from "@/lib/auth";
import "./profile.css";

const GENDER_OPTIONS = ["Female", "Male", "Non-binary", "Prefer not to say"];

const REASON_OPTIONS = [
  "UPSC & Civil Services Coaching",
  "New Job / Corporate Relocation",
  "University / College Studies",
  "Internship / Professional Training",
  "Independent Living & Relocation",
];

const LANGUAGE_OPTIONS = [
  "Hindi",
  "English",
  "Punjabi",
  "Bengali",
  "Marathi",
  "Telugu",
  "Tamil",
  "Malayalam",
  "Kannada",
  "Gujarati",
  "Urdu",
];

const STUDY_WORK_HOURS = ["Early", "Daytime", "Night", "Mixed"];
const SMOKING_OPTIONS = ["Never", "Occasionally", "Regularly"];
const DRINKING_OPTIONS = ["Never", "Occasionally", "Socially"];
const PETS_OPTIONS = ["No pets", "Have a pet", "Okay with pets"];
const NOISE_OPTIONS = ["Needs silence", "Moderate", "Easygoing"];
const COOKING_OPTIONS = ["Daily", "Sometimes", "Order in"];

const ROOMMATE_GENDER_PREFS = ["Same gender only", "Open to any", "No preference"];
const ROOMMATE_TYPES = [
  "Students & Exam Aspirants",
  "Working Professionals",
  "No Preference / Open-minded",
];
const ROOMMATE_VIBES = [
  "Quiet & studious (focus hours respected)",
  "Social & friendly (open to weekend chats)",
  "Independent (respects personal space)",
];
const ROOMMATE_AGE_RANGES = ["18-25", "25-35", "No preference"];
const SMOKING_DRINKING_TOLERANCE = ["OK", "Prefer not", "Strictly no"];

const HOUSE_FORMATS = [
  "Private room in 2BHK/3BHK shared flat",
  "Shared room / Twin sharing",
  "1RK / 1BHK independent setup",
];
const LEASE_LENGTHS = ["3 months", "6 months", "11+ months"];

const AMENITIES_COMFORT = [
  "Air Conditioning (AC)",
  "Balcony / Natural light",
  "Attached washroom",
];
const AMENITIES_UTILITIES = [
  "High-speed Wi-Fi",
  "Power backup",
  "Furnished kitchen / Refrigerator",
];
const AMENITIES_SAFETY = [
  "Metro station within 500m",
  "Gated society with 24/7 security",
];

const CORRIDOR_OPTIONS = [
  "Old Rajinder Nagar",
  "Gurugram Cyber City",
  "Hauz Khas",
  "Noida Sector 62",
  "North Campus / GTB Nagar",
];

const MONTH_OPTIONS = [
  "Dec 2026",
  "Jan 2027",
  "Feb 2027",
  "Mar 2027",
  "Apr 2027",
  "May 2027",
];

export default function TenantProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);

  // Section 01: About you
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState<number | string>(21);
  const [gender, setGender] = useState("Female");
  const [occupation, setOccupation] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [bio, setBio] = useState("");

  // Section 02: Why you're moving
  const [movingReason, setMovingReason] = useState("UPSC & Civil Services Coaching");
  const [hometown, setHometown] = useState("");
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(["English", "Hindi"]);

  // Section 03: Your move (synced with MovePreferences)
  const [moveCity, setMoveCity] = useState("Delhi NCR");
  const [moveCorridor, setMoveCorridor] = useState("Old Rajinder Nagar");
  const [moveBudget, setMoveBudget] = useState("₹12,000 – 18,000 / mo");
  const [moveMonth, setMoveMonth] = useState("Dec 2026");
  const [editingMoveField, setEditingMoveField] = useState<string | null>(null);

  // Section 04: Daily habits
  const [studyWorkHours, setStudyWorkHours] = useState("Early");
  const [smoking, setSmoking] = useState("Never");
  const [drinking, setDrinking] = useState("Never");
  const [pets, setPets] = useState("No pets");
  const [noiseLevel, setNoiseLevel] = useState("Needs silence");
  const [cooking, setCooking] = useState("Daily");

  // Section 05: Your ideal roommate
  const [roommateGenderPref, setRoommateGenderPref] = useState("Same gender only");
  const [roommateType, setRoommateType] = useState("Students & Exam Aspirants");
  const [roommateVibe, setRoommateVibe] = useState("Quiet & studious (focus hours respected)");
  const [roommateAgeRange, setRoommateAgeRange] = useState("18-25");
  const [smokingDrinkingTolerance, setSmokingDrinkingTolerance] = useState("Strictly no");
  const [roommateNotes, setRoommateNotes] = useState("");

  // Section 06: Your ideal home
  const [houseFormat, setHouseFormat] = useState("Private room in 2BHK/3BHK shared flat");
  const [leaseLength, setLeaseLength] = useState("11+ months");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    "Air Conditioning (AC)",
    "Attached washroom",
    "High-speed Wi-Fi",
  ]);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [autosaveText, setAutosaveText] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const session = getCurrentUser();
    setUser(session);
    if (session) {
      setFullName(session.name);

      const prefs = getMovePreferences();
      if (prefs) {
        if (prefs.city) setMoveCity(prefs.city);
        if (prefs.locality) setMoveCorridor(prefs.locality);
        if (prefs.budgetRange) setMoveBudget(prefs.budgetRange);
        if (prefs.moveInMonth) setMoveMonth(prefs.moveInMonth);
      }

      const existing = getUserDetailedProfile(session.id);
      if (existing) {
        if (existing.age) setAge(existing.age);
        if (existing.gender) setGender(existing.gender);
        if (existing.occupation) setOccupation(existing.occupation);
        if (existing.photoUrl) setPhotoUrl(existing.photoUrl);
        if (existing.bio) setBio(existing.bio);
        if (existing.movingReason) setMovingReason(existing.movingReason);
        if (existing.hometown) setHometown(existing.hometown);
        if (existing.languages?.length) setSelectedLanguages(existing.languages);

        if (existing.studyWorkHours) setStudyWorkHours(existing.studyWorkHours);
        if (existing.smoking) setSmoking(existing.smoking);
        if (existing.drinking) setDrinking(existing.drinking);
        if (existing.pets) setPets(existing.pets);
        if (existing.noiseLevel) setNoiseLevel(existing.noiseLevel);
        if (existing.cooking) setCooking(existing.cooking);

        if (existing.roommateGenderPref) setRoommateGenderPref(existing.roommateGenderPref);
        if (existing.roommateType) setRoommateType(existing.roommateType);
        if (existing.roommateVibe) setRoommateVibe(existing.roommateVibe);
        if (existing.roommateAgeRange) setRoommateAgeRange(existing.roommateAgeRange);
        if (existing.smokingDrinkingTolerance) setSmokingDrinkingTolerance(existing.smokingDrinkingTolerance);
        if (existing.roommateNotes) setRoommateNotes(existing.roommateNotes);

        if (existing.houseFormat) setHouseFormat(existing.houseFormat);
        if (existing.leaseLength) setLeaseLength(existing.leaseLength);
        if (existing.amenities?.length) setSelectedAmenities(existing.amenities);
      }
    }
  }, []);

  // Compute completeness
  const computeCompleteness = () => {
    const checks = [
      { name: "Full name", filled: Boolean(fullName.trim()) },
      { name: "Age", filled: Boolean(age) },
      { name: "Gender identity", filled: Boolean(gender) },
      { name: "Occupation", filled: Boolean(occupation.trim()) },
      { name: "About you and your routine", filled: Boolean(bio.trim()) },
      { name: "Home state or hometown", filled: Boolean(hometown.trim()) },
      { name: "Languages spoken", filled: selectedLanguages.length > 0 },
      { name: "Daily habits", filled: Boolean(studyWorkHours && cooking) },
      { name: "Roommate preferences", filled: Boolean(roommateGenderPref && roommateType) },
      { name: "Ideal home", filled: Boolean(houseFormat && leaseLength) },
      { name: "Must-have amenities", filled: selectedAmenities.length > 0 },
    ];

    const filledCount = checks.filter((c) => c.filled).length;
    const percentage = Math.round((filledCount / checks.length) * 100);
    const nextMissing = checks.find((c) => !c.filled);

    return {
      percentage,
      hint: nextMissing ? `Next: Add ${nextMissing.name.toLowerCase()}` : "All sections complete",
    };
  };

  const completeness = computeCompleteness();

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          const newPhoto = reader.result;
          setPhotoUrl(newPhoto);
          setAutosaveText("Photo added");

          // Persist immediately so topbar and other views update right away
          const existing = getUserDetailedProfile(user?.id) || getUserDetailedProfile() || { isComplete: false };
          saveUserDetailedProfile({
            ...existing,
            photoUrl: newPhoto,
          }, user?.id);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUrl("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setAutosaveText("Photo removed");

    const existing = getUserDetailedProfile(user?.id) || getUserDetailedProfile() || { isComplete: false };
    saveUserDetailedProfile({
      ...existing,
      photoUrl: "",
    }, user?.id);
  };

  const toggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const handleSaveMoveField = (field: string, val: string) => {
    const currentPrefs = getMovePreferences() || {
      city: moveCity,
      locality: moveCorridor,
      budgetRange: moveBudget,
      moveInMonth: moveMonth,
      foodPreference: "Vegetarian kitchen",
      schedulePreference: "Early riser",
      cleanlinessPreference: "Shared weekly",
    };

    const updated: MovePreferences = {
      ...currentPrefs,
      city: field === "city" ? val : currentPrefs.city,
      locality: field === "corridor" ? val : currentPrefs.locality,
      budgetRange: field === "budget" ? val : currentPrefs.budgetRange,
      moveInMonth: field === "month" ? val : currentPrefs.moveInMonth,
    };

    saveMovePreferences(updated);
    setEditingMoveField(null);
    setAutosaveText("Saved just now");
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();

    const profileData: DetailedUserProfile = {
      age: Number(age) || 21,
      gender,
      occupation: occupation.trim() || "Active Relocator",
      photoUrl,
      bio: bio.trim(),
      movingReason,
      hometown: hometown.trim(),
      languages: selectedLanguages,
      studyWorkHours,
      smoking,
      drinking,
      pets,
      noiseLevel,
      cooking,
      roommateGenderPref,
      roommateType,
      roommateVibe,
      roommateAgeRange,
      smokingDrinkingTolerance,
      roommateNotes: roommateNotes.trim(),
      houseFormat,
      leaseLength,
      amenities: selectedAmenities,
      amenitiesComfort: selectedAmenities.filter((a) => AMENITIES_COMFORT.includes(a)),
      amenitiesUtilities: selectedAmenities.filter((a) => AMENITIES_UTILITIES.includes(a)),
      amenitiesSafety: selectedAmenities.filter((a) => AMENITIES_SAFETY.includes(a)),
      roommatePreference: `${roommateType} · ${roommateVibe}`,
      housePreference: houseFormat,
      isComplete: true,
    };

    saveUserDetailedProfile(profileData, user?.id);
    setSavedSuccess(true);
    setAutosaveText("Saved just now");

    setTimeout(() => {
      router.push("/dashboard");
    }, 1000);
  };

  // Preview card computation
  const previewName = fullName.trim() || user?.name || "Mover";
  const userInitials = previewName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Top 3 preview habits
  const previewHabits: string[] = [];
  if (studyWorkHours) previewHabits.push(`${studyWorkHours} rhythm`);
  if (cooking) previewHabits.push(`${cooking} cooking`);
  if (smoking === "Never") previewHabits.push("Non-smoker");
  else if (smoking) previewHabits.push(`Smoking: ${smoking}`);
  if (previewHabits.length < 3 && noiseLevel) previewHabits.push(noiseLevel);

  return (
    <div className="profile-container">
      {/* Top Header */}
      <div className="profile-header-area">
        <h1 className="profile-main-title">Complete Your Relocator Profile</h1>
        <p className="profile-main-sub">
          Tell prospective flatmates who you are, why you are moving, and what kind of home and roommate you prefer in detail.
        </p>
        <p className="profile-privacy-line">
          Your profile is shown only to people you match with.
        </p>

        {/* Completeness Bar */}
        <div className="profile-progress-bar-wrap" aria-label="Profile completeness">
          <div className="profile-progress-info">
            <span className="profile-progress-pct">Profile {completeness.percentage}% complete</span>
            <span className="profile-progress-hint">{completeness.hint}</span>
          </div>
          <div className="profile-progress-track">
            <div
              className="profile-progress-fill"
              style={{ width: `${completeness.percentage}%` }}
            />
          </div>
        </div>
      </div>

      {savedSuccess && (
        <div className="profile-success-banner" role="alert">
          <span>Profile saved successfully. Redirecting to your updated matches...</span>
        </div>
      )}

      {/* Main Two-Column Layout */}
      <form onSubmit={handleSaveProfile}>
        <div className="profile-layout-grid">
          {/* Left Column: Form Sections sitting directly on ivory canvas */}
          <div className="profile-form-column">
            {/* 01 About you */}
            <section className="profile-form-section" aria-labelledby="sec-01">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">01</span>
                <h2 id="sec-01" className="profile-section-heading">About you</h2>
              </div>

              <div className="profile-form-grid-2">
                <div className="profile-field-group">
                  <label htmlFor="input-name" className="profile-field-label">Full Name</label>
                  <input
                    id="input-name"
                    type="text"
                    className="profile-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className="profile-field-group">
                  <label htmlFor="input-age" className="profile-field-label">Age</label>
                  <input
                    id="input-age"
                    type="number"
                    min={18}
                    max={65}
                    className="profile-input"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="profile-field-group">
                <label className="profile-field-label">Gender identity</label>
                <div
                  className="profile-segmented-group"
                  role="radiogroup"
                  aria-label="Gender identity"
                >
                  {GENDER_OPTIONS.map((g) => {
                    const isSelected = gender === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`profile-segmented-btn ${isSelected ? "selected" : ""}`}
                        onClick={() => setGender(g)}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
                <span className="profile-why-ask">Used only to suggest compatible flatmates.</span>
              </div>

              <div className="profile-field-group">
                <label htmlFor="input-occupation" className="profile-field-label">Occupation</label>
                <input
                  id="input-occupation"
                  type="text"
                  className="profile-input"
                  placeholder="e.g. UPSC Aspirant, Software Engineer at DLF CyberHub"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  required
                />
              </div>

              <div className="profile-field-group">
                <label className="profile-field-label">Profile photo (optional)</label>
                <div className="profile-photo-upload-row">
                  <div className="profile-photo-preview">
                    {photoUrl ? (
                      <img src={photoUrl} alt={previewName} className="profile-photo-img" />
                    ) : (
                      userInitials || "SM"
                    )}
                  </div>
                  <div className="profile-upload-btn-wrap">
                    <label htmlFor="photo-file" className="profile-file-label">
                      {photoUrl ? "Change photo" : "Upload photo"}
                    </label>
                    <input
                      ref={fileInputRef}
                      id="photo-file"
                      type="file"
                      accept="image/*"
                      className="profile-file-input"
                      onChange={handlePhotoUpload}
                    />
                    {photoUrl && (
                      <button
                        type="button"
                        className="profile-remove-photo-btn"
                        onClick={handleRemovePhoto}
                      >
                        Remove photo
                      </button>
                    )}
                    <span className="profile-field-hint">Initials are shown if no photo is added</span>
                  </div>
                </div>
              </div>

              <div className="profile-field-group">
                <label htmlFor="input-bio" className="profile-field-label">About you and your routine</label>
                <span className="profile-field-hint">
                  Introduce yourself, your daily schedule, hobbies, and what you value in a calm home.
                </span>
                <textarea
                  id="input-bio"
                  className="profile-textarea"
                  maxLength={300}
                  placeholder="e.g. Preparing full-time for UPSC exams. I spend most of my day studying at the library. Looking for a quiet, organized, and hygienic space to live peacefully."
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
                <div className="profile-char-counter">
                  {bio.length} / 300 characters
                </div>
              </div>
            </section>

            {/* 02 Why you're moving */}
            <section className="profile-form-section" aria-labelledby="sec-02">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">02</span>
                <h2 id="sec-02" className="profile-section-heading">Why you&apos;re moving</h2>
              </div>

              <div className="profile-field-group">
                <label className="profile-field-label">Primary reason</label>
                <div
                  className="profile-segmented-stacked"
                  role="radiogroup"
                  aria-label="Primary reason"
                >
                  {REASON_OPTIONS.map((r) => {
                    const isSelected = movingReason === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        className={`profile-choice-btn ${isSelected ? "selected" : ""}`}
                        onClick={() => setMovingReason(r)}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="profile-field-group">
                <label htmlFor="input-hometown" className="profile-field-label">Home state or hometown</label>
                <input
                  id="input-hometown"
                  type="text"
                  className="profile-input"
                  placeholder="e.g. Patna, Bihar or Jaipur, Rajasthan"
                  value={hometown}
                  onChange={(e) => setHometown(e.target.value)}
                />
              </div>

              <div className="profile-field-group">
                <label className="profile-field-label">Languages spoken</label>
                <div className="profile-chips-group" role="group" aria-label="Languages spoken">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const isActive = selectedLanguages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        aria-pressed={isActive}
                        className={`profile-chip-toggle ${isActive ? "active" : ""}`}
                        onClick={() => toggleLanguage(lang)}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 03 Your move */}
            <section className="profile-form-section" aria-labelledby="sec-03">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">03</span>
                <h2 id="sec-03" className="profile-section-heading">Your move</h2>
              </div>

              <div className="profile-move-summary-table">
                {/* City */}
                <div className="profile-move-row">
                  <div className="profile-move-row-left">
                    <span className="profile-move-row-label">Destination City</span>
                    <span className="profile-move-row-val">{moveCity}</span>
                    {editingMoveField === "city" && (
                      <div className="profile-move-inline-edit">
                        <input
                          type="text"
                          className="profile-move-inline-input"
                          defaultValue={moveCity}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              const val = (e.target as HTMLInputElement).value.trim();
                              if (val) {
                                setMoveCity(val);
                                handleSaveMoveField("city", val);
                              }
                            }
                          }}
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val) {
                              setMoveCity(val);
                              handleSaveMoveField("city", val);
                            }
                          }}
                          autoFocus
                        />
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile-move-edit-trigger"
                    onClick={() => setEditingMoveField(editingMoveField === "city" ? null : "city")}
                  >
                    {editingMoveField === "city" ? "Done" : "Edit"}
                  </button>
                </div>

                {/* Corridor */}
                <div className="profile-move-row">
                  <div className="profile-move-row-left">
                    <span className="profile-move-row-label">Target Corridor</span>
                    <span className="profile-move-row-val">{moveCorridor}</span>
                    {editingMoveField === "corridor" && (
                      <div className="profile-move-inline-edit">
                        <select
                          className="profile-move-inline-input"
                          value={moveCorridor}
                          onChange={(e) => {
                            setMoveCorridor(e.target.value);
                            handleSaveMoveField("corridor", e.target.value);
                          }}
                          autoFocus
                        >
                          {CORRIDOR_OPTIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile-move-edit-trigger"
                    onClick={() => setEditingMoveField(editingMoveField === "corridor" ? null : "corridor")}
                  >
                    {editingMoveField === "corridor" ? "Done" : "Edit"}
                  </button>
                </div>

                {/* Budget Range */}
                <div className="profile-move-row">
                  <div className="profile-move-row-left">
                    <span className="profile-move-row-label">Monthly Budget</span>
                    <span className="profile-move-row-val">{moveBudget}</span>
                    {editingMoveField === "budget" && (
                      <div className="profile-move-inline-edit">
                        <select
                          className="profile-move-inline-input"
                          value={moveBudget}
                          onChange={(e) => {
                            setMoveBudget(e.target.value);
                            handleSaveMoveField("budget", e.target.value);
                          }}
                          autoFocus
                        >
                          <option value="₹6,000 – 12,000 / mo">₹6,000 – 12,000 / mo (Shared room split)</option>
                          <option value="₹12,000 – 18,000 / mo">₹12,000 – 18,000 / mo (Private room in 2BHK/3BHK)</option>
                          <option value="₹18,000 – 25,000+ / mo">₹18,000 – 25,000+ / mo (Master bedroom / 1BHK)</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile-move-edit-trigger"
                    onClick={() => setEditingMoveField(editingMoveField === "budget" ? null : "budget")}
                  >
                    {editingMoveField === "budget" ? "Done" : "Edit"}
                  </button>
                </div>

                {/* Move-in Month */}
                <div className="profile-move-row">
                  <div className="profile-move-row-left">
                    <span className="profile-move-row-label">Expected Move-in</span>
                    <span className="profile-move-row-val">{moveMonth}</span>
                    {editingMoveField === "month" && (
                      <div className="profile-move-inline-edit">
                        <select
                          className="profile-move-inline-input"
                          value={moveMonth}
                          onChange={(e) => {
                            setMoveMonth(e.target.value);
                            handleSaveMoveField("month", e.target.value);
                          }}
                          autoFocus
                        >
                          {MONTH_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className="profile-move-edit-trigger"
                    onClick={() => setEditingMoveField(editingMoveField === "month" ? null : "month")}
                  >
                    {editingMoveField === "month" ? "Done" : "Edit"}
                  </button>
                </div>
              </div>
            </section>

            {/* 04 Daily habits */}
            <section className="profile-form-section" aria-labelledby="sec-04">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">04</span>
                <h2 id="sec-04" className="profile-section-heading">Daily habits</h2>
              </div>

              {/* Study/work hours */}
              <div className="profile-segmented-row">
                <span className="profile-segmented-label">Study / work hours</span>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Study / work hours">
                  {STUDY_WORK_HOURS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={studyWorkHours === opt}
                      className={`profile-segmented-btn ${studyWorkHours === opt ? "selected" : ""}`}
                      onClick={() => setStudyWorkHours(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Smoking */}
              <div className="profile-segmented-row">
                <div>
                  <span className="profile-segmented-label">Smoking</span>
                  <div className="profile-why-ask">Used only to suggest compatible flatmates.</div>
                </div>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Smoking habit">
                  {SMOKING_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={smoking === opt}
                      className={`profile-segmented-btn ${smoking === opt ? "selected" : ""}`}
                      onClick={() => setSmoking(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Drinking */}
              <div className="profile-segmented-row">
                <div>
                  <span className="profile-segmented-label">Drinking</span>
                  <div className="profile-why-ask">Used only to suggest compatible flatmates.</div>
                </div>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Drinking habit">
                  {DRINKING_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={drinking === opt}
                      className={`profile-segmented-btn ${drinking === opt ? "selected" : ""}`}
                      onClick={() => setDrinking(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pets */}
              <div className="profile-segmented-row">
                <span className="profile-segmented-label">Pets</span>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Pets">
                  {PETS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={pets === opt}
                      className={`profile-segmented-btn ${pets === opt ? "selected" : ""}`}
                      onClick={() => setPets(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Noise level */}
              <div className="profile-segmented-row">
                <span className="profile-segmented-label">Noise level</span>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Noise level">
                  {NOISE_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={noiseLevel === opt}
                      className={`profile-segmented-btn ${noiseLevel === opt ? "selected" : ""}`}
                      onClick={() => setNoiseLevel(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cooking */}
              <div className="profile-segmented-row">
                <span className="profile-segmented-label">Cooking</span>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Cooking">
                  {COOKING_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={cooking === opt}
                      className={`profile-segmented-btn ${cooking === opt ? "selected" : ""}`}
                      onClick={() => setCooking(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 05 Your ideal roommate */}
            <section className="profile-form-section" aria-labelledby="sec-05">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">05</span>
                <h2 id="sec-05" className="profile-section-heading">Your ideal roommate</h2>
              </div>

              {/* Roommate gender preference */}
              <div className="profile-field-group">
                <label className="profile-field-label">Roommate gender preference</label>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Roommate gender preference">
                  {ROOMMATE_GENDER_PREFS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={roommateGenderPref === opt}
                      className={`profile-segmented-btn ${roommateGenderPref === opt ? "selected" : ""}`}
                      onClick={() => setRoommateGenderPref(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <span className="profile-why-ask">Used only to suggest compatible flatmates.</span>
              </div>

              {/* Background */}
              <div className="profile-field-group">
                <label className="profile-field-label">Background</label>
                <div className="profile-segmented-stacked" role="radiogroup" aria-label="Roommate background">
                  {ROOMMATE_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={roommateType === t}
                      className={`profile-choice-btn ${roommateType === t ? "selected" : ""}`}
                      onClick={() => setRoommateType(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Personality */}
              <div className="profile-field-group">
                <label className="profile-field-label">Personality</label>
                <div className="profile-segmented-stacked" role="radiogroup" aria-label="Roommate personality">
                  {ROOMMATE_VIBES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={roommateVibe === v}
                      className={`profile-choice-btn ${roommateVibe === v ? "selected" : ""}`}
                      onClick={() => setRoommateVibe(v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              {/* Age range preference */}
              <div className="profile-field-group">
                <label className="profile-field-label">Age range preference</label>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Age range preference">
                  {ROOMMATE_AGE_RANGES.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={roommateAgeRange === opt}
                      className={`profile-segmented-btn ${roommateAgeRange === opt ? "selected" : ""}`}
                      onClick={() => setRoommateAgeRange(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <span className="profile-why-ask">Used only to suggest compatible flatmates.</span>
              </div>

              {/* Smoking and drinking tolerance */}
              <div className="profile-field-group">
                <label className="profile-field-label">Smoking and drinking tolerance</label>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Tolerance">
                  {SMOKING_DRINKING_TOLERANCE.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={smokingDrinkingTolerance === opt}
                      className={`profile-segmented-btn ${smokingDrinkingTolerance === opt ? "selected" : ""}`}
                      onClick={() => setSmokingDrinkingTolerance(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <span className="profile-why-ask">Used only to suggest compatible flatmates.</span>
              </div>

              {/* Anything else we should know */}
              <div className="profile-field-group">
                <label htmlFor="input-notes" className="profile-field-label">
                  Anything else we should know? <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>(Optional)</span>
                </label>
                <span className="profile-field-hint">
                  Any deal-breakers, schedule constraints, visitor expectations or non-negotiables.
                </span>
                <textarea
                  id="input-notes"
                  className="profile-textarea"
                  placeholder="e.g. Non-smoker preferred, clean kitchen after cooking, quiet study hours after 10 PM on weekdays."
                  value={roommateNotes}
                  onChange={(e) => setRoommateNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </section>

            {/* 06 Your ideal home */}
            <section className="profile-form-section" aria-labelledby="sec-06">
              <div className="profile-section-heading-wrap">
                <span className="profile-section-numeral">06</span>
                <h2 id="sec-06" className="profile-section-heading">Your ideal home</h2>
              </div>

              {/* Housing format */}
              <div className="profile-field-group">
                <label className="profile-field-label">Housing format</label>
                <div className="profile-segmented-stacked" role="radiogroup" aria-label="Housing format">
                  {HOUSE_FORMATS.map((hf) => (
                    <button
                      key={hf}
                      type="button"
                      role="radio"
                      aria-checked={houseFormat === hf}
                      className={`profile-choice-btn ${houseFormat === hf ? "selected" : ""}`}
                      onClick={() => setHouseFormat(hf)}
                    >
                      {hf}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lease length */}
              <div className="profile-field-group">
                <label className="profile-field-label">Lease length</label>
                <div className="profile-segmented-group" role="radiogroup" aria-label="Lease length">
                  {LEASE_LENGTHS.map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={leaseLength === l}
                      className={`profile-segmented-btn ${leaseLength === l ? "selected" : ""}`}
                      onClick={() => setLeaseLength(l)}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Must-have amenities */}
              <div className="profile-field-group">
                <label className="profile-field-label">Must-have amenities</label>
                <span className="profile-field-hint">Select all that apply</span>

                {/* Comfort */}
                <div className="profile-amenity-group">
                  <span className="profile-amenity-group-title">Comfort</span>
                  <div className="profile-chips-group" role="group" aria-label="Comfort amenities">
                    {AMENITIES_COMFORT.map((a) => {
                      const isActive = selectedAmenities.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={isActive}
                          className={`profile-chip-toggle ${isActive ? "active" : ""}`}
                          onClick={() => toggleAmenity(a)}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Utilities */}
                <div className="profile-amenity-group">
                  <span className="profile-amenity-group-title">Utilities</span>
                  <div className="profile-chips-group" role="group" aria-label="Utilities amenities">
                    {AMENITIES_UTILITIES.map((a) => {
                      const isActive = selectedAmenities.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={isActive}
                          className={`profile-chip-toggle ${isActive ? "active" : ""}`}
                          onClick={() => toggleAmenity(a)}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Location and safety */}
                <div className="profile-amenity-group">
                  <span className="profile-amenity-group-title">Location and safety</span>
                  <div className="profile-chips-group" role="group" aria-label="Location and safety amenities">
                    {AMENITIES_SAFETY.map((a) => {
                      const isActive = selectedAmenities.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          aria-pressed={isActive}
                          className={`profile-chip-toggle ${isActive ? "active" : ""}`}
                          onClick={() => toggleAmenity(a)}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Sticky "How others see you" preview card (ONLY boxed element) */}
          <div className="profile-preview-column">
            <aside className="profile-preview-card" aria-label="Profile live preview">
              <span className="profile-preview-tagline">How others see you</span>

              <div className="profile-preview-mover-header">
                <div className="profile-preview-avatar">
                  {photoUrl ? (
                    <img src={photoUrl} alt={previewName} className="profile-preview-avatar-img" />
                  ) : (
                    userInitials || "SM"
                  )}
                </div>
                <div className="profile-preview-name-block">
                  <span className="profile-preview-name">
                    {previewName}{age ? `, ${age}` : ""}
                  </span>
                  <span className="profile-preview-occ">
                    {occupation || "Relocator"}
                  </span>
                  {hometown && (
                    <span className="profile-preview-hometown">From {hometown}</span>
                  )}
                </div>
              </div>

              <div className="profile-preview-hairline" />

              <div className="profile-preview-move-row">
                <span className="profile-preview-meta-label">Destination &amp; Timeline</span>
                <span className="profile-preview-meta-val">
                  {moveCorridor} · {moveMonth}
                </span>
                <span className="profile-preview-meta-val" style={{ color: "var(--text-muted)", fontSize: "0.8125rem" }}>
                  Budget: {moveBudget}
                </span>
              </div>

              <div className="profile-preview-hairline" />

              <div className="profile-preview-move-row">
                <span className="profile-preview-meta-label">Reason for Moving</span>
                <span className="profile-preview-meta-val">
                  {movingReason}
                </span>
              </div>

              {previewHabits.length > 0 && (
                <>
                  <div className="profile-preview-hairline" />
                  <div className="profile-preview-habits-list">
                    <span className="profile-preview-meta-label">Selected Habits</span>
                    {previewHabits.slice(0, 3).map((h) => (
                      <div key={h} className="profile-preview-habit-line">
                        <span className="profile-preview-habit-bullet" />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {bio.trim() && (
                <>
                  <div className="profile-preview-hairline" />
                  <p className="profile-preview-bio-text">
                    &ldquo;{bio.slice(0, 160)}{bio.length > 160 ? "..." : ""}&rdquo;
                  </p>
                </>
              )}
            </aside>
          </div>
        </div>

        {/* Bottom Sticky Action Bar */}
        <div className="profile-sticky-action-bar">
          <div className="profile-action-bar-inner">
            <Link href="/dashboard" className="profile-cancel-link">
              Cancel
            </Link>

            <div className="profile-save-cta-group">
              {autosaveText && (
                <span className="profile-autosave-indicator">{autosaveText}</span>
              )}
              <button type="submit" className="primary-save-btn">
                Save profile &amp; update matches &rarr;
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
