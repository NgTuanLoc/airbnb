import { CATEGORIES } from "@/lib/types";

export const HOST_LISTING_ID_PREFIX = "hl-";
export const MAX_PHOTOS = 5;

export const PROPERTY_TYPES = [
  "Entire home", "Entire cabin", "Entire villa", "Entire apartment", "Entire cottage", "Tiny home", "Private room",
] as const;

export const HOST_CATEGORIES: string[] = CATEGORIES.filter((category) => category !== "All");

export const AMENITY_OPTIONS = [
  "Wifi", "Kitchen", "Free parking", "Self check-in", "Air conditioning", "Washer", "Pool", "Hot tub", "Workspace", "Pets allowed",
] as const;

// Seed listings' cover photos, on images.unsplash.com (which next.config.ts allows for next/image and the API accepts).
export const PHOTO_OPTIONS: readonly string[] = [
  "photo-1449158743715-0a90ebb6d2d8",
  "photo-1502005229762-cf1b2da7c5d6",
  "photo-1505693416388-ac5ce068fe85",
  "photo-1512917774080-9991f1c4c750",
  "photo-1518780664697-55e3ad937233",
  "photo-1475087542963-13ab5e611954",
  "photo-1493809842364-78817add7ffb",
  "photo-1502086223501-7ea6ecd79368",
  "photo-1499793983690-e29da59ef1c2",
  "photo-1510798831971-661eb04b3739",
  "photo-1521401830884-6c03c1c87ebb",
  "photo-1416331108676-a22ccb276e35",
].map((id) => `https://images.unsplash.com/${id}?w=800&q=80`);

export interface HostCity {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
}

// The six cities the site knows, with coordinates so host listings get a map pin without geocoding.
export const HOST_CITIES: readonly HostCity[] = [
  { id: "wilmington", name: "Wilmington", country: "USA", lat: 34.22, lng: -77.94 },
  { id: "athens", name: "Athens", country: "Greece", lat: 37.98, lng: 23.72 },
  { id: "aspen", name: "Aspen", country: "USA", lat: 39.19, lng: -106.82 },
  { id: "malibu", name: "Malibu", country: "USA", lat: 34.03, lng: -118.69 },
  { id: "kyoto", name: "Kyoto", country: "Japan", lat: 35.01, lng: 135.77 },
  { id: "lisbon", name: "Lisbon", country: "Portugal", lat: 38.72, lng: -9.14 },
];
