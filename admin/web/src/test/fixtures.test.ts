import { expect, test } from "vitest";
import { z } from "zod";
import {
  ApiResponseOfIncomeReportDto,
  ApiResponseOfIReadOnlyListOfAdminAccountDto,
  ApiResponseOfIReadOnlyListOfAdminBookingDto,
  ApiResponseOfIReadOnlyListOfListingDto,
} from "../api/generated/api";
import { AuditEntryDto, DailyCountDto } from "../api/generated/audit";
import { accounts, bookings, daily, entries, income, listings } from "./fixtures";

test("every fixture parses with its generated schema", () => {
  expect(() => z.array(AuditEntryDto).parse(entries)).not.toThrow();
  expect(() => z.array(DailyCountDto).parse(daily)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfAdminAccountDto.parse(accounts)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfListingDto.parse(listings)).not.toThrow();
  expect(() => ApiResponseOfIReadOnlyListOfAdminBookingDto.parse(bookings)).not.toThrow();
  expect(() => ApiResponseOfIncomeReportDto.parse(income.current)).not.toThrow();
  expect(() => ApiResponseOfIncomeReportDto.parse(income.previous)).not.toThrow();
});
