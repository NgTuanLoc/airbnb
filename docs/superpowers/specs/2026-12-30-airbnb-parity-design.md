# Closing the gap with airbnb.com

The user compared the site with airbnb.com (a signed-out tour of its public pages on 2026-12-30: home, search and its filters, a listing and its photo tour, an experience, a service, the host landing page, the help center) and asked for all of the gaps found to be closed ("please enhance all of that"), with the decisions left to us ("just make the decisions your own").

## Goals

The booking loop a guest and a host see on airbnb.com, on our own stack: search by dates with trip totals, listings that say what a stay is like and what cancelling costs, reviews only from real stays, hosts who approve requests and manage a calendar, and experiences and services that can be booked.

## Non-goals

Hotels, gift cards, referrals and credits, language and currency switching, travel insurance, AirCover claims: business features, large, and of little use to a demo. The homepage keeps its infinite-scroll grid (the user asked for it on 2026-12-25) instead of Airbnb's rows; the rows "Happening today / Tomorrow / This weekend" come to the experiences page with time slots (phase 6).

## Phases

Each phase is its own branch, built test first and fast-forwarded into local main (nothing is pushed). Each needs a restart of `aspire run` to run (new migrations, new API).

1. **Reviews from real stays** (below).
2. **Listing details**: what the host says about the stay: check-in window and checkout time, self check-in method, house rules (pets, smoking, events, quiet hours), safety devices, cancellation policy, Instant Book, minimum nights, weekly and monthly discounts, the neighbourhood, the address and check-in instructions (private until booked); room labels on photos (up to 20) and a photo tour; the two-month calendar on the listing page.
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
