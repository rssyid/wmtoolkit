import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Katalog Material",
};

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
