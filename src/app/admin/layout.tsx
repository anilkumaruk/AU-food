import { AdminShell } from "@/components/AdminShell";

export const metadata = { title: "AU Food · Canteen Admin" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
