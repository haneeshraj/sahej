/**
 * Which tools of a board section show, and how many wait behind its "N more" tile.
 * Secondary tools (`more`) fold away only when at least two of them would, and only when the
 * section keeps something else to show: a fold hiding one tool saves no room.
 */
export function foldSection<T extends { more?: boolean }>(list: T[], open: boolean): { shown: T[]; folded: number } {
  const main = list.filter((t) => !t.more);
  const extra = list.length - main.length;
  if (!main.length || extra < 2) return { shown: list, folded: 0 };
  return { shown: open ? list : main, folded: extra };
}
