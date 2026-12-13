import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kalender pelaporan",
};

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
