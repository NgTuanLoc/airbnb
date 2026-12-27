import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  stripSearchParams,
  type RouterHistory,
} from "@tanstack/react-router";
import { z } from "zod";
import { Unauthorized } from "./api/client";
import { sessionQuery } from "./api/session";
import { Layout } from "./components/Layout";
import { NotFound, RouteError } from "./components/RouteError";
import { Account } from "./pages/Account";
import { Accounts } from "./pages/Accounts";
import { Activity } from "./pages/Activity";
import { Booking } from "./pages/Booking";
import { Bookings } from "./pages/Bookings";
import { Income } from "./pages/Income";
import { Overview } from "./pages/Overview";
import { Room } from "./pages/Room";
import { Rooms } from "./pages/Rooms";
import { SignIn } from "./pages/SignIn";

// Search values come from the address bar: anything unexpected falls back instead of failing the page. A default stays
// out of the address (the router would otherwise write it in on the first load).
const text = z.string().optional().catch(undefined);
const page = z.number().int().min(1).default(1).catch(1);
const range = <const T extends readonly [string, ...string[]]>(values: T, fallback: T[number]) =>
  z.enum(values).default(fallback).catch(fallback);

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Outlet });

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: z.object({ next: text }),
  component: SignIn,
});

// Every page but sign-in: the session first, or sign in and come back here.
const consoleRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_console",
  beforeLoad: async ({ context, location }) => {
    try {
      // Cached once known (a later 401 removes it, below), fetched otherwise.
      await context.queryClient.query({ ...sessionQuery, staleTime: "static" });
    } catch (error) {
      if (error instanceof Unauthorized) throw redirect({ to: "/sign-in", search: { next: location.href } });
      throw error;
    }
  },
  component: Layout,
});

const overviewRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "/",
  validateSearch: z.object({ range: range(["7d", "30d", "90d"], "30d") }),
  search: { middlewares: [stripSearchParams({ range: "30d" })] },
  component: Overview,
});

const activityRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "activity",
  validateSearch: z.object({ category: z.enum(["accounts", "rooms", "bookings"]).optional().catch(undefined) }),
  component: Activity,
});

const roomsRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "rooms",
  validateSearch: z.object({ search: text, status: z.enum(["listed", "unlisted"]).optional().catch(undefined), page }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  component: Rooms,
});

const roomRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "rooms/$id",
  component: Room,
});

const bookingsRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "bookings",
  validateSearch: z.object({
    search: text,
    status: z.enum(["pending", "confirmed", "declined", "cancelled"]).optional().catch(undefined),
    page,
  }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  component: Bookings,
});

const bookingRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "bookings/$id",
  component: Booking,
});

const incomeRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "income",
  validateSearch: z.object({ range: range(["7d", "30d", "90d", "12m"], "30d") }),
  search: { middlewares: [stripSearchParams({ range: "30d" })] },
  component: Income,
});

const accountsRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "accounts",
  validateSearch: z.object({ search: text, page }),
  search: { middlewares: [stripSearchParams({ page: 1 })] },
  component: Accounts,
});

const accountRoute = createRoute({
  getParentRoute: () => consoleRoute,
  path: "accounts/$id",
  component: Account,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  consoleRoute.addChildren([
    overviewRoute,
    activityRoute,
    roomsRoute,
    roomRoute,
    bookingsRoute,
    bookingRoute,
    incomeRoute,
    accountsRoute,
    accountRoute,
  ]),
]);

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: NotFound,
  });

  // A 401 on any later read means the session ran out: sign in again and come back. (The session's own 401 is the
  // guard's, above.)
  queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "error" || !(event.action.error instanceof Unauthorized))
      return;
    if (event.query.queryKey[0] === sessionQuery.queryKey[0] || router.state.location.pathname === "/sign-in") return;
    queryClient.removeQueries({ queryKey: sessionQuery.queryKey });
    void router.navigate({ to: "/sign-in", search: { next: router.state.location.href } });
  });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
