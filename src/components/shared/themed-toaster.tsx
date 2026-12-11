"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Toaster } from "sonner";

export function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  const toasterTheme = resolvedTheme === "dark" ? "dark" : "light";

  return (
    <Toaster
      theme={toasterTheme}
      richColors
      position="top-right"
      closeButton
    />
  );
}
