import { defaults, SITE_URL } from "@/lib/site";
import Hub from "./hub";

export const metadata = {
  title: "Marketing Hub | Sanjeewa Liyanage",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <Hub origin={SITE_URL} defaults={defaults} />;
}
