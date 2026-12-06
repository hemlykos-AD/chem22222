export const springs = {
  micro: { type: "spring", stiffness: 620, damping: 38, mass: 0.55 },
  tactile: { type: "spring", stiffness: 470, damping: 32, mass: 0.7 },
  smooth: { type: "spring", stiffness: 360, damping: 34, mass: 0.82 },
  overlay: { type: "spring", stiffness: 420, damping: 36, mass: 0.78 },
} as const;

export const easings = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const pageMotion = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
  transition: { duration: 0.28, ease: easings.out },
};

export const resultListMotion = {
  visible: { transition: { staggerChildren: 0.025, delayChildren: 0.015 } },
  hidden: {},
};

export const resultItemMotion = {
  hidden: { opacity: 0, y: 5 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: easings.out } },
};
