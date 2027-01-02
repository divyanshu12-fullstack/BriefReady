import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "./styles.css";

export const metadata: Metadata = {
  title: "BriefReady | From client request to agreed scope",
  description: "Turn chat, email and call notes into an editable project brief, client questions and a saved scope you can compare against later requests.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        {children}
        <footer className="site-footer">
          <div className="footer-content">
            <p>Made with love and care by <strong>Divyanshu Dwivedi</strong>.</p>
            <nav className="footer-links" aria-label="Creator links">
              <a href="https://in.linkedin.com/in/divyanshu-dwivedi-4963282b9" target="_blank" rel="noopener noreferrer">LinkedIn</a>
              <a href="https://github.com/divyanshu12-fullstack" target="_blank" rel="noopener noreferrer">GitHub</a>
              <a href="https://www.divyanshu.engineer/" target="_blank" rel="noopener noreferrer">Portfolio</a>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
