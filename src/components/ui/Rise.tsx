"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Fragment } from "react";

/** A headline whose words rise out of a mask, one after another. */
export function Rise({ text, className, delay = 0, as = "h1" }: { text: string; className?: string; delay?: number; as?: "h1" | "h2" | "p" }) {
  const reduce = useReducedMotion();
  const Tag = as;
  if (reduce) return <Tag className={className}>{text}</Tag>;
  return (
    <Tag className={className} aria-label={text}>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="rise-w" aria-hidden>
            <motion.span
              initial={{ y: "110%", rotate: 3 }}
              animate={{ y: "0%", rotate: 0 }}
              transition={{ duration: 1, delay: delay + i * 0.06, ease: [0.16, 1, 0.3, 1] }}
            >
              {w}
            </motion.span>
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}
