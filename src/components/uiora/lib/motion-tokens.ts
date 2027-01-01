export const motionTokens = {
  /** Interface motion stays under 300ms; exits are quicker than entries. */
  duration: { instant: 0.08, fast: 0.14, exit: 0.12, standard: 0.18, considered: 0.28 },
  ease: {
    enter: [0.16, 1, 0.3, 1],
    exit: [0.7, 0, 0.84, 0],
    standard: [0.22, 1, 0.36, 1],
    /** For elements that move while already on screen. */
    inOut: [0.65, 0, 0.35, 1],
  },
  spring: {
    responsive: { type: "spring", stiffness: 520, damping: 44 },
    gentle: { type: "spring", stiffness: 340, damping: 34 },
    /** Presses, toggles, thumbs, and small indicators. Settles fast and never overshoots, so nothing jitters. */
    snappy: { type: "spring", visualDuration: 0.16, bounce: 0 },
    /** Panels, height changes, and layout shifts. Critically damped, never overshoots. */
    smooth: { type: "spring", visualDuration: 0.24, bounce: 0 },
    /** Shape morphs, shared layout highlights, and width changes that follow new content. No bounce: sizes and positions settle without overshoot. */
    morph: { type: "spring", visualDuration: 0.24, bounce: 0 },
    /** Measured controls settle within a pixel in about a quarter second. Physical springs keep velocity on reversal. */
    resize: { type: "spring", stiffness: 1156, damping: 68 },
    collapse: { type: "spring", stiffness: 1764, damping: 84 },
    /** Rolling digits and counters. Longer and critically damped so a wheel glides through its steps and eases into place. */
    roll: { type: "spring", visualDuration: 0.6, bounce: 0 },
  },
  /** Press depth a theme can lighten through --press-scale and --press-scale-icon. */
  press: { scale: 0.97, icon: 0.97, wide: 0.985 },
  /** Stagger steps in seconds. Keep total stagger under roughly 0.4s. */
  stagger: { char: 0.016, word: 0.04, line: 0.08, item: 0.035 },
  /** Blur radii in px for text and content crossfades. Keep blur small and brief. */
  blur: { subtle: 2, soft: 4, text: 8 },
} as const;

/** A press scale a theme can lighten. Resolve --press-scale on the element so a theme sets the depth and the fallback holds otherwise. */
export function pressScale(fallback: number, kind: "base" | "icon" = "base"): string {
  return `var(--press-scale${kind === "icon" ? "-icon" : ""}, ${fallback})`;
}

/** Overlay two faces in place: let the edge move first, then bring the incoming face through the outgoing one. */
export function morphFade(reduced: boolean) {
  const { duration, ease, stagger } = motionTokens;
  return {
    initial: reduced ? (false as const) : { opacity: 0 },
    animate: { opacity: 1 },
    exit: {
      opacity: 0,
      transition: { duration: reduced ? 0 : duration.instant, ease: "linear" as const },
    },
    transition: {
      duration: reduced ? 0 : duration.fast,
      delay: reduced ? 0 : stagger.item,
      ease: ease.enter,
    },
  };
}
