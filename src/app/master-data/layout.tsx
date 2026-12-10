import { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth-guard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Master data",
  description: "Pengelolaan master data operasional proyek teknis perkebunan kelapa sawit.",
};

export default async function MasterDataLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (user.role !== "ADMIN") {
    redirect("/dashboard");
  }
  return children;
}
