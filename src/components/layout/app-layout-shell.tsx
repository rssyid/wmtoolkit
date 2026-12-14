"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AppSidebar } from "./app-sidebar";
import { AppTopbar } from "./app-topbar";
import { OnboardingProvider } from "@/context/onboarding-context";
import { OnboardingWelcomeDialog } from "@/components/onboarding/onboarding-welcome-dialog";
import { useProjectsWorkflowState } from "@/context/domains/projects-workflow-context";
import { resolvePageTitle } from "@/lib/page-title-utils";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

export function AppLayoutShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname() || "";
  const { projects } = useProjectsWorkflowState();

  const targetTitle = React.useMemo(
    () => resolvePageTitle(pathname, projects),
    [pathname, projects]
  );

  useEffect(() => {
    const syncTitle = () => {
      if (document.title !== targetTitle) {
        document.title = targetTitle;
      }
    };
    syncTitle();

    const titleEl = document.head.querySelector("title");
    if (!titleEl) {
      return;
    }

    const observer = new MutationObserver(syncTitle);
    observer.observe(titleEl, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return () => observer.disconnect();
  }, [targetTitle]);

  // Render full-screen canvas without dashboard shell on login route
  if (pathname === "/login") {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="relative h-dvh w-full overflow-y-auto overscroll-contain bg-canvas text-ink-primary focus:outline-none print:h-auto print:overflow-visible"
      >
        {children}
      </main>
    );
  }

  const handleToggleDesktopSidebar = () => {
    setCollapsed((prev) => !prev);
  };

  const handleToggleMobileMenu = () => {
    setMobileMenuOpen((prev) => !prev);
  };

  const handleToggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      handleToggleMobileMenu();
    } else {
      handleToggleDesktopSidebar();
    }
  };

  return (
    <OnboardingProvider>
      <div className="relative flex h-dvh w-full overflow-hidden bg-canvas text-ink-primary print:block print:h-auto print:overflow-visible print:bg-white">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-ink-on-accent focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] print:hidden"
        >
          Langsung ke konten utama
        </a>

        {/* Desktop Collapsible Sidebar (240px / 56px) */}
        <AppSidebar
          collapsed={collapsed}
          onToggleCollapse={handleToggleDesktopSidebar}
        />

        {/* Mobile Navigation Drawer */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent
            side="left"
            hideCloseButton
            className="w-[272px] max-w-[85vw] border-r border-line bg-sidebar p-0 shadow-drawer"
          >
            <SheetTitle className="sr-only">Menu navigasi</SheetTitle>
            <SheetDescription className="sr-only">
              Navigasi halaman utama WM-Toolkit
            </SheetDescription>
            <AppSidebar
              collapsed={false}
              onToggleCollapse={() => setMobileMenuOpen(false)}
              onNavigate={() => setMobileMenuOpen(false)}
              isMobileDrawer
            />
          </SheetContent>
        </Sheet>

        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden print:block print:overflow-visible">
          <AppTopbar
            onToggleSidebar={handleToggleSidebar}
            onToggleDesktopSidebar={handleToggleDesktopSidebar}
            onToggleMobileMenu={handleToggleMobileMenu}
            isSidebarCollapsed={collapsed}
            isMobileMenuOpen={mobileMenuOpen}
          />
          <main
            id="main-content"
            tabIndex={-1}
            className="relative flex-1 overflow-y-auto overflow-x-hidden overscroll-contain bg-canvas p-3 sm:p-4 lg:p-5 focus:outline-none print:overflow-visible print:p-0 print:bg-white"
          >
            {children}
          </main>
        </div>
      </div>
      <OnboardingWelcomeDialog />
    </OnboardingProvider>
  );
}
