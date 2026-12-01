import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Panduan PIC",
};

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
