import type { CSSProperties, ReactNode } from "react";
import type { Group } from "../domain/types";
import { swatchStyle } from "../ui/viewModel";

/** Lucide icon defaults from the design system: 15px, stroke-width 1.5. */
export const ic = { size: 15, strokeWidth: 1.5, className: "lu", "aria-hidden": true } as const;

/** The four "+" registration marks of a `.blueprint` frame. */
export const Corners = () => (
  <>
    <i className="corner tl" />
    <i className="corner tr" />
    <i className="corner bl" />
    <i className="corner br" />
  </>
);

export function Swatch({ group, size, style }: { group: Pick<Group, "color" | "pattern">; size?: "xs" | "s"; style?: CSSProperties }) {
  return <span className={size ? `swb ${size}` : "swb"} style={{ ...swatchStyle(group), ...style }} aria-hidden="true" />;
}

/** Comparison parts joined with " · ", world comparisons in bold (as in the prototype). */
export function Parts({ parts }: { parts: { text: string; strong?: boolean }[] }) {
  const out: ReactNode[] = [];
  parts.forEach((p, i) => {
    if (i) out.push(" · ");
    out.push(p.strong ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>);
  });
  return <>{out}</>;
}
