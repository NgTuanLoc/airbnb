import { expect, test } from "vitest";
import { z } from "zod";
import {
  ApiResponseOfIReadOnlyListOfAdminAccountDto,
  ApiResponseOfIReadOnlyListOfAdminBookingDto,
  ApiResponseOfIReadOnlyListOfListingDto,
} from "../api/generated/api";
import { AuditEntryDto } from "../api/generated/audit";
import { accounts, bookings, entries, listings } from "./fixtures";

test("every fixture parses with its generated schema", () => {
  expect(() => z.array(AuditEntryDto).parse(entries)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfAdminAccountDto.parse(accounts)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfListingDto.parse(listings)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfAdminBookingDto.parse(bookings)).not.toThrow();
});
