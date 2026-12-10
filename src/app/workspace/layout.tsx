import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Portofolio proyek",
};

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
