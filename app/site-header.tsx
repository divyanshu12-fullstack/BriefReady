"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import icon from "./icon.png";

const links = [
  ["#workspace", "Workspace"],
  ["#how-it-works", "How it works"],
  ["#examples", "Examples"],
  ["#use-cases", "Use cases"],
] as const;

export function SiteHeader({ onOpenScope }: { onOpenScope: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    if (menuOpen && menuToggle.current?.getClientRects().length) menuToggle.current.focus();
    setMenuOpen(false);
  }

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === "Escape" && menuOpen) closeMenu();
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
      }}
    >
      <div className="header-content">
        <a className="brand-link" href="#overview" onClick={() => setMenuOpen(false)}>
          <Image className="brand-mark" src={icon} width={34} height={34} alt="" unoptimized />
          <span className="brand">BriefReady</span>
        </a>
        <button
          ref={menuToggle}
          type="button"
          className="quiet menu-toggle"
          aria-controls="site-navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="menu-icon" aria-hidden="true"><i /><i /></span>
          Menu
        </button>
        <nav id="site-navigation" className="site-nav" aria-label="Main navigation" data-open={menuOpen}>
          <div className="site-nav-links">
            {links.map(([href, label]) => (
              <a key={href} className="quiet" href={href} onClick={() => setMenuOpen(false)}>{label}</a>
            ))}
          </div>
          <button type="button" className="quiet nav-import" onClick={() => { closeMenu(); onOpenScope(); }}>
            Open scope file
          </button>
        </nav>
      </div>
    </header>
  );
}
