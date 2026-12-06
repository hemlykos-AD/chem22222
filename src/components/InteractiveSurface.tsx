import { motion } from "motion/react";
import { Link, type LinkProps } from "react-router";
import { springs } from "../lib/motion";

const MotionLink = motion.create(Link);

type InteractiveSurfaceProps = Omit<
  LinkProps,
  "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
>;

export function InteractiveSurface({ children, ...props }: InteractiveSurfaceProps) {
  return (
    <MotionLink
      {...props}
      whileHover={{ y: -2, scale: 1.008 }}
      whileTap={{ y: 0, scale: 0.986 }}
      transition={springs.tactile}
    >
      {children}
    </MotionLink>
  );
}
