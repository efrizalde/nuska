import type { Metadata } from "next";
import { MinePage } from "../../components/mine-page";

export const metadata: Metadata = {
  title: "My pastes",
  robots: { index: false, follow: false },
};

export default function Mine() {
  return <MinePage />;
}
