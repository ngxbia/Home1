import { useMemo, type CSSProperties, type ReactNode } from "react";
import { polityColors } from "../domain/project";
import type { Group } from "../domain/types";
import { useEditor } from "../state/store";
import { swatchStyle } from "../ui/viewModel";

/** The colour each polity is drawn in (confederation shades, union tints), recomputed when polities change. */
export function usePolityColors(): Map<string, string> {
  const groups = useEditor((s) => s.project.groups);
  return useMemo(() => polityColors({ groups }), [groups]);
}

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

/** A polity's swatch in its drawn colour (pass a group with an `id`), or a plain colour/pattern sample. */
export function Swatch({
  group,
  size,
  style,
}: {
  group: Pick<Group, "color" | "pattern"> & { id?: string };
  size?: "xs" | "s";
  style?: CSSProperties;
}) {
  const colors = usePolityColors();
  const color = (group.id && colors.get(group.id)) || group.color;
  return (
    <span className={size ? `swb ${size}` : "swb"} style={{ ...swatchStyle({ color, pattern: group.pattern }), ...style }} aria-hidden="true" />
  );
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
