"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Play surfaces that stay on the page. Utilities live in the header menu. */
const LINKS = [
  { href: "/home", label: "Home" },
  { href: "/play", label: "Play" },
  { href: "/bible", label: "Bible" },
  { href: "/verses", label: "My Verses" },
] as const;

export function MainNav() {
  const pathname = usePathname();
  return (
    <nav id="main-nav" aria-label="Main" className="mb-4 grid grid-cols-4 gap-1.5">
      {LINKS.map((link) => {
        const current = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
            className={`tap inline-flex min-w-0 items-center justify-center rounded-2xl border px-1 text-center text-sm leading-tight ${
              current ? "border-grove bg-grove font-semibold text-white" : "border-line bg-card text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
