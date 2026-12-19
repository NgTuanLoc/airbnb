import "server-only";
import { logError } from "@/lib/observability/log";
import { getAuthGateway, type ProvidersInfo } from "./gateway";

/** The log-in page's provider buttons; a backend outage hides them rather than breaking the page. */
export async function signInOptions(): Promise<ProvidersInfo> {
  try {
    return await getAuthGateway().providers();
  } catch (error) {
    logError("Reading the sign-in providers failed", error);
    return { social: [], sso: false };
  }
}
