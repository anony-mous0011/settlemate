"use client";

import { useCallback, useEffect, useState } from "react";
import {
  isApiMode,
  apiGetMyProperties,
  apiCreateProperty,
  apiUpdateProperty,
  apiDeleteProperty,
  ApiProperty,
  ApiPropertyInput,
} from "./api";
import type { UserSession } from "./auth";

/** A listing as the owner/broker UI works with it. */
export interface ProviderListing {
  id: string;
  title: string;
  type: string;
  location: string;
  rent: number;
  deposit: number;
  status: "Active" | "Occupied";
  enquiriesCount: number;
  amenities: string[];
  photos: string[];
  furnishing: string;
  preferredTenant: string;
  foodPolicy: string;
  description: string;
  leaseTerm: string;
  verificationStatus?: string;
  moderationStatus?: string;
}

export type ListingInput = Omit<ProviderListing, "id" | "enquiriesCount" | "verificationStatus" | "moderationStatus">;

export const DEFAULT_LISTING_PHOTO = "/flats/old-rajinder-nagar.jpg";

export function apiPropertyToListing(p: ApiProperty): ProviderListing {
  const photos = p.photos && p.photos.length > 0 ? p.photos : p.image_src ? [p.image_src] : [DEFAULT_LISTING_PHOTO];
  return {
    id: p.id,
    title: p.title,
    type: p.property_type,
    location: p.location,
    rent: p.price_per_month,
    deposit: p.deposit,
    status: p.status === "Occupied" ? "Occupied" : "Active",
    enquiriesCount: p.enquiries_count || 0,
    amenities: p.amenities || [],
    photos,
    furnishing: p.furnishing || "Semi-Furnished",
    preferredTenant: p.preferred_tenant || "Any Verified Relocators",
    foodPolicy: p.food_policy || "Flexible / Any",
    description: p.description || "",
    leaseTerm: p.lease_term || "11 Months Lease",
    verificationStatus: p.verification_status,
    moderationStatus: p.moderation_status,
  };
}

function listingToApi(l: Partial<ListingInput>): Partial<ApiPropertyInput> {
  const out: Partial<ApiPropertyInput> = {};
  if (l.title !== undefined) out.title = l.title;
  if (l.type !== undefined) out.property_type = l.type;
  if (l.location !== undefined) out.location = l.location;
  if (l.rent !== undefined) out.price_per_month = l.rent;
  if (l.deposit !== undefined) out.deposit = l.deposit;
  if (l.status !== undefined) out.status = l.status;
  if (l.amenities !== undefined) out.amenities = l.amenities;
  if (l.photos !== undefined) out.photos = l.photos.filter(Boolean);
  if (l.furnishing !== undefined) out.furnishing = l.furnishing;
  if (l.preferredTenant !== undefined) out.preferred_tenant = l.preferredTenant;
  if (l.foodPolicy !== undefined) out.food_policy = l.foodPolicy;
  if (l.description !== undefined) out.description = l.description;
  if (l.leaseTerm !== undefined) out.lease_term = l.leaseTerm;
  return out;
}

// ---- offline (localStorage) fallback, used only when NEXT_PUBLIC_USE_API != true ----
function localKey(user: UserSession) {
  return `settlemate_${user.role}_properties_${user.id}`;
}
function readLocal(user: UserSession): ProviderListing[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(localKey(user)) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeLocal(user: UserSession, list: ProviderListing[]) {
  localStorage.setItem(localKey(user), JSON.stringify(list));
}

/**
 * The signed-in owner's/broker's own listings with create/update/delete.
 * All mutations throw an Error with a readable message on failure.
 */
export function useProviderListings(user: UserSession | null) {
  const [listings, setListings] = useState<ProviderListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    if (!isApiMode()) {
      setListings(readLocal(user));
      setLoading(false);
      return;
    }
    const res = await apiGetMyProperties();
    if (res.data) {
      setListings(res.data.map(apiPropertyToListing));
      setError("");
    } else {
      setError(res.error || "Could not load your listings.");
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const create = useCallback(
    async (input: ListingInput) => {
      if (!user) throw new Error("Please log in again.");
      if (!isApiMode()) {
        const created: ProviderListing = { ...input, id: `prop-${Date.now()}`, enquiriesCount: 0 };
        const next = [created, ...readLocal(user)];
        writeLocal(user, next);
        setListings(next);
        return created;
      }
      const res = await apiCreateProperty(listingToApi(input) as ApiPropertyInput);
      if (!res.data) throw new Error(res.error || "Could not publish the listing.");
      const created = apiPropertyToListing(res.data);
      setListings((prev) => [created, ...prev]);
      return created;
    },
    [user]
  );

  const update = useCallback(
    async (id: string, changes: Partial<ListingInput>) => {
      if (!user) throw new Error("Please log in again.");
      if (!isApiMode()) {
        const next = readLocal(user).map((l) => (l.id === id ? { ...l, ...changes } : l));
        writeLocal(user, next);
        setListings(next);
        return next.find((l) => l.id === id)!;
      }
      const res = await apiUpdateProperty(id, listingToApi(changes));
      if (!res.data) throw new Error(res.error || "Could not save the listing.");
      const updated = apiPropertyToListing(res.data);
      setListings((prev) => prev.map((l) => (l.id === id ? updated : l)));
      return updated;
    },
    [user]
  );

  const remove = useCallback(
    async (id: string) => {
      if (!user) throw new Error("Please log in again.");
      if (!isApiMode()) {
        const next = readLocal(user).filter((l) => l.id !== id);
        writeLocal(user, next);
        setListings(next);
        return;
      }
      const res = await apiDeleteProperty(id);
      if (res.error) throw new Error(res.error);
      setListings((prev) => prev.filter((l) => l.id !== id));
    },
    [user]
  );

  return { listings, loading, error, refresh, create, update, remove };
}

/**
 * Shrink an uploaded photo before storing it (phone photos are several MB as data URLs).
 */
export function compressImageFile(file: File, maxSize = 1280, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please choose an image file."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That image could not be opened."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
