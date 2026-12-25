# Production-like seed data: design

**Why:** the site read as a demo. Covers didn't match their titles (l15 "Forest cabin with hot tub" was a 3D-printed skull), all 16 homes shared four interior photos and the same amenities, 34 stay reviews used 4 texts, and review counts claimed reviews that didn't exist.

## Data

| | Before | Now |
|---|---|---|
| Homes | 16 in 6 cities | 60 in 12 cities, 5 each |
| Experiences / services | 12 / 12 | 30 / 24 |
| Hosts | 16 | 41 |
| Reviews | 37 (7 texts, all 5★) | 635, all different, by 120 people |

- New cities: Rome, Paris, Ubud, Tulum, Queenstown, Cape Town (also in both host option lists). l1–l16 keep their ids, titles, prices and hosts.
- Every home has five photos that match it and are used nowhere else, its own description and amenities (23 kinds), and its own place on the map.
- Ratings and review counts are what the seeded reviews add up to. Most reviews give 5★, some 4★ with a reason, two 3★. A home with 4.85 or more from at least 5 reviews is a guest favorite. l55 and e11 have no reviews yet, so the "New" state shows.
- Reviews fit their subject: the season, the host's name and what the description promises.
- No seeded bookings: they'd go stale, and they'd block nights that the browser tests book.
- The first 50 homes cover every city and category, because the assistant learns both from that page.

## Existing databases

`SeedData.InsertAsync` replaces a table's seeds when any of them is missing and otherwise does nothing. Host listings and submitted reviews stay, but a review given to a seed listing before the upgrade drops out of its count.
- Not chosen: filling empty tables only (existing databases would never change), and a migration per edit (the rows would live twice).
- Known limit: edited rows alone don't reach an existing database. Drop the volume, or version the files if that becomes a nuisance.

## Pages

What the richer data needed in order to show:
- The homepage shows 24 homes, then **Show more**. Listings are asked for 100 at a time (the API's most); nothing pages past that yet.
- Reviews show their stars and whole text, six at first, and the rest behind **Show all N reviews**. Service pages have reviews too, and an experience without any says so.
- The search map frames all results instead of the first one, and the gallery fills its grid with 2–4 photos.
- Experience and service cards show the city and rating, every amenity has an icon, descriptions keep their paragraphs, and one review is "1 review".
- The host form's photo gallery has twelve new pictures (the old one had the skull). A listing that uses an old one keeps it.
- New hosts and reviewers get a plain gradient as their avatar instead of a seeded person's face.

## Tests

- `SeedDataTests` (unit) keeps the files consistent with each other, since no foreign key can.
- `ReseedingTests` (API) covers the upgrade of a database with older seeds, and a restart that must change nothing.
