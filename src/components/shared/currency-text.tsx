import React from "react";
import { cn, formatIDR } from "@/lib/utils";

interface CurrencyTextProps {
  value: number;
  className?: string;
  prefix?: string;
}

export function CurrencyText({ value, className, prefix }: CurrencyTextProps) {
  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {formatIDR(value)}
    </span>
  );
}
