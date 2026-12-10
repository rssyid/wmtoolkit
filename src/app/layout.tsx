import type { Metadata } from "next";
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { auth } from "@/auth";
import { loadInitialAppStateForUser } from "@/server/initial-state";
import { ThemeProvider } from "@/components/theme-provider";
import { SessionProvider } from "@/components/session-provider";
import { AppStateProvider } from "@/context/app-state-context";
import { AppLayoutShell } from "@/components/layout/app-layout-shell";
import { Toaster } from "sonner";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "WM Toolkit",
    template: "WM Toolkit - %s",
  },
  description: "Aplikasi pencatatan dan pemantauan proyek teknis perkebunan sawit untuk AFCE, PR, PO, penerimaan barang, kontrak jasa, dan jadwal Gantt.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  const userId =
    session?.user?.id ||
    (process.env.NODE_ENV !== "production" ? process.env.TEST_AUTH_USER_ID : undefined);

  const initialStateResult = userId ? await loadInitialAppStateForUser(userId) : null;
  const initialState = initialStateResult?.success ? initialStateResult : null;

  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body className="h-dvh overflow-hidden bg-canvas text-ink-primary font-sans antialiased print:h-auto print:overflow-visible">
        <SessionProvider session={session}>
          <ThemeProvider
            attribute="class"
            defaultTheme="light"
            enableSystem
            disableTransitionOnChange
          >
            <AppStateProvider initialState={initialState}>
              <AppLayoutShell>{children}</AppLayoutShell>
              <Toaster richColors position="top-right" closeButton />
            </AppStateProvider>
          </ThemeProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
