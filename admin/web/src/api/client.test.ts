import { expect, test } from "vitest";
import { z } from "zod";
import { stubApi } from "../test/stub-api";
import { ApiError, getJson, getPage, queryString, Unauthorized } from "./client";

const room = z.object({ name: z.string() });

test("parses an answer with its schema", async () => {
  stubApi({ "/api/room": { name: "Loft" } });

  await expect(getJson("/api/room", room)).resolves.toEqual({ name: "Loft" });
});

test("a 401 throws Unauthorized", async () => {
  stubApi({ "/api/room": () => new Response(null, { status: 401 }) });

  await expect(getJson("/api/room", room)).rejects.toBeInstanceOf(Unauthorized);
});

test("an envelope's error becomes the ApiError message", async () => {
  stubApi({ "/api/room": () => Response.json({ success: false, error: "Bad ids" }, { status: 400 }) });

  const error = await getJson("/api/room", room).catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ message: "Bad ids", status: 400 });
});

test("a problem's title or a plain string is the message too", async () => {
  stubApi({
    "/api/admin/room": () => Response.json({ title: "The API isn't answering.", status: 502 }, { status: 502 }),
    "/api/audit/entries": () => Response.json("from must be before to", { status: 400 }),
  });

  await expect(getJson("/api/admin/room", room)).rejects.toMatchObject({ message: "The API isn't answering.", status: 502 });
  await expect(getJson("/api/audit/entries", room)).rejects.toMatchObject({ message: "from must be before to" });
});

test("a shape the schema rejects is an ApiError, not a crash", async () => {
  stubApi({ "/api/room": { name: 42 } });

  await expect(getJson("/api/room", room)).rejects.toMatchObject({ message: "The answer had an unexpected shape" });
});

test("a page is its items and its meta", async () => {
  const envelope = z.object({
    data: z.array(room).nullish(),
    meta: z.object({ total: z.int(), page: z.int(), limit: z.int() }).nullish(),
  });
  stubApi({ "/api/rooms": { success: true, data: [{ name: "Loft" }], meta: { total: 51, page: 2, limit: 50 } } });

  await expect(getPage("/api/rooms", envelope)).resolves.toEqual({ items: [{ name: "Loft" }], total: 51, page: 2, limit: 50 });
});

test("a query string leaves out what isn't set", () => {
  expect(queryString({ search: "loft & co", status: undefined, ids: "", page: 2 })).toBe("?search=loft+%26+co&page=2");
  expect(queryString({ search: undefined })).toBe("");
});
