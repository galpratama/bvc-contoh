"use client";

import { MotionConfig, motion } from "motion/react";
import type { ReactNode } from "react";

const offsets = {
  bottom: { x: 0, y: 24 },
  left: { x: -48, y: 0 },
  right: { x: 48, y: 0 },
};

// Fade + geser masuk saat elemen masuk viewport, sekali saja.
// reducedMotion="user": gerakan dimatikan kalau pengunjung memilih reduced motion.
export function Reveal({
  children,
  delay = 0,
  from = "bottom",
  className,
}: {
  children: ReactNode;
  delay?: number;
  from?: keyof typeof offsets;
  className?: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={className}
        initial={{ opacity: 0, ...offsets[from] }}
        whileInView={{ opacity: 1, x: 0, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.7, delay, ease: [0.21, 0.47, 0.32, 0.98] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
