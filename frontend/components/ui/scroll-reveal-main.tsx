"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";
import "./scroll-reveal.css";

const REVEAL_SELECTOR = "[data-scroll-reveal]";
const PENDING = "data-scroll-pending";
const EASING = "cubic-bezier(0.22, 0.61, 0.36, 1)";
const ENTER_THRESHOLD = 0.12;

const REVEALS = {
  rise: {
    duration: 760,
    keyframes: [
      { opacity: 0, transform: "translateY(20px)" },
      { opacity: 1, transform: "translateY(0)" },
    ],
  },
  line: {
    duration: 820,
    keyframes: [
      { transform: "scaleX(0)", transformOrigin: "left center" },
      { transform: "scaleX(1)", transformOrigin: "left center" },
    ],
  },
  mask: {
    duration: 880,
    keyframes: [
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0 0% 0 0)" },
    ],
  },
} satisfies Record<string, { duration: number; keyframes: Keyframe[] }>;

function observeReveals(root: HTMLElement, durationScale: number) {
  const targets = new Map<Element, Animation | null>();

  function clear(target: Element) {
    target.removeAttribute(PENDING);
    targets.get(target)?.cancel();
    targets.set(target, null);
  }

  const enter = new IntersectionObserver(
    (entries) => {
      for (const { target, intersectionRatio } of entries) {
        if (
          !targets.has(target) ||
          intersectionRatio < ENTER_THRESHOLD ||
          !target.hasAttribute(PENDING)
        ) continue;
        target.removeAttribute(PENDING);
        if (target.matches(":focus-within")) continue;

        const kind = target.getAttribute("data-scroll-reveal") as keyof typeof REVEALS;
        const reveal = REVEALS[kind];
        const group = target.parentElement;
        let delay = 0;
        if (kind === "rise" && group?.hasAttribute("data-scroll-stagger")) {
          for (let sibling = target.previousElementSibling; sibling && delay < 270; sibling = sibling.previousElementSibling) {
            if (sibling.getAttribute("data-scroll-reveal") === "rise") delay += 90;
          }
        }
        const animation = target.animate(reveal.keyframes, {
          duration: Math.round(reveal.duration * durationScale),
          easing: EASING,
          delay,
          fill: "backwards",
        });
        targets.set(target, animation);
        animation.onfinish = () => {
          if (targets.get(target) === animation) targets.set(target, null);
        };
      }
    },
    { threshold: ENTER_THRESHOLD },
  );

  // The extra space lets a rising element move without looking like it left the viewport.
  const leave = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!targets.has(target) || isIntersecting) continue;
        clear(target);
        target.setAttribute(PENDING, "");
      }
    },
    { rootMargin: "24px 0px" },
  );

  function syncTargets() {
    for (const target of targets.keys()) {
      if (root.contains(target) && target.matches(REVEAL_SELECTOR)) continue;
      enter.unobserve(target);
      leave.unobserve(target);
      clear(target);
      targets.delete(target);
    }
    for (const target of root.querySelectorAll(REVEAL_SELECTOR)) {
      if (targets.has(target)) continue;
      const kind = target.getAttribute("data-scroll-reveal");
      if (!kind || !Object.hasOwn(REVEALS, kind)) continue;
      targets.set(target, null);
      enter.observe(target);
      leave.observe(target);
    }
  }

  function showFocused(event: FocusEvent) {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest(REVEAL_SELECTOR);
    if (target && targets.has(target)) clear(target);
  }

  const mutations = new MutationObserver(syncTargets);
  mutations.observe(root, { childList: true, subtree: true });
  root.addEventListener("focusin", showFocused);
  syncTargets();

  return () => {
    mutations.disconnect();
    enter.disconnect();
    leave.disconnect();
    root.removeEventListener("focusin", showFocused);
    for (const target of targets.keys()) clear(target);
    targets.clear();
  };
}

export function ScrollRevealMain({
  children,
  className,
  pace = "normal",
}: {
  children: ReactNode;
  className?: string;
  pace?: "normal" | "relaxed";
}) {
  const root = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotionPreference();

  useEffect(() => {
    const main = root.current;
    if (
      !main ||
      reduceMotion ||
      typeof IntersectionObserver === "undefined" ||
      typeof MutationObserver === "undefined" ||
      typeof main.animate !== "function"
    ) return;

    return observeReveals(main, pace === "relaxed" ? 1.25 : 1);
  }, [pace, reduceMotion]);

  return (
    <main ref={root} className={className} data-scroll-scope>
      {children}
    </main>
  );
}
