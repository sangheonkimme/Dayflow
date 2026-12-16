"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { IMAGE_TOOLS_PUBLIC } from "@/lib/feature-flags";
import { useEscapeKey } from "@/lib/useEscapeKey";
import { LOGIN_HREF, SIGNUP_HREF } from "./links";

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEscapeKey(() => {
    setOpen(false);
    toggle.current?.focus();
  }, open);

  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 981px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    desktop.addEventListener("change", closeOnDesktop);
    closeOnDesktop();
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <header className="nav-wrap">
      <nav className="nav">
        <button
          type="button"
          className="nav-brand"
          onClick={() => {
            setOpen(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <span className="brand-mark">D</span>
          <span className="brand-name">Dayflow</span>
        </button>
        <div className="nav-links">
          <a href="#features">기능</a>
          <a href="#demo">데모</a>
          <a href="#gallery">미리보기</a>
          {IMAGE_TOOLS_PUBLIC && <Link href="/tools/crop">무료 도구</Link>}
          <a href="#faq">FAQ</a>
        </div>
        <div className="nav-cta">
          <Link href={LOGIN_HREF} className="btn btn-ghost">
            로그인
          </Link>
          <Link href={SIGNUP_HREF} className="btn btn-primary">
            무료로 시작하기 →
          </Link>
        </div>
        <button
          type="button"
          ref={toggle}
          aria-controls="landing-menu"
          className={"nav-burger " + (open ? "is-open" : "")}
          onClick={() => setOpen(o => !o)}
          aria-label="메뉴"
          aria-expanded={open}
        >
          <span></span><span></span><span></span>
        </button>
      </nav>
      <div id="landing-menu" inert={!open} className={"mobile-menu " + (open ? "is-open" : "")}
           role="presentation"
           onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className="mobile-menu-inner">
          <a href="#features" onClick={() => setOpen(false)}>기능</a>
          <a href="#demo" onClick={() => setOpen(false)}>데모</a>
          <a href="#gallery" onClick={() => setOpen(false)}>미리보기</a>
          {IMAGE_TOOLS_PUBLIC && (
            <Link href="/tools/crop" onClick={() => setOpen(false)}>무료 도구</Link>
          )}
          <a href="#faq" onClick={() => setOpen(false)}>FAQ</a>
          <div className="mobile-menu-cta">
            <Link href={LOGIN_HREF} className="btn btn-ghost" onClick={() => setOpen(false)}>
              로그인
            </Link>
            <Link href={SIGNUP_HREF} className="btn btn-primary" onClick={() => setOpen(false)}>
              무료로 시작하기 →
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
