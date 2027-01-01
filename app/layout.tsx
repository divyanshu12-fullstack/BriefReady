import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "./styles.css";

export const metadata: Metadata = {
  title: "BriefReady | From client request to agreed scope",
  description: "Turn chat, email and call notes into an editable project brief, client questions and a saved scope you can compare against later requests.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-IN"><body>{children}</body></html>;
}
