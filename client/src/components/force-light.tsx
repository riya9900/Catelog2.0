"use client";

import { useLayoutEffect } from "react";

/**
 * Forces the light theme while mounted (used on /auth only).
 * Does not touch the user's saved theme preference — it only toggles the
 * class on <html> and restores it on unmount.
 */
export function ForceLight() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    const prevScheme = root.style.colorScheme;

    const apply = () => {
      root.classList.remove("dark");
      root.classList.add("light");
      root.style.colorScheme = "light";
    };
    apply();

    // next-themes may re-apply "dark" (system change etc.) — keep it light.
    const mo = new MutationObserver(() => {
      if (root.classList.contains("dark")) apply();
    });
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });

    return () => {
      mo.disconnect();
      root.classList.remove("light");
      if (hadDark) root.classList.add("dark");
      root.style.colorScheme = prevScheme;
    };
  }, []);

  return null;
}
