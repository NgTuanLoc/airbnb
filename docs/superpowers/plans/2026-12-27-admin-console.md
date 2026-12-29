# Admin console Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A separate operator console, `admin/`: a .NET 11 backend that signs the operator in and forwards read-only calls, and a React 19 single-page app showing live activity, rooms, bookings, income and accounts.

**Architecture:** Read-only admin endpoints in the API's Stays, Bookings and Identity modules (behind `X-Admin-Key`, in their own OpenAPI document) and a daily-counts endpoint in the audit service. The console's backend (`admin/src/Airbnb.Admin`) holds the keys, keeps an HttpOnly session cookie and forwards GETs; the SPA (`admin/web`) talks only to it, through the Vite dev server's `/api` proxy. The AppHost runs both under `aspire run`.

**Tech Stack:** ASP.NET Core minimal APIs (.NET 11), EF Core + Npgsql, xUnit v3 + Testcontainers; React 19.3, Vite 8, TypeScript 7.1, oxlint, Tailwind CSS 4.3, TanStack Router + Query 5, Recharts 3, lucide-react, zod 4, orval, Vitest 5, Testing Library, Playwright + axe.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-console-design.md`

## Global Constraints

- Every call the console makes upstream is a GET; the browser holds only the HttpOnly session cookie, never a key.
- The console never reads another module's tables: data comes from the owners' HTTP endpoints.
- Admin endpoints: route group `/api/admin`, `WithGroupName("admin")`, document `/openapi/admin.json`, never in `v1`.
- Admin key: header `X-Admin-Key` = setting `Admin:Key`; fixed-time compare; 404 envelope `"Not Found"` when not configured, 401 envelope `"Send the admin key"` when wrong.
- Lists: `Paging.ToPageAsync`, `limit` 1–100 (default 50), `page` 1–100000; `ids` a comma list of at most 100 (more is a 400).
- Income and daily counts: `from` < `to`, at most 400 days apart, IANA `timeZone` (default `UTC`), `interval` `day`/`week`/`month` (default `day`); anything else is a 400 with the reason.
- Backend: port 5301 (launch profile `http`); cookie `admin_session`, HttpOnly, SameSite Strict, Secure when the request is, 8 h sliding, 401 instead of a redirect; sign-in 10 tries a minute per client address, 429 past it; health checks 2 s each, no retries; services `api`, `audit`, `payments`, `payment-provider`, `notifications`, `chat`, `assistant`.
- SPA: `admin-web` on port 3001; feed polls every 5 s, service lights every 15 s; no Radix/shadcn; React Compiler off.
- Tokens (light / dark): ink `#1c2433`/`#e8ecf2`, slate `#5b6576`/`#98a2b3`, paper `#ffffff`/`#1a1f28`, canvas `#f5f6f8`/`#12161d`, rule `#e2e5ea`/`#2a3140`, pulse `#e31c5f`/`#ff5c82`. Data slots 1–3 light `#257de0 #f47230 #00b894`, dark `#338ced #e76624 #00a888`. Status good `#0aac23`, warning `#fbb315`, serious `#f18a59`, critical `#dc3c3d`, always with an icon and a word.
- Type: Instrument Sans (`@fontsource-variable/instrument-sans`) at 12/13/14/16/20/28/48 px, weights 400/500/600; tabular figures only in table columns and axes; sentence case, no capitals for labels.
- Layout: 232 px rail, content up to 1200 px, panels paper + hairline + 12 px corners, no shadows; below 1024 px a top bar whose menu opens the rail in a `<dialog>`.
- Sign-in copy: "Sign in to Admin", "Password", "The AppHost generates it: admin-password, among the parameters in the Aspire dashboard.", "Sign in", "That password isn't right.", "Too many tries. Wait a minute, then try again."
- Repo rules: TDD (watch each test fail); package versions only in `Directory.Packages.props`; warnings are errors; tests pass `TestContext.Current.CancellationToken`; module types stay `internal` (only `<Name>Module` is public); components take `Readonly<...>` props; no nested ternaries; async handlers as `onClick={() => void fn()}`; Sonar at zero issues (`// NOSONAR: why` for a false positive); conventional commits ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; never push.
- Local runs: `MSBUILDDISABLENODEREUSE=1`; `TESTCONTAINERS_RYUK_DISABLED=true` on the command line only; `VITEST_MAX_WORKERS=4`; heavy jobs one at a time; never the full `Airbnb.AppHost.Tests` while the user's stack may be up.

## Review Focus

- A sign-in link whose `next` leaves the console (`//evil.example`, `https://evil.example`, `javascript:`): the operator lands on `/`, never off-site. (Task 8)
- A day on a daylight-saving change (America/New_York, 2026-03-08, 23 hours): one bucket for the local day, never two or none. (Task 3)
- Search text with `%`, `_` or mixed case: matched literally and case-insensitively, never as a wildcard. (Task 1)
- No bookings at all (the seed has none) and a previous period of zero: zeros, "+0"-style differences and "—" for an average, never `NaN` or `Infinity`. (Task 11)
- An entry whose names can't be found (a released booking is deleted; an unknown actor): still a plain sentence, without a link, never a crash. (Task 10)

---

### Task 1: The admin key, the admin document, and rooms

**Files:**
- Create: `backend/src/Airbnb.SharedKernel/AdminKey.cs`, `backend/src/Airbnb.SharedKernel/IdListAttribute.cs`
- Create: `backend/src/Modules/Stays/Airbnb.Modules.Stays/Features/AdminListings/AdminListings.{Request,Handler,Endpoint}.cs`
- Modify: `backend/src/Modules/Stays/Airbnb.Modules.Stays/StaysModule.cs` (register `AdminListings.Handler`, add `MapStaysAdminEndpoints`)
- Modify: `backend/src/Airbnb.Api/Program.cs:47-57` (two documents), `:112-122` (the admin group)
- Test: `backend/tests/Airbnb.Api.Tests/Admin/{AdminRequests,AdminKeyTests,AdminListingsTests,AdminContractTests}.cs`
- Create (by the contract test): `admin/web/src/api/api.openapi.json`

**Interfaces:**
- Produces: `public static class AdminKey { const string Header = "X-Admin-Key"; const string Setting = "Admin:Key"; static RouteGroupBuilder RequireAdminKey(this RouteGroupBuilder group); }`
- Produces: `public sealed class IdListAttribute : ValidationAttribute { const int Max = 100; static string[] Parse(string? ids); }` (split on `,`, trim, drop empties, distinct; invalid past 100, message "takes at most 100 ids")
- Produces: `public static IEndpointRouteBuilder MapStaysAdminEndpoints(this IEndpointRouteBuilder admin)` → `GET /listings` under the group, answering `ApiResponse<IReadOnlyList<ListingDto>>` with `PageMeta`.
- Produces (tests): `internal static class AdminRequests { const string Key = "test-admin-key"; static WebApplicationFactory<Program> WithAdminKey(this WebApplicationFactory<Program> factory, string? key = Key); static Task<HttpResponseMessage> GetAsync(HttpClient client, string path, string? key = Key); static Task<(JsonElement Data, JsonElement Meta)> PageAsync(HttpClient client, string path); }`
- Produces: `admin/web/src/api/api.openapi.json` (the `admin` document).

- [ ] **Step 1: Write the failing tests**

`AdminKeyTests` (`new ApiFactory(infrastructure)` with and without `WithAdminKey`):
```csharp
[Fact] public async Task Without_a_configured_key_the_admin_endpoints_are_not_found()
// GET /api/admin/listings with any key → 404, body == Envelope.Error(response, "Not Found")
[Fact] public async Task A_wrong_or_missing_key_is_401()
// key "nope" → 401, Envelope.Error(response, "Send the admin key"); no header → 401
[Fact] public async Task The_right_key_reads()
// → 200, success true, meta.limit 50
[Fact] public async Task The_site_document_has_no_admin_paths()
// GET /openapi/v1.json → no path starts with "/api/admin"; GET /openapi/admin.json → only "/api/admin/..." paths
```
`AdminListingsTests` (a fresh host per test through `AuthHelpers.RegisterAsync` + `HostListingRequests.CreateAsync` with a unique title such as `$"Admin room {Guid.NewGuid():N}"`):
```csharp
[Fact] public async Task Search_matches_title_or_city_in_any_case()
// search = the title upper-cased → exactly that listing; search=LISBON&hostId={host} → both of the host's
[Fact] public async Task A_search_takes_percent_and_underscore_literally()
// search=%25 and search=_ with hostId={host} → total 0
[Fact] public async Task Status_and_host_filter_and_page()
// two listings, PATCH /api/host/listings/{id}/status {status:"unlisted"} on one;
// hostId&status=unlisted → that one, status "unlisted"; hostId&limit=1&page=2 → 1 item, meta {total 2, page 2, limit 1}
[Fact] public async Task Ids_answer_in_catalog_order()
// ids=l2,l1 → ["l1","l2"]
[Fact] public async Task More_than_100_ids_or_an_unknown_status_is_400()
// ids = 101 distinct ids → 400 success false; status=archived → 400
```
`AdminContractTests.The_committed_admin_contract_is_current`: as `ApiContractTests`, against `/openapi/admin.json` and `../../../../admin/web/src/api/api.openapi.json` (from the test file's folder); the message says to run `npm run api:generate` in `admin/web`.

- [ ] **Step 2: Run them and watch them fail**

Run: `MSBUILDDISABLENODEREUSE=1 TESTCONTAINERS_RYUK_DISABLED=true dotnet test --project backend/tests/Airbnb.Api.Tests --filter-namespace "Airbnb.Api.Tests.Admin"`
Expected: build errors (`AdminKey`, `MapStaysAdminEndpoints` missing), then 404s for `/api/admin/listings`.

- [ ] **Step 3: Implement**

- `RequireAdminKey`: `group.AddEndpointFilter`; reads `IConfiguration` from `RequestServices`; the same answers and compare as `RebuildListingViews.Map`.
- Program.cs: extract the schema transformer into a local `static void Configure(OpenApiOptions options)`; `AddOpenApi("v1", Configure)` and `AddOpenApi("admin", o => { Configure(o); o.ShouldInclude = d => d.GroupName == "admin"; })` (the default `ShouldInclude` also takes group-less endpoints). After the site's modules: `var admin = api.MapGroup("/admin").WithGroupName("admin").RequireAdminKey(); admin.MapStaysAdminEndpoints();`.
- `AdminListings.Query(Search [StringLength(100)], Status [AllowedValues(null, ListingDto.Listed, ListingDto.Unlisted)], HostId [StringLength(64)], Ids [IdList], Page, Limit)` as `SearchListings.Query` does `Page`/`Limit`. Handler (no cache: the console wants it fresh): search with `ToLower().Contains(term)` on title and city (translates to `strpos`, so `%`/`_` are literal; the CA1862 pragma as in `SearchListings`), `IsListed` from status, `HostId`, `Id` in ids; `OrderBy(SortOrder).ThenBy(Id)`, `ListingDto.Projection`, `ToPageAsync`.

- [ ] **Step 4: Run the tests and see them pass**

Run: the Step 2 command, then once more (the contract test rewrites `api.openapi.json` on its first run and passes on the second).
Expected: all pass; `admin/web/src/api/api.openapi.json` exists with `/api/admin/listings`.

- [ ] **Step 5: Commit**

```bash
git add backend admin/web/src/api/api.openapi.json
git commit -m "feat(api): admin endpoints behind a key, starting with rooms"
```

### Task 2: Bookings for the console

**Files:**
- Create: `backend/src/Modules/Bookings/Airbnb.Modules.Bookings/Features/AdminBookings/AdminBookings.{Request,Response,Handler,Endpoint}.cs`
- Modify: `backend/src/Modules/Bookings/Airbnb.Modules.Bookings/BookingsModule.cs`, `backend/src/Airbnb.Api/Program.cs` (`admin.MapBookingsAdminEndpoints()`)
- Test: `backend/tests/Airbnb.Api.Tests/Admin/AdminBookingsTests.cs`

**Interfaces:**
- Consumes: `AdminKey`, `IdListAttribute`, `AdminRequests` (Task 1); `BookingRequests.Factory/HostListingAsync/BookAsync/Stay/RandomMonth`.
- Produces: `public static IEndpointRouteBuilder MapBookingsAdminEndpoints(this IEndpointRouteBuilder admin)` → `GET /bookings` answering `ApiResponse<IReadOnlyList<AdminBookingDto>>`.
- Produces: `internal sealed record AdminBookingDto(string Id, string ListingId, string ListingTitle, string HostId, string GuestId, string GuestName, string GuestEmail, DateOnly CheckIn, DateOnly CheckOut, int Nights, int Adults, int Children, decimal NightlyPrice, decimal CleaningFee, decimal ServiceFee, decimal Total, string Status, DateTimeOffset CreatedAt, [JsonIgnore(WhenWritingNull)] DateTimeOffset? CancelledAt)`.

- [ ] **Step 1: Write the failing tests** (factory: `BookingRequests.Factory(infrastructure).WithAdminKey()`; a fresh host listing at 100 a night titled `$"Admin stay {Guid.NewGuid():N}"`, booked for 2 nights)

```csharp
[Fact] public async Task A_booking_reads_flat_with_its_room_title()
// listingId={id} → one item: listingTitle == title, guestName/guestEmail of the guest, nights 2, nightlyPrice 100,
// cleaningFee 75, serviceFee 28, total 303, status "confirmed", no cancelledAt
[Fact] public async Task Search_finds_a_booking_by_guest_name_email_or_room_title()
// search = title in lower case, = the guest's email upper-cased, = the guest's unique name → that booking
[Fact] public async Task Filters_and_newest_first()
// the same guest books the listing twice (two RandomMonth()s): guestId → both, newer first; status=pending → none;
// ids={first} → only the first
[Fact] public async Task A_cancelled_booking_shows_when()
// POST /api/bookings/{id}/cancel as the guest → status "cancelled", cancelledAt set
[Fact] public async Task An_unknown_status_is_400()
```

- [ ] **Step 2: Run and watch them fail**

Run: `... dotnet test --project backend/tests/Airbnb.Api.Tests --filter-class "*AdminBookingsTests"`
Expected: build error, then 404.

- [ ] **Step 3: Implement** the query record (`Status [AllowedValues(null, BookingStatus.Pending, …Confirmed, …Declined, …Cancelled)]`, `ListingId`, `GuestId`, `Ids [IdList]`, `Search [StringLength(100)]`, `Page`, `Limit`), search on `GuestName`/`GuestEmail`/`ListingTitle` lower-cased with `Contains`, `OrderByDescending(CreatedAt).ThenByDescending(Id)`, projected to `AdminBookingDto`, `ToPageAsync`.

- [ ] **Step 4: Run and see them pass** (Step 2 command; Task 1's contract test fails once and rewrites the document: rerun it).

- [ ] **Step 5: Commit** `feat(api): the console's booking list`

### Task 3: The income report

**Files:**
- Create: `backend/src/Modules/Bookings/Airbnb.Modules.Bookings/Features/IncomeReport/IncomeReport.{Request,Response,Handler,Endpoint,Buckets}.cs`
- Modify: `BookingsModule.cs` (map it in `MapBookingsAdminEndpoints`)
- Test: `backend/tests/Airbnb.UnitTests/Bookings/IncomeReportTests.cs`, `backend/tests/Airbnb.Api.Tests/Admin/AdminIncomeTests.cs`

**Interfaces:**
- Produces: `GET /api/admin/income?from&to&timeZone&interval&listingId` → `ApiResponse<IncomeReportDto>`.
- Produces: `internal sealed record IncomeReportDto(IncomeTotalsDto Totals, IReadOnlyList<IncomeBucketDto> Series, IReadOnlyList<TopListingDto> TopListings)`; `IncomeTotalsDto(decimal GrossBookings, decimal ServiceFees, int ConfirmedBookings, int Nights, int CancelledBookings)`; `IncomeBucketDto(DateOnly Start, decimal GrossBookings, decimal ServiceFees, int ConfirmedBookings)`; `TopListingDto(string ListingId, string Title, decimal GrossBookings, int ConfirmedBookings, int Nights)`.
- Produces: `internal sealed record IncomeRow(string ListingId, string ListingTitle, DateTimeOffset CreatedAt, decimal Total, decimal ServiceFee, int Nights)` and the pure `internal static IncomeReportDto IncomeReport.Build(IReadOnlyList<IncomeRow> rows, int cancelledBookings, DateTimeOffset from, DateTimeOffset to, TimeZoneInfo zone, string interval)`.
- Produces: `internal static bool IncomeReport.TryFindZone(string id, out TimeZoneInfo zone)`: true only when `TimeZoneInfo.TryConvertIanaIdToWindowsId(id, out _)` and `TimeZoneInfo.TryFindSystemTimeZoneById(id, out zone)` (IANA names, which Postgres also knows). Task 5 copies this rule.

- [ ] **Step 1: Write the failing unit tests** (`IncomeReportTests`, pure, no Docker)

```csharp
[Fact] public void Buckets_run_from_the_one_holding_from_to_the_last_starting_before_to_with_zeros()
// UTC, day, from 2026-06-01T00:00Z to 2026-06-04T00:00Z, no rows → starts [06-01, 06-02, 06-03], all zero
[Fact] public void A_booking_falls_on_its_local_day()
// America/New_York, day, from 2026-06-01T04:00Z to 2026-06-03T04:00Z; a row at 2026-06-02T03:00Z (June 1, 23:00 local)
// → bucket 2026-06-01 has gross = the row's total
[Fact] public void A_day_on_a_daylight_saving_change_is_one_bucket()
// America/New_York, day, from 2026-03-07T05:00Z to 2026-03-10T04:00Z → [03-07, 03-08, 03-09];
// rows at 2026-03-08T05:30Z and 2026-03-09T03:30Z both in 03-08
[Fact] public void Weeks_start_on_monday_and_months_on_the_first()
// week from Wed 2026-06-03 → first start Mon 2026-06-01; month from 2026-06-15 to 2026-08-02 → [06-01, 07-01, 08-01]
[Fact] public void Totals_and_the_top_ten_rooms_by_gross()
// 11 listings with different totals → 10 top listings, highest first, nights summed; totals sum every row;
// cancelledBookings passes through
```

- [ ] **Step 2: Run and watch them fail**

Run: `dotnet test --project backend/tests/Airbnb.UnitTests --filter-class "*IncomeReportTests"`
Expected: build error (`IncomeReport` missing).

- [ ] **Step 3: Implement `Build`.** Buckets by local date, never by adding hours:

```
local(t)        = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(t, zone).DateTime)
start(d)        = day: d; week: d minus ((7 + DayOfWeek - Monday) % 7) days; month: new DateOnly(d.Year, d.Month, 1)
first           = start(local(from)); last = local(to - 1 tick)
series          = first, next(first), … while ≤ last   (next = +1 day, +7 days, +1 month)
row → bucket    = start(local(row.CreatedAt))
```

- [ ] **Step 4: Run the unit tests and see them pass.**

- [ ] **Step 5: Write the failing endpoint tests** (`AdminIncomeTests`; factory = `BookingRequests.Factory(infrastructure).WithAdminKey()` plus a `MutableTimeProvider` registered as `TimeProvider`; a fresh listing per test, so `listingId` isolates it)

```csharp
[Fact] public async Task A_booking_counts_on_its_local_day()
// clock 2026-01-15T23:30Z; book 2 nights (total 303);
// from=2026-01-15T00:00Z&to=2026-01-17T00:00Z&timeZone=Asia/Tokyo&listingId → series starts [01-15, 01-16, 01-17],
// 01-16 gross 303 fees 28 confirmed 1; totals gross 303, nights 2; topListings[0].title == the listing's title
[Fact] public async Task A_cancelled_booking_is_not_income()
// book, cancel → totals confirmedBookings 0, grossBookings 0, cancelledBookings 1
[Theory] // each → 400 with the reason in error
[InlineData("from=2026-01-02T00:00Z&to=2026-01-01T00:00Z")]   // from not before to
[InlineData("from=2025-01-01T00:00Z&to=2026-02-06T00:00Z")]   // more than 400 days
[InlineData("from=2026-01-01T00:00Z&to=2026-01-02T00:00Z&timeZone=Mars/Olympus")]
[InlineData("from=2026-01-01T00:00Z&to=2026-01-02T00:00Z&interval=year")]
public async Task Refused_ranges(string query)
```

- [ ] **Step 6: Run and watch them fail** (`--filter-class "*AdminIncomeTests"`: 404).

- [ ] **Step 7: Implement the endpoint.** Refusals as 400 envelopes: "from must be before to", "The range is at most 400 days", `$"Unknown time zone: {timeZone}"`, "interval is day, week or month". Rows: confirmed bookings with `CreatedAt` in [from, to) (both `.ToUniversalTime()`: Npgsql writes only offset 0), optional `ListingId`, projected to `IncomeRow`; cancelled = count with `CancelledAt` in [from, to). Mark the in-memory grouping: `// ponytail: groups in .NET, fine for thousands of bookings in range; date_trunc(... AT TIME ZONE) in SQL past that`.

- [ ] **Step 8: Run both test classes and see them pass** (rerun the contract test once).

- [ ] **Step 9: Commit** `feat(api): an income report by day, week or month in a time zone`

### Task 4: Accounts for the console

**Files:**
- Create: `backend/src/Modules/Identity/Airbnb.Modules.Identity/Features/AdminAccounts/AdminAccounts.{Request,Response,Handler,Endpoint}.cs`
- Modify: `IdentityModule.cs` (`MapIdentityAdminEndpoints`), `Program.cs`
- Test: `backend/tests/Airbnb.Api.Tests/Admin/AdminAccountsTests.cs`

**Interfaces:**
- Produces: `public static IEndpointRouteBuilder MapIdentityAdminEndpoints(this IEndpointRouteBuilder admin)` → `GET /accounts` answering `ApiResponse<IReadOnlyList<AdminAccountDto>>`.
- Produces: `internal sealed record AdminAccountDto(string Id, string Name, string Email, DateTimeOffset JoinedAt, IReadOnlyList<string> SignInMethods)`: `"password"` first when `PasswordHash` is set, then each `ExternalLogin.Provider` by `CreatedAt`.

- [ ] **Step 1: Write the failing tests** (two accounts registered with a shared unique name part, `$"Ada {tag}"` and `$"Bob {tag}"`)

```csharp
[Fact] public async Task Search_by_name_or_email_newest_first()
// search={tag} → [Bob, Ada]; search = Ada's email upper-cased → [Ada]
[Fact] public async Task An_account_reads_with_its_sign_in_methods()
// ids={ada} → name, email, joinedAt within a minute of now, signInMethods ["password"]
[Fact] public async Task More_than_100_ids_is_400()
```

- [ ] **Step 2: Run and watch them fail** (`--filter-class "*AdminAccountsTests"`).

- [ ] **Step 3: Implement**: search on `Name`/`Email` lower-cased with `Contains`; `OrderByDescending(CreatedAt).ThenByDescending(Id)`; sign-in methods projected in the query (a correlated `ExternalLogins` subquery). Connected providers aren't exercised: the tests can't sign in through Google; the projection is one line.

- [ ] **Step 4: Run and see them pass** (rerun the contract test once).

- [ ] **Step 5: Commit** `feat(api): the console's account list`

### Task 5: Daily counts in the audit service

**Files:**
- Create: `services/audit/src/Airbnb.Audit/DailyCountsEndpoint.cs`
- Modify: `services/audit/src/Airbnb.Audit/Program.cs` (`app.MapDailyCounts();`)
- Test: `services/audit/tests/Airbnb.Audit.Tests/{DailyCountsTests,AuditContractTests}.cs`
- Create (by the contract test): `admin/web/src/api/audit.openapi.json`

**Interfaces:**
- Produces: `GET /entries/daily?from&to&timeZone` (header `X-Service-Key`) → `List<DailyCountDto>`, ordered by date then action; `public sealed record DailyCountDto(DateOnly Date, string Action, int Count)`.
- Produces: `admin/web/src/api/audit.openapi.json`.

- [ ] **Step 1: Write the failing tests** (`ServiceFixture`; each test uses its own action names, `$"test.daily-{Guid.NewGuid():N}"`, and reads only those rows)

```csharp
[Fact] public async Task Counts_are_per_local_day_and_action()
// publish a@2025-03-10T23:30Z, a@2025-03-11T01:00Z, b@2025-03-11T02:00Z; wait for 3 entries;
// from=2025-03-10T00:00Z&to=2025-03-12T00:00Z&timeZone=Asia/Tokyo → (03-11,a,2), (03-11,b,1);
// timeZone omitted (UTC) → (03-10,a,1), (03-11,a,1), (03-11,b,1)
[Theory] // the same four refusals as the income report, minus interval → 400
public async Task Refused_ranges(string query)
[Fact] public async Task Reading_takes_the_service_key() // none → 401
```
`AuditContractTests.The_committed_audit_contract_is_current`: `/openapi/v1.json` against `../../../../admin/web/src/api/audit.openapi.json`.

- [ ] **Step 2: Run and watch them fail**

Run: `MSBUILDDISABLENODEREUSE=1 TESTCONTAINERS_RYUK_DISABLED=true dotnet test --project services/audit/tests/Airbnb.Audit.Tests`
Expected: 404 for `/entries/daily`; the contract file missing.

- [ ] **Step 3: Implement** with `ServiceKey.Check`, the refusals (plain-string 400s like `/entries`; the time zone rule from Task 3), and one aggregate in SQL (the trail is the big table: sign-ins, k6):

```csharp
db.Database.SqlQuery<DailyCountDto>($"""
    SELECT ("OccurredAt" AT TIME ZONE {timeZone})::date AS "Date", "Action", count(*)::int AS "Count"
    FROM audit_entries WHERE "OccurredAt" >= {from.ToUniversalTime()} AND "OccurredAt" < {to.ToUniversalTime()}
    GROUP BY 1, 2 ORDER BY 1, 2
    """)
```
`.Produces<List<DailyCountDto>>()`, `.Produces<string>(400)`, `.Produces(401)`.

- [ ] **Step 4: Run and see them pass** (twice for the contract file).

- [ ] **Step 5: Commit** `feat(audit): daily counts per action in a time zone`

### Task 6: The console's backend: signing in

**Files:**
- Create: `admin/src/Airbnb.Admin/{Airbnb.Admin.csproj, Program.cs, Session.cs, appsettings.json, Properties/launchSettings.json}`
- Create: `admin/tests/Airbnb.Admin.Tests/{Airbnb.Admin.Tests.csproj, ConsoleFactory.cs, SessionTests.cs, ConsoleContractTests.cs}`, `admin/Airbnb.Admin.slnx`
- Modify: `Airbnb.slnx` (folders `/admin/src/`, `/admin/tests/`)
- Create (by the contract test): `admin/web/src/api/console.openapi.json`

**Interfaces:**
- Produces: `internal static class Session { const string CookieName = "admin_session"; const string SignInPolicy = "sign-in"; const int TriesPerMinute = 10; static void AddSession(this WebApplicationBuilder builder); static IEndpointRouteBuilder MapSession(this IEndpointRouteBuilder app); }`, `public sealed record SignInRequest(string Password)`, `public sealed record SessionDto(string SiteUrl)`.
- Produces: `POST /api/session` → 204 + cookie | 401 problem "That password isn't right." | 429; `GET /api/session` → 200 `SessionDto` | 401; `DELETE /api/session` → 204.
- Produces (tests): `public sealed class ConsoleFactory : WebApplicationFactory<Program>` with `const string Password = "correct-horse-battery"`, settings `Admin:Password`, `Admin:ApiKey = "test-api-key"`, `Admin:AuditKey = "test-audit-key"`, `Admin:SiteUrl = "http://site.test"`; `Task<HttpClient> SignedInClientAsync()`.

- [ ] **Step 1: Write the failing tests**

```csharp
[Fact] public async Task Signing_in_sets_an_http_only_strict_cookie()
// POST /api/session {password} → 204; Set-Cookie starts "admin_session=", contains "httponly", "samesite=strict"
[Fact] public async Task A_wrong_password_is_401_without_a_cookie()
// → 401, no Set-Cookie, the body's title "That password isn't right."
[Fact] public async Task The_session_names_the_site_once_signed_in()
// GET /api/session → 401 before; 200 {siteUrl:"http://site.test"} after
[Fact] public async Task Signing_out_ends_the_session()      // DELETE → 204; GET /api/session → 401
[Fact] public async Task The_eleventh_try_in_a_minute_is_429() // 10 wrong → 401 each; the 11th → 429
[Fact] public void Without_a_password_the_console_does_not_start()
// factory with Admin:Password "" → CreateClient throws InvalidOperationException naming Admin:Password
```
`ConsoleContractTests.The_committed_console_contract_is_current`: `/openapi/v1.json` against `../../../web/src/api/console.openapi.json`.

- [ ] **Step 2: Run and watch them fail**

Run: `MSBUILDDISABLENODEREUSE=1 dotnet test --project admin/tests/Airbnb.Admin.Tests`
Expected: build errors (no project yet).

- [ ] **Step 3: Implement.** csproj: Web SDK, `InternalsVisibleTo Airbnb.Admin.Tests`, `Microsoft.AspNetCore.OpenApi`, `Scalar.AspNetCore`, ServiceDefaults reference (as the audit service's csproj). Program: `AddServiceDefaults`, `AddProblemDetails`, `AddOpenApi`, `ForwardedHeaders.XForwardedFor` (loopback proxies only, as the API), `AddSession`, `MapDefaultEndpoints`, OpenAPI + Scalar in Development, `MapSession`. Session: cookie scheme per Global Constraints with `OnRedirectToLogin`/`OnRedirectToAccessDenied` setting 401/403; the password check compares SHA-256 hashes with `CryptographicOperations.FixedTimeEquals` (equal lengths, so nothing leaks the length); a fixed-window limiter partitioned by `RemoteIpAddress` (`TriesPerMinute`, one minute, 429); `[LoggerMessage]` lines "Operator signed in from {Address}" and "Wrong admin password from {Address}". `Admin:Password` missing → `InvalidOperationException("Set Admin:Password")` at startup. launchSettings: profile `http`, `http://localhost:5301`, Development.

- [ ] **Step 4: Run and see them pass** (twice for the contract file).

- [ ] **Step 5: Commit** `feat(admin): the console's backend signs the operator in`

### Task 7: The console's backend: forwarding and service lights

**Files:**
- Create: `admin/src/Airbnb.Admin/{Forwarding.cs, ServiceHealth.cs}`
- Modify: `admin/src/Airbnb.Admin/Program.cs`
- Test: `admin/tests/Airbnb.Admin.Tests/{FakeUpstream.cs, ForwardingTests.cs, ServicesTests.cs}`, `ConsoleFactory.cs`

**Interfaces:**
- Consumes: `ConsoleFactory`, `Session` (Task 6).
- Produces: `GET /api/admin/{**path}` → api `/api/admin/{path}{query}` + `X-Admin-Key`; `GET /api/audit/entries` and `/api/audit/entries/daily` → audit `/entries[/daily]{query}` + `X-Service-Key`; all `RequireAuthorization()`, `ExcludeFromDescription()`.
- Produces: `GET /api/services` → `List<ServiceStatusDto>`; `public sealed record ServiceStatusDto(string Name, string Status, int LatencyMs)`, `Status` one of `healthy`, `unhealthy`, `down`.
- Produces: `internal static class Forwarding { const string ApiClient = "api"; const string AuditClient = "audit"; static bool IsSafe(string path); }`, `internal static class ServiceHealth { const string Client = "health"; static readonly TimeSpan Timeout = TimeSpan.FromSeconds(2); }`.
- Produces (tests): `public sealed class FakeUpstream : HttpMessageHandler` recording `List<HttpRequestMessage> Requests` (with headers), answering from `Func<HttpRequestMessage, Task<HttpResponseMessage>>`; `ConsoleFactory` registers one per client name as the primary handler and sets `Services:{name}:http:0` so service discovery resolves.

- [ ] **Step 1: Write the failing tests**

```csharp
[Fact] public async Task Forwarding_adds_the_admin_key_and_the_query()
// GET /api/admin/listings?search=loft&page=2 → upstream saw GET /api/admin/listings?search=loft&page=2,
// X-Admin-Key test-api-key, no Cookie header; status, body and content type come back unchanged (e.g. 400 + JSON)
[Fact] public async Task Audit_reads_go_to_the_audit_service_with_its_key()
// /api/audit/entries?limit=5 → /entries?limit=5 + X-Service-Key test-audit-key; /api/audit/entries/daily?... likewise
[Fact] public async Task Forwarding_needs_a_session()                  // no cookie → 401, upstream untouched
[Fact] public async Task A_path_that_climbs_out_is_refused()
// raw "/api/admin/../accounts" (Uri with DangerousDisablePathAndQueryCanonicalization) → 400, upstream untouched
[Fact] public async Task Other_methods_are_refused()                   // POST /api/admin/listings → 405
[Fact] public async Task An_upstream_401_or_no_answer_is_502()        // fake 401 → 502; fake throws HttpRequestException → 502
[Fact] public async Task Services_are_healthy_unhealthy_or_down()
// api 200, audit 503, payments never answers → [api healthy, audit unhealthy, payments down];
// payments called once (no retries); the call returns in under 4 s
[Fact] public async Task Services_need_a_session()
```
Plus `Forwarding.IsSafe` cases: `"listings"` true, `"../x"`, `"a/../b"`, `".."` false.

- [ ] **Step 2: Run and watch them fail** (Task 6 command: 404s).

- [ ] **Step 3: Implement.** Named clients `api` (`http://api`) and `audit` (`http://audit`) keep ServiceDefaults' resilience; `health` gets `.RemoveAllResilienceHandlers()` and `Timeout = ServiceHealth.Timeout`. Forward: build `HttpRequestMessage(GET, path + Request.QueryString)` with only the key header; copy back status, body bytes and `Content-Type`; upstream 401 → 502; `HttpRequestException`/timeout → 502. Services: `Admin:Services` (`GetSection(...).Get<string[]>()`), `Task.WhenAll` of `GET http://{name}/health`, a `Stopwatch` each; 2xx healthy, other status unhealthy, exception or timeout down.

- [ ] **Step 4: Run and see them pass.**

- [ ] **Step 5: Commit** `feat(admin): the backend forwards reads and checks every service`

### Task 8: The SPA: scaffold, client, sign-in and the shell

**Files:**
- Create: `admin/web/{package.json, index.html, vite.config.ts, tsconfig.json, tsconfig.app.json, tsconfig.node.json, .oxlintrc.json, orval.config.ts, .gitignore}`
- Create: `admin/web/src/{main.tsx, router.tsx, index.css}`, `src/api/{client.ts, session.ts}`, `src/api/generated/**` (orval)
- Create: `src/components/{Layout.tsx, BrandMark.tsx, ServiceLights.tsx, ThemeSwitch.tsx, Panel.tsx, PageHeader.tsx}`, `src/pages/{SignIn.tsx, Placeholder.tsx}`
- Create: `src/test/{setup.ts, stub-api.ts, render.tsx}`
- Test: `src/api/client.test.ts`, `src/pages/SignIn.test.tsx`, `src/components/Layout.test.tsx`, `src/router.test.tsx`

**Interfaces:**
- Consumes: the three contract files (Tasks 1, 5, 6).
- Produces: `class Unauthorized extends Error`; `class ApiError extends Error { status: number }`; `getJson<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S>>` (401 → `Unauthorized`; other non-2xx → `ApiError` with the envelope's `error` or the status text; a shape the schema rejects → `ApiError("The answer had an unexpected shape")`); `getPage(path, envelopeSchema): Promise<{ items, total, page, limit }>`; `queryString(params: Record<string, string | number | undefined>): string` (drops `undefined` and `""`).
- Produces: `sessionQuery`, `servicesQuery` (`queryOptions`); `signIn(password): Promise<"ok" | "wrong" | "too-many">`; `signOut(): Promise<void>`.
- Produces: `createAppRouter(queryClient: QueryClient, history?: RouterHistory)`; an authenticated layout route `_console` whose `beforeLoad` ensures `sessionQuery` and turns `Unauthorized` into `redirect({ to: "/sign-in", search: { next } })`; the `QueryCache` `onError` does the same for 401s after the first load. Route paths and search schemas: `/` `{range: "7d"|"30d"|"90d" = "30d"}`, `/activity` `{category?: "accounts"|"rooms"|"bookings"}`, `/rooms` `{search?, status?: "listed"|"unlisted", page = 1}`, `/rooms/$id`, `/bookings` `{search?, status?, page = 1}`, `/bookings/$id`, `/income` `{range: "7d"|"30d"|"90d"|"12m" = "30d"}`, `/accounts` `{search?, page = 1}`, `/accounts/$id`, `/sign-in` `{next?: string}`. Pages not built yet render `Placeholder`.
- Produces: `safeNext(next: string | undefined): string` (only paths starting with one `/`; anything else is `/`).
- Produces (tests): `stubApi(routes: Record<string, unknown | ((url: URL, init?: RequestInit) => Response)>): { calls: URL[] }` (by pathname; unmatched → 404); `renderApp(path: string): { router, user }`.
- Produces: `<Panel title? actions? pending?>` (skeleton rows only while `pending`, a first load; a refetch keeps the old data at reduced opacity), `<PageHeader title purpose filters?>`, CSS tokens as Tailwind colors `ink slate paper canvas rule pulse slot1 slot2 slot3 good warning serious critical`, `data-theme` on `<html>` (`localStorage["admin-theme"]` = `system|light|dark`, set by an inline script in `index.html` before paint).

- [ ] **Step 1: Scaffold.** `package.json` from create-vite 9.4.2's react-ts template (`C:\Users\NCPC\AppData\Local\Temp\claude\e46d04b73380b1fc\ee49a0be-c371-4cc0-afa4-9c8e10ed09d3\scratchpad\cv`), plus the stack in Global Constraints at their current versions (`npm view`), scripts `dev` (`vite`), `build` (`tsc -b && vite build`), `lint` (`oxlint`), `typecheck` (`tsc -b`), `test` (`vitest run`), `e2e` (`playwright test`), `api:generate` (`orval`). `vite.config.ts`: react + tailwind plugins; `server.proxy["/api"] = { target: process.env.services__admin__http__0 ?? "http://localhost:5301", xfwd: true }`; `test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], exclude e2e }`. `orval.config.ts`: three inputs → `src/api/generated/{api,audit,console}`, `type: "zod"`, `clean: true`. `npm install`, `npm run api:generate`.
- [ ] **Step 2: Write the failing tests**

```ts
// client.test.ts
test("parses an answer with its schema")
test("a 401 throws Unauthorized")
test("an envelope's error becomes the ApiError message")          // 400 {success:false,error:"Bad ids"} → "Bad ids"
test("a shape the schema rejects is an ApiError, not a crash")
// SignIn.test.tsx
test("a wrong password says so")                                    // 401 → "That password isn't right."
test("too many tries says to wait")                                 // 429 → "Too many tries. Wait a minute, then try again."
test("signing in goes to next")                                     // /sign-in?next=%2Frooms → /rooms
test("sign-in ignores a next that leaves the console")              // next=//evil.example, https://evil.example, javascript:alert(1) → "/"
// router.test.tsx
test("without a session every page sends the operator to sign in and back")  // /income → /sign-in?next=%2Fincome
test("a 401 on a later query signs the operator out")               // session ok, then servicesQuery 401 → /sign-in
// Layout.test.tsx
test("the rail lists the six pages and each service's light with a word") // "api" "Up", "audit" "Unhealthy", "payments" "Down"
test("the theme switch stores the choice and sets data-theme")
test("sign out ends the session and goes to sign in")              // DELETE /api/session called
```
- [ ] **Step 3: Run and watch them fail** (`cd admin/web && VITEST_MAX_WORKERS=4 npx vitest run`: modules missing).
- [ ] **Step 4: Implement** the client, router, shell and sign-in. Design: the rail (232 px) holds `BrandMark` + "Admin", the six links (lucide icons, the current one in ink), the service lights (status color dot + icon + word), the theme switch (`<select>` of System, Light, Dark) and Sign out; below 1024 px a top bar with a menu button opening the rail in `<dialog>`. Sign-in: one centred paper panel with the spec's copy, the field labelled, errors in `role="alert"`.
- [ ] **Step 5: Run the tests, `npm run lint`, `npm run typecheck` and `npm run build`; see them pass.**
- [ ] **Step 6: Commit** `feat(admin-web): the console's shell, sign-in and API client`

### Task 9: The AppHost runs the console

**Files:**
- Modify: `backend/src/Airbnb.AppHost/AppHost.cs:95-104` (keys), `:198-212` (the API's `Admin__Key`), after `:358` (the console, `if (!isCluster)`)
- Modify: `backend/tests/Airbnb.AppHost.Tests/AppHostSmokeTests.cs`

**Interfaces:**
- Consumes: Tasks 1–7; the SPA's `vite.config.ts` reads `services__admin__http__0` (Task 8).
- Produces: resources `admin` (port 5301) and `admin-web` (port 3001, link text "Admin console"); parameters `admin-password`, `admin-api-key`.

- [ ] **Step 1: Write the failing smoke-test lines.** Start the AppHost with `--Parameters:admin-password=smoke-test-password`; after `api` is healthy, wait for `admin`; with `app.CreateHttpClient("admin", "http")` and a cookie container: POST `/api/session` → 204; GET `/api/admin/listings?limit=1` → 200, `meta.total` > 0; GET `/api/audit/entries?limit=1` → 200; GET `/api/services` → 7 rows.
- [ ] **Step 2: Build the AppHost tests** (`dotnet build backend/tests/Airbnb.AppHost.Tests`): the smoke test compiles; running it is Step 4.
- [ ] **Step 3: Implement.** `AddGeneratedKey("admin-password")`, `AddGeneratedKey("admin-api-key")`; `api.WithEnvironment("Admin__Key", adminApiKey)`. Console: `AddDotnetProject("admin", "../../../admin/src/Airbnb.Admin", o => o.LaunchProfileName = "http")` with `WithReference` to api, audit, payments, paymentProvider, notifications, chat, assistant; `Admin__Password`, `Admin__ApiKey`, `Admin__AuditKey` (the audit service key), `Admin__SiteUrl` (`frontendUrl`), `Admin__Services__0..6`; `.AsHttpApi()`. `AddViteApp("admin-web", "../../../admin/web")` on port 3001, `.WithReference(admin).WaitFor(admin)`, URL display text "Admin console".
- [ ] **Step 4: Run the smoke test only if the user's stack is down** (`docker ps` shows none of their `*-2ea4571c` containers running): `dotnet test --project backend/tests/Airbnb.AppHost.Tests --filter-method "*The_frontend_serves_backend_data_under_aspire*"`; then remove only the containers it created ([[apphost-tests-leave-containers]]). Stack up: ledger a ruling and leave the run to CI's apphost job.
- [ ] **Step 5: Commit** `feat(apphost): run the admin console beside the site`

### Task 10: The activity feed

**Files:**
- Create: `src/lib/activity.ts`, `src/lib/format.ts` (dates and money only, Task 11 adds the rest), `src/api/{admin.ts, audit.ts}`, `src/components/Feed.tsx`, `src/pages/Activity.tsx`
- Create: `src/test/fixtures/{entries,accounts,listings,bookings}.json`, `src/test/fixtures.ts`
- Test: `src/lib/activity.test.ts`, `src/pages/Activity.test.tsx`, `src/test/fixtures.test.ts`

**Interfaces:**
- Consumes: `getJson`, `getPage`, `queryString`, `stubApi`, `renderApp` (Task 8).
- Produces: `listingsQuery(p)`, `bookingsQuery(p)`, `accountsQuery(p)` (params as the endpoints; `ids?: string[]` joined with `,` and sent with `limit=100`), `entriesQuery(p: { subjectType?, subjectId?, actorId?, before?: string, limit?: number })`, `dailyQuery(p: { from: Date; to: Date; timeZone: string })`.
- Produces: `type Category = "accounts" | "rooms" | "bookings"`; `categoryOfAction(action: string): Category | undefined` (`account.*`, `listing.*`, `booking.*`/`payment.*`); `subjectTypeOf(category): "user" | "listing" | "booking"`; `collectIds(entries): { accounts: string[]; listings: string[]; bookings: string[] }`; `type Part = string | { kind: "account" | "room" | "booking"; id: string; text: string }`; `describe(entry: AuditEntry, names: Names): Part[]`; `type Names = { accounts: Map<id, name>; listings: Map<id, title>; bookings: Map<id, AdminBooking> }`.
- Produces: `useNames(entries): Names` (three `ids` queries, skipped when empty); `<Feed entries live? />` (grouped by day: "Today", "Yesterday", else "Monday, 21 December"; time "12:04"; new entries since the last render get `data-new` and the pulse mark).
- Produces: `formatMoney(n)`, `formatTime(iso)`, `formatDay(iso, now)`.

Sentences (`describe`), with `{actor}` the account's name (else "Someone") linked to the account, `{room}` the title linked to the room:
| action | sentence |
|---|---|
| `account.registered` | "{actor} created an account" + " with Google" / " with GitHub" / " with single sign-on" by `details.method` (nothing for `password`) |
| `account.signed-in` / `-out` | "{actor} signed in" / "{actor} signed out" |
| `account.connection-added` / `-removed` | "{actor} connected Google" / "{actor} disconnected GitHub" |
| `listing.created` | "{actor} listed a new room, {room}" (title from names, else `details.title`) |
| `listing.updated` | "{actor} edited {room}: price, photos" (`details.changed` split on `,`) |
| `listing.listed` / `unlisted` | "{actor} listed {room} again" / "{actor} unlisted {room}" |
| `booking.requested` | "{actor} requested {room} for 3 nights, $812" (room from `details.listingId`; nights from `checkIn`/`checkOut`; total from `details.total`) |
| `booking.confirmed` / `declined` | "The booking for {room} was confirmed" / "... was declined" ("The booking" links to it) |
| `booking.released` | "A booking was released: the card was refused" (`invalid_card`) / "...: payments weren't available" (`payments_unavailable`) |
| `booking.cancelled` | "{actor} cancelled the booking for {room}" |
| `payment.refunded` | "The guest was refunded for {room}" |
| anything else | the action itself |
A booking's room comes from the looked-up booking (`listingTitle`, `listingId`); when the booking can't be found, "{room}" is "a room" without a link.

- [ ] **Step 1: Write the failing tests**

```ts
// fixtures.test.ts
test("every fixture parses with its generated schema")
// activity.test.ts
test("each action reads as its sentence")                  // a table-driven case per row above
test("an entry whose names can't be found still reads as a sentence")   // unknown actor → "Someone ..."; released/unknown booking
test("collectIds gathers actors, user subjects, rooms from requested bookings and booking subjects, once each")
// Activity.test.tsx
test("the feed shows sentences with links, grouped by day")
test("a tab filters by subject type")                       // click "Rooms" → request has subjectType=listing, URL ?category=rooms
test("Load older pages back from the oldest entry and pauses live")  // second request has before=<oldest occurredAt>
test("an entry new since the last poll is marked new")      // advance 5 s with a new entry → [data-new]
```
- [ ] **Step 2: Run and watch them fail.**
- [ ] **Step 3: Implement.** Activity uses `useInfiniteQuery` over `entriesQuery` (limit 50, `getNextPageParam` = the last entry's `occurredAt`), `refetchInterval: data has one page ? 5000 : false`. Motion: `@keyframes enter` (8 px down to 0, fade, 250 ms) and the pulse fading over 3 s, both off under `prefers-reduced-motion`.
- [ ] **Step 4: Run tests, lint, types; see them pass.**
- [ ] **Step 5: Commit** `feat(admin-web): the live activity feed in plain sentences`

### Task 11: Income

**Files:**
- Create: `src/lib/ranges.ts`, `src/components/{KpiStrip.tsx, Sparkline.tsx, ChartPanel.tsx, IncomeChart.tsx, TopRoomsChart.tsx, RangeSelect.tsx}`, `src/pages/Income.tsx`, `src/test/fixtures/income.json`
- Modify: `src/lib/format.ts`, `src/api/admin.ts` (`incomeQuery`)
- Test: `src/lib/{ranges,format}.test.ts`, `src/pages/Income.test.tsx`

**Interfaces:**
- Produces: `type RangeKey = "7d" | "30d" | "90d" | "12m"`; `rangeOf(key: RangeKey, now: Date): { from: Date; to: Date; interval: "day" | "week" | "month"; previous: { from: Date; to: Date } }` in the browser's zone: `7d`/`30d`/`90d` are the N local days ending today (to = tomorrow's local midnight), intervals day/day/week; `12m` the 12 months ending this month (from = the 1st 11 months back, to = next month's 1st), interval month; previous = the same length just before. `browserTimeZone()` = `Intl.DateTimeFormat().resolvedOptions().timeZone`.
- Produces: `formatMoney(n, { compact? })` (compact past 10,000: "$48.2K"), `formatCount(n)`, `change(current, previous, kind: "money" | "count"): { text: string; direction: "up" | "down" | "flat" }` (percentage; against a previous zero, the plain difference "+$812" / "+4"; "0%" when both zero).
- Produces: `<Sparkline values>` (a plain SVG line in slate, the last point a dot in slot 1, `aria-hidden`); `<KpiStrip items: Readonly<KpiItem[]>>` with `KpiItem = { label; value: string; change?: ReturnType<typeof change>; upIsGood?: boolean; series?: number[]; hero?: boolean }`; `<ChartPanel title table: { columns; rows } children>` (a "Table" toggle showing the same numbers); `<IncomeChart series>` (stacked columns: host earnings slot 1 under platform fees slot 2, ≤ 24 px, 4 px top corners, 2 px paper gaps, legend, tooltip values first); `<TopRoomsChart rooms>` (ranked horizontal bars in slot 1, gross at each end, names link to rooms); `<RangeSelect value options onChange>` (native `<select>`).

- [ ] **Step 1: Write the failing tests**

```ts
test("ranges end today in the browser's zone and the previous one sits just before")  // 7d, 90d → week, 12m → month
test("changes are percentages, or the difference against zero")    // (110,100) "▲ 10%"; (4,0) "+4"; (0,0) "0%"
test("money is compact past 10,000")                                // 9999 → "$9,999"; 48210 → "$48.2K"
test("income shows the KPIs with changes against the previous range")
// stub /api/admin/income by its from: current and previous fixtures → gross (hero), fees, host earnings = gross − fees,
// confirmed, nights, average booking = gross / confirmed, each with its change
test("an empty range shows zeros and no NaN")                       // all-zero report → "$0", average "—", no "NaN"/"Infinity" in the page
test("the table view shows the chart's numbers")                   // toggle → one row per bucket with earnings and fees
test("choosing 90 days asks for weekly buckets")                    // URL ?range=90d, request interval=week
```
- [ ] **Step 2: Run and watch them fail.**
- [ ] **Step 3: Implement.** The page: `PageHeader` ("Income", "What the marketplace earned, and from which rooms", range first), the KPI strip with gross as the page's one 48 px figure, the chart panel, top 10 rooms. Refetch keeps the previous data (`placeholderData: keepPreviousData`) at reduced opacity.
- [ ] **Step 4: Run tests, lint, types; see them pass.**
- [ ] **Step 5: Commit** `feat(admin-web): income by range with host earnings and top rooms`

### Task 12: Overview

**Files:**
- Create: `src/components/ActivityChart.tsx`, `src/pages/Overview.tsx`, `src/test/fixtures/daily.json`
- Modify: `src/lib/activity.ts` (`dailyByCategory`), `src/api/audit.ts` if needed
- Test: `src/pages/Overview.test.tsx`, `src/lib/activity.test.ts`

**Interfaces:**
- Consumes: `KpiStrip`, `ChartPanel`, `TopRoomsChart`, `RangeSelect`, `rangeOf`, `change` (Task 11); `Feed`, `entriesQuery`, `categoryOfAction` (Task 10).
- Produces: `dailyByCategory(rows: DailyCount[], from: Date, to: Date): { date: string; bookings: number; accounts: number; rooms: number }[]` (every day, zeros included); `newAccounts(rows) = sum of account.registered`.
- Produces: `<ActivityChart days>`: stacked columns, bookings/accounts/rooms in slots 1/2/3 from the baseline up, legend, the busiest day's total on its cap.

- [ ] **Step 1: Write the failing tests**

```ts
test("daily counts group by category with every day present")
test("the overview's KPIs: gross, platform fees, confirmed, new accounts, each with its change")
test("happening now shows the 8 newest entries and links to all activity")
test("the activity chart's table lists each day's bookings, accounts and rooms")
```
- [ ] **Step 2: Run and watch them fail.**
- [ ] **Step 3: Implement** (range presets 7/30/90 days; the layout sketch in the spec: KPI strip, then "Happening now" beside activity per day and top rooms; the live dot pulses).
- [ ] **Step 4: Run tests, lint, types; see them pass.**
- [ ] **Step 5: Commit** `feat(admin-web): the overview`

### Task 13: Rooms

**Files:**
- Create: `src/pages/{Rooms.tsx, Room.tsx}`, `src/components/{SearchBox.tsx, Pager.tsx, StatusBadge.tsx}`
- Test: `src/pages/{Rooms,Room}.test.tsx`

**Interfaces:**
- Consumes: `listingsQuery`, `bookingsQuery`, `incomeQuery`, `entriesQuery`, `Feed`, `KpiStrip`, `sessionQuery` (siteUrl).
- Produces: `<SearchBox value onSearch>` (submits on Enter and after 300 ms idle), `<Pager page limit total onPage>`, `<StatusBadge status>` (icon + word: listed good, unlisted slate; bookings: confirmed good, pending warning, declined critical, cancelled serious).

- [ ] **Step 1: Write the failing tests**

```ts
test("rooms search and filter through the URL")   // type "loft" → ?search=loft and request search=loft; status select → status=unlisted
test("the rooms table shows photo, title, city, price, rating and status, and pages")
test("a room shows its facts, income for 90 days, bookings, history and its page on the site")
// site link = `${siteUrl}/rooms/${id}`; history = entries?subjectType=listing&subjectId=id
test("a room that doesn't exist says so")       // listings?ids=x → [] → "This room doesn't exist"
```
- [ ] **Step 2–4: fail, implement, pass** (tables scroll inside their panel; tabular figures in numeric columns).
- [ ] **Step 5: Commit** `feat(admin-web): rooms and a room's page`

### Task 14: Bookings

**Files:** `src/pages/{Bookings.tsx, Booking.tsx}`; tests beside them.

**Interfaces:** Consumes `bookingsQuery`, `entriesQuery`, `SearchBox`, `Pager`, `StatusBadge`, `formatMoney`.

- [ ] **Step 1: Write the failing tests**

```ts
test("bookings search and filter by status through the URL")
test("the table shows guest, room, stay, guests, total, status and when it was booked")
test("a booking shows its price, guest, room and a timeline with trace ids")
// price: "$100 × 2 nights", cleaning, service fee, total; timeline = entries?subjectType=booking&subjectId=id, each traceId shown
```
- [ ] **Step 2–4: fail, implement, pass.**
- [ ] **Step 5: Commit** `feat(admin-web): bookings and a booking's timeline`

### Task 15: Accounts

**Files:** `src/pages/{Accounts.tsx, Account.tsx}`; tests beside them.

**Interfaces:** Consumes `accountsQuery`, `bookingsQuery` (`guestId`), `listingsQuery` (`hostId`), `entriesQuery` (`actorId`), `Feed`.

- [ ] **Step 1: Write the failing tests**

```ts
test("accounts search through the URL and show name, email, joined and sign-in methods")  // "Password, Google"
test("an account shows its bookings as a guest, rooms as a host and activity")
```
- [ ] **Step 2–4: fail, implement, pass.**
- [ ] **Step 5: Commit** `feat(admin-web): accounts and an account's page`

### Task 16: End to end

**Files:**
- Create: `admin/web/playwright.config.ts`, `admin/web/e2e/{fake-upstream.mjs, console.spec.ts, a11y.spec.ts}`
- Modify: `admin/web/package.json` (`@playwright/test`, `@axe-core/playwright`)

**Interfaces:**
- Consumes: the fixtures (Task 10–12), the backend (Tasks 6–7).
- Produces: `fake-upstream.mjs` on port 5399 answering `/api/admin/{listings,bookings,accounts,income}`, `/entries`, `/entries/daily` and `/health` from `src/test/fixtures/*.json` (filtering lists by `ids`, `status` and `search`). Playwright `webServer`: the fake; the backend via `dotnet run --project ../src/Airbnb.Admin --launch-profile http` with `services__api__http__0` and `services__audit__http__0` = `http://localhost:5399`, `Admin__Password=e2e-password`, both keys, `Admin__Services__0=api`, `__1=audit` (timeout 180 s); Vite on 3101 with `services__admin__http__0=http://localhost:5301`.

- [ ] **Step 1: Write the specs**: sign in (a wrong password first), the overview's KPIs and feed, open a room from the table, filter bookings by "Confirmed", switch income to 12 months, sign out; axe (`wcag2a`, `wcag2aa`) finds nothing serious or critical at 1280×800 and Pixel 7, signed out and in, light and dark. Screenshots of each page in both themes into `test-results/` (not committed).
- [ ] **Step 2: Run** `npx playwright install chromium` then `npm run e2e`. Expected: pass. Look at every screenshot (label collisions, overflow, chart geometry, the rail below 1024 px) and fix what's off before the commit, each fix with its unit test when it's behaviour.
- [ ] **Step 3: Commit** `test(admin-web): end to end against a fake upstream, with axe`

### Task 17: CI, Sonar and docs

**Files:**
- Modify: `.github/workflows/ci.yml` (an `admin` job; the `apphost` job runs `npm ci` in `admin/web` too), `ci/local-ci.sh` (an admin step), `tools/sonar/scan.ps1` (an `admin` project), `CLAUDE.md`, `backend/CLAUDE.md`, `services/audit/CLAUDE.md`, `README.md` if it lists the apps, `docs/architecture/README.md`
- Create: `admin/CLAUDE.md`, `docs/architecture/source/admin.json`, `docs/architecture/admin.html`

**Interfaces:**
- Produces: CI `admin` job: Node 24 + the SDK; in `admin/web`: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run api:generate` then `git diff --exit-code src/api/generated`, `npm test`, `npm run build`; `dotnet test --project admin/tests/Airbnb.Admin.Tests`; Playwright install + `npm run e2e`.
- Produces: Sonar project `airbnb-admin-web` (`-Only admin`): `Invoke-FrontendScan` generalised to `Invoke-WebScan $Token $Target` over `frontend` and `admin` settings (sources `.`, generated code excluded, lcov from `vitest run --coverage`); `admin/web/**` added to the dotnet project's exclusions.

- [ ] **Step 1: Write the CI and Sonar changes; run** `sh ci/local-ci.sh --force` (one heavy job at a time). Expected: every step green.
- [ ] **Step 2: Run** `pwsh tools/sonar/scan.ps1`. Expected: zero open issues in `airbnb-dotnet`, `airbnb-frontend` and `airbnb-admin-web`; fix or suppress (with the reason) each one.
- [ ] **Step 3: Docs.** `admin/CLAUDE.md` (what it is, commands, the contracts and `api:generate`, ports, the password parameter); the root layout and commands; backend: the admin group, `Admin:Key`; audit: `/entries/daily`. Diagram: a sequence (browser → admin-web → admin → api / audit / health) generated with archify ([[archify-diagram-gotchas]]), listed in the README table.
- [ ] **Step 4: Commit** `ci: the admin console's checks` and `docs: the admin console`
