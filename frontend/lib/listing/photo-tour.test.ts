import { describe, expect, test } from "vitest";
import { photoTour } from "./photo-tour";

describe("photoTour", () => {
  test("groups photos by room in tour order, keeping each photo's place in the listing", () => {
    const tour = photoTour(["a", "b", "c", "d", "e"], ["Exterior", "Living room", "Kitchen", "Bedroom", "Living room"]);

    expect(tour).toEqual([
      {
        room: "Living room",
        photos: [
          { url: "b", index: 1 },
          { url: "e", index: 4 },
        ],
      },
      { room: "Kitchen", photos: [{ url: "c", index: 2 }] },
      { room: "Bedroom", photos: [{ url: "d", index: 3 }] },
      { room: "Exterior", photos: [{ url: "a", index: 0 }] },
    ]);
  });

  test("photos in no room come last as additional photos", () => {
    expect(photoTour(["a", "b"], ["", "Kitchen"])).toEqual([
      { room: "Kitchen", photos: [{ url: "b", index: 1 }] },
      { room: "Additional photos", photos: [{ url: "a", index: 0 }] },
    ]);
  });

  test("a photo in a room the list no longer has still shows, in none", () => {
    expect(photoTour(["a"], ["Attic"])).toEqual([{ room: "Photos", photos: [{ url: "a", index: 0 }] }]);
  });

  test("a listing with no rooms named is just its photos, rooms missing counting as none", () => {
    expect(photoTour(["a", "b"], [])).toEqual([
      {
        room: "Photos",
        photos: [
          { url: "a", index: 0 },
          { url: "b", index: 1 },
        ],
      },
    ]);
  });
});
