# The backend owns host listings, host profiles and wishlists

Item #7 of the architecture review of 2026-12-22.

## Why

The Next server keeps host listings, host profiles and wishlists in memory, in both data modes:
- A restart loses them.
- The backend can't price a host listing, so the Next server vouches for one with a quote signed by a shared key (`X-Quote-Key`).
- Search appends host listings to page 1 (`combined.ts`), so the API's paging never counts them.

After this change the API owns all three, every listing is priced by Bookings from Stays, and the quote key is gone.

## What changes

**Stays: host listings** are rows of `stays.listings`:
- `IsListed`, default true.
- `CityId`, set for host listings only.
- Ids are `hl-` + a version-7 GUID, so an id sorts by creation.
- The endpoints are below. All need a session, and the caller must own the listing they change (404 otherwise).

| Endpoint | Answers |
|---|---|
| `GET /api/host/listings` | the caller's listings, any status, newest first |
| `POST /api/host/listings` | 201, creates a listing |
| `PUT /api/host/listings/{id}` | updates it and keeps its status |
| `PATCH /api/host/listings/{id}/status` | `{ status: "listed" \| "unlisted" }` |

- **Input:** the frontend's `hostListingInputSchema` rules: lengths, ranges, baths in steps of 0.5, property type, category, city and amenities from fixed lists, and photos unique.
  - Each photo is an `https://images.unsplash.com/` URL or an upload (`/api/photos/<32 hex>`).
  - The six host cities, with coordinates, are a static list in Stays. The pin is the city plus a random offset of up to ±0.02°, stored, and redrawn only when the city changes.
- **Search** leaves unlisted listings out. `GET /api/listings/{id}` returns any status, and `ListingDto` carries `status` and `cityId`.
- **Caching:** writes clear the `stays` cache tag.
- **The host's profile:** creating a listing first calls `IHostProfiles.EnsureAsync(userId, name)`, from a new `Airbnb.Modules.Hosts.Contracts`. It inserts a `hosts.hosts` row for the user if there's none, with these defaults (the mock's):
  - the default avatar
  - not a superhost
  - 100% response rate
  - joined this year
  
  It then clears that host's cache entry.

**Wishlists:** a new module, `Airbnb.Modules.Wishlists`, schema `wishlists`, with no Contracts.
- One table, with `ListingIds` as a `text[]`.
- Every endpoint needs a session and sees only the caller's lists (404 otherwise):

| Endpoint | Answers |
|---|---|
| `GET /api/wishlists` | the caller's lists, newest first |
| `POST /api/wishlists` | `{ name, listingId? }`, 201 |
| `GET /api/wishlists/{id}` | one list |
| `POST /api/wishlists/{id}/listings` | `{ listingId }`; adding a listing twice does nothing |
| `DELETE /api/wishlists/saved/{listingId}` | removes the listing from every list of the caller, 204 |

- A name is 1–50 characters once trimmed.
- A listing must exist (`IListingLookup.ExistsAsync`).

**Bookings:**
- Prices every listing through `IListingLookup`. `ListingBookingInfo` gains `IsListed`, and an unlisted listing is refused: "This place isn't taking bookings right now".
- The quote input, `X-Quote-Key`, `Bookings:QuoteKey` and the AppHost's `bookings-quote-key` are deleted.
- New public `GET /api/listings/{id}/quote?checkIn&checkOut&guests` answers `{ listingId, title, checkIn, checkOut, nights, available, priceBreakdown }`, as the Next route does today:
  - the booking's date rules and refusals (400)
  - 404 for an unknown listing
  - `available` is false when a pending or confirmed stay shares a night

**Assistant:** `Assistant:CatalogUrl` is the API, which now serves everything its tools read.

**Frontend (api mode):**
- `getRepositories()` uses HTTP repositories for host listings and wishlists, with the session as the bearer through one shared helper. It no longer combines the catalog with in-memory host data.
- The booking route sends no quote.
- The quote route relays to the API.
- Mock mode keeps its in-memory stores until #6 deletes it.

## Rulings

- **Uploaded photos:** the backend checks their format only. The Next routes still check that an upload is processed and the host's own (`checkUploadedPhotos`).
  - Cost if wrong: a direct API client can show a foreign or broken image on its own listing (the image endpoint is public).
  - Upgrade: a Media contract for photo status.
- **The option lists:** cities, categories, property types and amenities are duplicated, once in the form and once in Stays' validation; the backend is the authority.
- **The reservation card and `/book`** keep the TypeScript price math until #6 removes the mock mode. Both copies are pinned to the same cases (`BookingPricingTests`).
- **Wishlist writes** load, change and save. Two simultaneous changes by one user to one list can lose one (ponytail: an atomic `array_append` if that ever matters).
- **Search** still shows the first 50 results. The API's `meta` now counts host listings, but no page asks for more.
- **Host profiles in the frontend:** `AppRepositories.hostProfiles` stays, optional and mock-only, until #6 deletes the mock mode. The create route calls it when it's there, so `hostListings.create(hostId, input)` and the tests that use it stay as they are.
