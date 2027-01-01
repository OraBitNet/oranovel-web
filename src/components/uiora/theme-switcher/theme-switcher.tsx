"use client";

import { useEffect, useState } from "react";
import { Contrast, Eclipse, Moon, MoonStar, Sun, Sunrise, Sunset } from "lucide-react";
import { Button } from "../button/button";
import { cx } from "../lib/cx";
import styles from "./theme-switcher.module.css";

export type ThemeSwitcherVariant = "reveal" | "eclipse" | "split" | "rise";
export type Theme = "light" | "dark";

export interface ThemeSwitcherProps {
  /** Current appearance. The control is controlled: pass the live theme and handle changes in onThemeChange. */
  theme: Theme;
  /** How the incoming face enters. reveal turns it in, eclipse slides it, split opens it from a seam, rise lifts it up. */
  variant?: ThemeSwitcherVariant;
  /** Called with the next theme, the active variant and the trigger element, so the page can run its own view transition. */
  onThemeChange: (next: Theme, variant: ThemeSwitcherVariant, trigger: HTMLElement) => void;
  /** Accessible name. Defaults to "Switch to <next> mode". */
  label?: string;
  /** Collapse to a square icon-only button. Pair with an aria-label or visible label elsewhere. */
  iconOnly?: boolean;
}

/** A stored preference usually reaches the theme prop just after hydration. That correction swaps the icon in place;
 *  only changes after the first painted frames animate, so a page that loads in dark mode never spins its switches. */
function useSettled() {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setSettled(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);
  return settled;
}

const faces = {
  reveal: [Sun, Moon],
  eclipse: [Eclipse, Moon],
  split: [Contrast, MoonStar],
  rise: [Sunrise, Sunset],
} as const;

export function ThemeSwitcher({ theme, variant = "reveal", onThemeChange, label, iconOnly = false }: ThemeSwitcherProps) {
  const settled = useSettled();
  const [Light, Dark] = faces[variant];
  const next = theme === "light" ? "dark" : "light";
  const classes = cx(styles.themeSwitch, styles[variant], iconOnly && styles.iconOnly, settled && styles.settled);

  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      className={classes}
      data-theme={theme}
      aria-label={label ?? `Switch to ${next} mode`}
      aria-pressed={theme === "dark"}
      onClick={(event) => onThemeChange(next, variant, event.currentTarget)}
    >
      <span className={styles.iconWrap}>
        <span className={styles.sun}>
          <Light size={16} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <span className={styles.moon}>
          <Dark size={16} strokeWidth={1.6} aria-hidden="true" />
        </span>
      </span>
      {!iconOnly && <span className={styles.label}>Switch theme</span>}
    </Button>
  );
}

export default ThemeSwitcher;
