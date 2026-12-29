"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { useReducedMotionPreference } from "@/lib/use-reduced-motion-preference";

const WHEEL_DISTANCE = 0.72;
const SCROLL_DURATION = 0.28;

function usesNativeScroll(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  if (target.closest("input, select, textarea, [contenteditable]")) return true;

  for (let element: Element | null = target; element && element !== document.body; element = element.parentElement) {
    if (
      element.scrollHeight > element.clientHeight &&
      /^(auto|scroll)$/.test(getComputedStyle(element).overflowY)
    ) {
      return true;
    }
  }
  return false;
}

export function LandingScroll() {
  const reduceMotion = useReducedMotionPreference();

  useEffect(() => {
    if (reduceMotion) return;

    let tween: gsap.core.Tween | null = null;
    let destination = window.scrollY;
    let lastWrittenY = window.scrollY;
    let direction = 0;

    function stop() {
      tween?.kill();
      tween = null;
    }

    function scroll(event: WheelEvent) {
      if (
        !event.cancelable || event.defaultPrevented ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        usesNativeScroll(event.target)
      ) return;

      const current = window.scrollY;
      const nextDirection = Math.sign(event.deltaY);
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      let units = 1;
      if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) units = 16;
      if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) units = window.innerHeight;
      const origin = tween && direction === nextDirection ? destination : current;
      const next = gsap.utils.clamp(0, maxScroll, origin + event.deltaY * units * WHEEL_DISTANCE);
      if (next === current && !tween) return;

      event.preventDefault();
      if (next === destination && tween && direction === nextDirection) return;
      stop();
      direction = nextDirection;
      destination = next;
      lastWrittenY = current;

      const position = { y: current };
      tween = gsap.to(position, {
        y: destination,
        duration: SCROLL_DURATION,
        ease: "power2.out",
        onUpdate: () => {
          window.scrollTo({ top: position.y, behavior: "instant" });
          lastWrittenY = window.scrollY;
        },
        onComplete: () => { tween = null; },
      });
    }

    function stopOnExternalScroll() {
      if (tween && window.scrollY !== lastWrittenY) stop();
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener("wheel", scroll, { passive: false, signal });
    window.addEventListener("scroll", stopOnExternalScroll, { passive: true, signal });
    window.addEventListener("pointerdown", stop, { passive: true, signal });
    window.addEventListener("keydown", stop, { signal });
    window.addEventListener("resize", stop, { signal });
    window.addEventListener("hashchange", stop, { signal });
    return () => {
      listeners.abort();
      stop();
    };
  }, [reduceMotion]);

  return null;
}
