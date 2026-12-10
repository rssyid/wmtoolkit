import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Katalog material",
};

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
