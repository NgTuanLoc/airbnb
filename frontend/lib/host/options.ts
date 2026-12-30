import { CATEGORIES } from "@/lib/types";

export const HOST_LISTING_ID_PREFIX = "hl-";
export const MAX_PHOTOS = 20;

/** The rooms a photo can show, in the order the photo tour shows them; "" is none. */
export const ROOM_OPTIONS = [
  "Living room", "Kitchen", "Dining area", "Bedroom", "Bathroom", "Workspace", "Exterior", "Patio", "Pool", "Garden", "View",
] as const;

export const PROPERTY_TYPES = [
  "Entire home", "Entire cabin", "Entire villa", "Entire apartment", "Entire loft", "Entire cottage", "Tiny home", "Private room",
] as const;

export const HOST_CATEGORIES: string[] = CATEGORIES.filter((category) => category !== "All");

export const AMENITY_OPTIONS = [
  "Wifi", "Kitchen", "Free parking", "Self check-in", "Air conditioning", "Heating", "Washer", "Dryer", "TV", "Workspace",
  "Pool", "Hot tub", "Sauna", "Indoor fireplace", "Fire pit", "Patio or balcony", "BBQ grill", "Outdoor shower",
  "Beach access", "Lake access", "Breakfast", "EV charger", "Pets allowed",
  "Smoke alarm", "Carbon monoxide alarm", "Fire extinguisher", "First aid kit",
] as const;

// Homes and rooms no seed listing shows, on images.unsplash.com (which next.config.ts allows for next/image and the API
// accepts).
export const PHOTO_OPTIONS: readonly string[] = [
  "photo-1542718610-a1d656d1884c", // a cabin at sunset
  "photo-1776757845431-87e426f718a4", // a flint cottage
  "photo-1576941089067-2de3c901e126", // a white house
  "photo-1564013799919-ab600027ffc6", // a villa with a pool
  "photo-1616047006789-b7af5afb8c20", // living rooms
  "photo-1583847268964-b28dc8f51f92",
  "photo-1617098900591-3f90928e8c54", // bedrooms
  "photo-1560185893-a55cbc8c57e8",
  "photo-1600489000022-c2086d79f9d4", // kitchens
  "photo-1484154218962-a197022b5858",
  "photo-1552321554-5fefe8c9ef14", // a bathroom
  "photo-1604014237800-1c9102c219da", // a terrace
].map((id) => `https://images.unsplash.com/${id}?w=1200&q=80`);

export interface HostCity {
  id: string;
  name: string;
  country: string;
  lat: number;
  lng: number;
}

// The cities the site knows, with coordinates so host listings get a map pin without geocoding.
export const HOST_CITIES: readonly HostCity[] = [
  { id: "wilmington", name: "Wilmington", country: "USA", lat: 34.22, lng: -77.94 },
  { id: "athens", name: "Athens", country: "Greece", lat: 37.98, lng: 23.72 },
  { id: "aspen", name: "Aspen", country: "USA", lat: 39.19, lng: -106.82 },
  { id: "malibu", name: "Malibu", country: "USA", lat: 34.03, lng: -118.69 },
  { id: "kyoto", name: "Kyoto", country: "Japan", lat: 35.01, lng: 135.77 },
  { id: "lisbon", name: "Lisbon", country: "Portugal", lat: 38.72, lng: -9.14 },
  { id: "rome", name: "Rome", country: "Italy", lat: 41.9, lng: 12.48 },
  { id: "paris", name: "Paris", country: "France", lat: 48.86, lng: 2.34 },
  { id: "ubud", name: "Ubud", country: "Indonesia", lat: -8.51, lng: 115.26 },
  { id: "tulum", name: "Tulum", country: "Mexico", lat: 20.21, lng: -87.46 },
  { id: "queenstown", name: "Queenstown", country: "New Zealand", lat: -45.02, lng: 168.69 },
  { id: "cape-town", name: "Cape Town", country: "South Africa", lat: -33.95, lng: 18.46 },
];
