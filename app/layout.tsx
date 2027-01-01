import type { Metadata } from "next";
import "./styles.css";

export const metadata: Metadata = {
  title: "BriefReady | Project brief review",
  description: "Turn a client request into an editable brief and client questions.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
