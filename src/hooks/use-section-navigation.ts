"use client";

import { useEffect, useState, type MouseEvent } from "react";

/**
 * In-page navigation between the sections of a long page (e.g. the settings): which section is in view while
 * scrolling, and moving to one with a smooth scroll (a jump with "reduced motion"). The section then takes the focus,
 * so keyboard and screen reader users continue there.
 */
export function useSectionNavigation(ids: readonly string[]) {
  const [active, setActive] = useState(ids[0] ?? "");
  const key = ids.join(" ");

  useEffect(() => {
    const sections = ids.map((id) => document.getElementById(id)).filter((element): element is HTMLElement => element !== null);
    if (sections.length === 0 || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<string>();
    const update = () => {
      // At the very bottom the last sections may never reach the top of the window: the last one counts then.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const first = ids.find((id) => visible.has(id));
      if (atBottom) setActive(ids[ids.length - 1]!);
      else if (first) setActive(first);
    };
    // A section counts as in view while it crosses the upper part of the window.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        update();
      },
      { rootMargin: "0px 0px -60% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
    // `key` stands for the ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const goTo = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    const section = document.getElementById(id);
    if (!section) return;
    event.preventDefault();
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    section.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    section.focus({ preventScroll: true });
    window.history.replaceState(window.history.state, "", `#${id}`);
    setActive(id);
  };

  return { active, goTo };
}
