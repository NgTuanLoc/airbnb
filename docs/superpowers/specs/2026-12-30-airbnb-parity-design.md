# Closing the gap with airbnb.com

The user compared the site with airbnb.com (a signed-out tour of its public pages on 2026-12-30: home, search and its filters, a listing and its photo tour, an experience, a service, the host landing page, the help center) and asked for all of the gaps found to be closed ("please enhance all of that"), with the decisions left to us ("just make the decisions your own").

## Goals

The booking loop a guest and a host see on airbnb.com, on our own stack: search by dates with trip totals, listings that say what a stay is like and what cancelling costs, reviews only from real stays, hosts who approve requests and manage a calendar, and experiences and services that can be booked.

## Non-goals

Hotels, gift cards, referrals and credits, language and currency switching, travel insurance, AirCover claims: business features, large, and of little use to a demo. The homepage keeps its infinite-scroll grid (the user asked for it on 2026-12-25) instead of Airbnb's rows; the rows "Happening today / Tomorrow / This weekend" come to the experiences page with time slots (phase 6).

## Phases

Each phase is its own branch, built test first and fast-forwarded into local main (nothing is pushed). Each needs a restart of `aspire run` to run (new migrations, new API).

1. **Reviews from real stays** (below).
2. **Listing details**: what the host says about the stay: check-in window and checkout time, house rules (smoking, events, quiet hours), safety devices, minimum nights, weekly and monthly discounts, the neighborhood, the address and check-in instructions (private until booked); room labels on photos (up to 20) and a photo tour; the two-month calendar on the listing page.
3. **Cancellation policies**: Flexible, Moderate and Strict, refunds by the policy and the date (partial refunds through the payment service).
4. **Search by dates**: availability from Bookings, the trip total on every card ("Prices include all fees", discounts struck through), more filters (amenities, property type, Instant Book, self check-in, free cancellation, pets, Guest favorite), quick filters and a live count.
5. **Request to book and the host's calendar**: listings without Instant Book take requests the host accepts or declines within 24 hours; hosts block nights.
6. **Experiences and services you can book**: time slots, prices per guest or per group, a service's menu of offerings, an itinerary and a meeting point, paid like stays; their reviews come from those bookings.
7. **Listing extras**: highlights (from the listing's own data and reviews, not invented), the host's response time, co-hosts, "Report this listing" with the reports in the admin console.
8. **Phones**: map-first search with a list sheet, a bottom tab bar.
9. **Account and trips**: a profile (photo, about, languages, reviews written) and personal info; the trip page's address, check-in instructions, directions, message host and add to calendar; a footer whose links go somewhere.

## Phase 1: reviews from real stays

Today `POST /api/reviews` takes any author name and rating from anyone, and the review-reminder email links to a listing page with no review form. Airbnb lets only a guest whose stay ended review it, rates six categories besides the stars, and summarises them on the listing.

- **Who may review:** `POST /api/reviews` requires a session and names a booking: `{ bookingId, rating, cleanliness, accuracy, checkIn, communication, location, value, body }` (each rating 1–5, body 1–1000 characters). The booking decides the subject. Bookings answers through `Airbnb.Modules.Bookings.Contracts.IStayHistory`: the caller's booking (else 404, also for someone else's), confirmed (else 409 `not_reviewable`), checked out (409 `stay_not_finished`), at most 14 days ago (409 `review_window_closed`, as on Airbnb). One review per booking (a unique index; 409 `already_reviewed`). The author's name is the account's, never the body's.
- **Experience reviews** wait for experience bookings (phase 6): no booking can name an experience until then. The Experiences rating consumer stays as it is.
- **Storage:** reviews gain `BookingId`, `AuthorId` and the six category ratings, all null for the seeds' older shape. The seeds' stay reviews get category ratings near their stars, written into `reviews.json` and, for databases seeded before, by the migration from the same file.
- **The summary:** `GET /api/reviews/summary?subjectId=` → the count, the average, how many reviews gave each star, the average per category (over the reviews that rated them) and what guests mention most (topics matched by keywords: location, cleanliness, hospitality, comfort, getting around, quiet, view, kitchen, value, Wi-Fi), cached under the module's tag.
- **Mine:** `GET /api/reviews/mine` (session) → the caller's reviews with their booking ids, so the trips pages know what's reviewed.
- **The trip page** shows "How was your stay?" (overall stars, six categories, text) from checkout until 14 days after, then the review; the trips list marks a past stay to review. The reminder email links to the trip.
- **The listing page** shows the summary: the stars bar chart, the six categories and the mentions, above the review cards.

## Phase 2: listing details

Two branches: 2a, the stay's rules and arrival (below), and 2b, photos by room (up to 20), the photo tour (`/rooms/[id]/photos`) and a two-month calendar band in step with the reservation card.

Moved out, ruled: the cancellation policy goes to phase 3 and Instant Book to phase 5, the phases that change what they do. Showing a policy or a "request" badge before the app acts on it would promise what it doesn't do.

### 2a: the stay's rules and arrival

What the host says, on the Stays `Listing` (a migration: defaults for host listings, the seed listings' values from `listings.json`, as in phase 1):
- **Check-in and checkout**: check-in from an hour (default 15:00) until an hour or no limit ("Check-in after 3:00 PM"), checkout by an hour (default 11:00). Whole hours, 0–23; an end before the start is the next day.
- **House rules**: smoking and events, each allowed or not (default not), and quiet hours (from and until, both or neither). Pets and self check-in are amenities already ("Pets allowed", "Self check-in", in the data and the host form): the house rules read them rather than a second copy.
- **Safety**: four new amenities, as on Airbnb: Smoke alarm, Carbon monoxide alarm, Fire extinguisher, First aid kit. "Safety & property" lists those present and says "Smoke alarm not reported" or "Carbon monoxide alarm not reported" for a missing one.
- **Minimum stay**: 1 to 30 nights (stays are at most 30), default 1.
- **Discounts**: weekly for stays of 7 to 27 nights, monthly for 28 nights or more; whole percents, 0 to 50, default 0. The host form says which stays each covers. Ruled: a monthly stay gets only the monthly discount, so its line can be named from the nights alone.
- **The neighborhood**: up to 500 characters, under the map.
- **The address** (required, 5–200 characters) **and check-in instructions** (up to 1000): private. The public listing endpoints never include them; the host's own do (`/api/host/listings`, and a new `GET /api/host/listings/{id}` the edit form reads). `GET /api/bookings/{id}` adds `arrival` (the address and the instructions) for a confirmed booking, to its guest and its host, through `IListingLookup.FindArrivalAsync`.

Bookings:
- **Minimum stay**: `BookingRefusal` refuses a shorter stay, quote and booking alike: "This place has a 3-night minimum".
- **Discounts**: the discount is the percent of the nights' subtotal, rounded to whole dollars; the service fee (14%) is on the discounted nights; the total is the nights less the discount, plus cleaning and service. The booking keeps its discount, and its breakdown shows "Weekly stay discount" or "Monthly stay discount" as a negative line after the nights. `ListingBookingInfo` gains the minimum and the two discounts.

Seeds, by rules written once into `listings.json`: a villa has a 3-night minimum, another place from $400 a night 2, the rest 1 (the API tests book l13–l16 for a night); check-in from 14:00 to 16:00, until 20:00–22:00 where the host lets guests in and no limit with self check-in; checkout 10:00 to 12:00; quiet hours at about half; events at the large villas; safety devices at most places (some without a smoke or carbon monoxide alarm); weekly discounts of 0–15% at most places, monthly ones 10 points more; a neighborhood text per city; the address a real street in the listing's area, without a house number; instructions by how guests get in.

Frontend:
- **Things to know**: House rules (check-in, checkout, guests, self check-in, pets, smoking, events, quiet hours), Safety & property, and the cancellation text as today.
- **The reservation card** says "Minimum stay: N nights"; its calendar greys out check-out days inside the minimum, and a shorter stay from the URL keeps only its check-in, as booked nights do. The discount line comes with the quote; a negative amount reads "-$66". The card shows its breakdown with the booking page's component.
- **Where you'll be**: the neighborhood text under the map.
- **The host form**: a fifth step, "House rules & arrival" (check-in, checkout, smoking, events, quiet hours, check-in instructions); the address and the neighborhood on "Location & size"; the minimum stay and the discounts on "Price & review"; the safety amenities with the others.
- **The trip page**, once the booking is confirmed: "Getting there", with the address, the check-in and checkout times and the instructions.
- k6's booking scenarios pick stays the listing's minimum allows.

### 2b: photos by room, the photo tour and the calendar band

- **Rooms:** a photo may name its room, from a fixed list in tour order: Living room, Kitchen, Dining area, Bedroom, Bathroom, Workspace, Exterior, Patio, Pool, Garden, View. `photoRooms` runs beside `photos` (same length, "" for none). The API checks it ("Pick a listed room for each photo") and serves it on every listing; a host listing saved before it gets "" for each photo. The seeds' 300 photos were labeled by looking at them (2026-12-30), in `listings.json` and, for databases seeded before, by the migration from the same file.
- **Up to 20 photos** a listing (was 5). The listing page's mosaic still shows the first five.
- **Host form:** under the photo picker, each picked photo in order with its room ("No room" first) and the cover marked.
- **The photo tour** (`/rooms/[id]/photos`, linked from "Show all photos"): a row of room tiles (the room's first photo and its name, linking to its section), then a section per room in tour order, photos without a room last under "Additional photos" (alone, it is just "Photos"). A photo opens the full-screen viewer at that photo; Back returns to the listing.
- **The calendar band:** after the amenities, "N nights in City" with the dates, or "Select check-in date" / "Select checkout date" with the minimum stay, two months side by side, and "Clear dates". It shares the reservation card's state (a provider around the page's two columns), so dates picked in either show in both. From lg up only: two months need the width, and below it the card's calendar is right beside or above.
