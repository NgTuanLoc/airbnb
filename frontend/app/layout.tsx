import type { Metadata } from "next";
import { Suspense } from "react";
import { inter } from "./fonts";
import { SkipLink } from "@/components/design-system";
import { AssistantChatBox } from "@/components/features/assistant/assistant-chat-box";
import { NotificationsProvider } from "@/components/features/notifications/notifications-provider";
import { Analytics } from "./analytics";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Airbnb",
  description: "Find places to stay, things to do, and services.",
};

/** The static shell every page shares (Cache Components): what needs a request waits for one in its own boundary. */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="bg-canvas text-ink antialiased">
        <SkipLink />
        <Providers>
          {/* In the layout, so the announcements stream and the conversation survive moving between pages. */}
          <NotificationsProvider>
            {children}
            <AssistantChatBox />
          </NotificationsProvider>
        </Providers>
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
