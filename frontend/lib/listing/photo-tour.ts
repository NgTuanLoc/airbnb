import { ROOM_OPTIONS } from "@/lib/host/options";

export interface TourPhoto {
  url: string;
  /** Its place among the listing's photos, where the viewer opens. */
  index: number;
}

export interface TourSection {
  room: string;
  photos: TourPhoto[];
}

/** A listing's photos room by room, in tour order; photos in no room come last. */
export function photoTour(photos: readonly string[], rooms: readonly string[]): TourSection[] {
  const known = new Set<string>(ROOM_OPTIONS);
  const tagged = photos.map((url, index) => ({ url, index, room: known.has(rooms[index] ?? "") ? rooms[index] : "" }));
  const inRooms = ROOM_OPTIONS.map((room) => ({ room: room as string, photos: tagged.filter((p) => p.room === room) }));
  const unplaced = tagged.filter((p) => p.room === "");
  const sections = inRooms.filter((section) => section.photos.length > 0);
  if (unplaced.length > 0)
    sections.push({ room: sections.length > 0 ? "Additional photos" : "Photos", photos: unplaced });
  return sections.map(({ room, photos: inSection }) => ({
    room,
    photos: inSection.map(({ url, index }) => ({ url, index })),
  }));
}
