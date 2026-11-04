import { CustomerShell } from "@/components/customer";

export const metadata = { title: "AU Food · Order" };

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <CustomerShell>{children}</CustomerShell>;
}
