import { z } from "zod";

export const CLIENT_ERRORS_PATH = "/api/client-errors";
export const MAX_MESSAGE = 1000;
export const MAX_STACK = 4000;

/** What a page sends about an error in the browser. The path carries no query: those can hold tokens. */
export const clientErrorSchema = z.object({
  message: z.string().min(1).max(MAX_MESSAGE),
  stack: z.string().max(MAX_STACK).optional(),
  path: z.string().max(500).regex(/^\/[^\s?#]*$/),
});

export type ClientError = z.infer<typeof clientErrorSchema>;
