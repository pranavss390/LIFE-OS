"use client";

import { motion } from "framer-motion";
import { Fragment } from "react";

/** A headline whose words rise out of a mask, one after another. */
export function Rise({ text, className, delay = 0, as = "h1", style }: { text: string; className?: string; style?: React.CSSProperties; delay?: number; as?: "h1" | "h2" | "p" }) {
  const Tag = as;
  return (
    <Tag className={className} style={style} aria-label={text}>
      {text.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="rise-w" aria-hidden>
            <motion.span
              initial={{ y: "110%", rotate: 3 }}
              animate={{ y: "0%", rotate: 0 }}
              transition={{ duration: 0.4, delay: delay + Math.min(i, 6) * 0.02, ease: [0.16, 1, 0.3, 1] }}
            >
              {w}
            </motion.span>
          </span>
        </Fragment>
      ))}
    </Tag>
  );
}
