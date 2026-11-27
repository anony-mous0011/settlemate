/** Delhi NCR corridors shown on the landing page and the Localities page. */
export const DELHI_CORRIDORS = [
  "Old Rajinder Nagar",
  "Gurugram Cyber City",
  "Hauz Khas",
  "Noida Sector 62",
];

export interface LocalityDetails {
  name: string;
  /** slug of the matching backend locality (for tenant locality reviews) */
  slug: string;
  rent: string;
  transit: string;
  vibe: string;
  hubs: string;
  photo?: {
    src: string;
    width: number;
    height: number;
    alt: string;
  };
}

export const LOCALITY_DATA: Record<string, LocalityDetails> = {
  "Old Rajinder Nagar": {
    name: "Old Rajinder Nagar",
    slug: "old-rajinder-nagar",
    rent: "₹8,000 – 16,000 / person",
    transit: "Blue Line Metro (Karol Bagh & Rajendra Place within 500m)",
    vibe: "Academic coaching hub with 24/7 libraries and study cafes",
    hubs: "Vajiram, VisionIAS, NextIAS, and central reading rooms",
    photo: {
      src: "/flats/old-rajinder-nagar.jpg",
      width: 540,
      height: 360,
      alt: "Residential flat and student street corridor in Old Rajinder Nagar",
    },
  },
  "Gurugram Cyber City": {
    name: "Gurugram Cyber City",
    slug: "gurugram",
    rent: "₹14,000 – 28,000 / person",
    transit: "Rapid Metro & Yellow Line; direct NH-48 & Golf Course Road access",
    vibe: "High-rise condominiums and tech parks near DLF CyberHub",
    hubs: "Google, Microsoft, Deloitte, and DLF corporate towers",
    photo: {
      src: "/flats/gurugram-cyber-city.jpg",
      width: 540,
      height: 360,
      alt: "Modern high-rise residential apartment near Gurugram Cyber City",
    },
  },
  "Hauz Khas": {
    name: "Hauz Khas",
    slug: "hauz-khas",
    rent: "₹12,000 – 22,000 / person",
    transit: "Yellow & Magenta Line interchange at Hauz Khas station",
    vibe: "Green parks, creative studios, and university student community",
    hubs: "IIT Delhi, NIFT, and South Delhi cultural hubs",
    photo: {
      src: "/flats/hauz-khas.jpg",
      width: 540,
      height: 360,
      alt: "Spacious apartment interior in Hauz Khas South Delhi",
    },
  },
  "Noida Sector 62": {
    name: "Noida Sector 62",
    slug: "noida-sector-62",
    rent: "₹7,500 – 14,000 / person",
    transit: "Blue Line Metro (Noida Electronic City & Sector 62)",
    vibe: "Organized institutional sectors, tech campuses, and open roads",
    hubs: "JIIT, Symbiosis, and institutional IT centers",
    photo: {
      src: "/flats/noida-sector-62.jpg",
      width: 540,
      height: 360,
      alt: "Shared apartment community and residential road in Noida Sector 62",
    },
  },
};
