import { Children, useLayoutEffect, useRef, useState } from "react";
import type { HomeCardLayoutProps } from "./home-card-layout";
import "./home-card-layout.css";

const gap = 16;
const roomToStartCard = 96;
type Position = { column: number; row: number; span: number; height: number; fill?: boolean };

function placeCards(heights: number[], empty: boolean[]) {
  const positions = new Map<number, Position>();
  const visible = heights.flatMap((height, index) => (height > 0 ? [index] : []));
  const ends = [1, 1];
  for (let i = 0; i < visible.length; i += 1) {
    const index = visible[i]!;
    const height = heights[index]!;
    const shorter = ends[0]! <= ends[1]! ? 0 : 1;
    const taller = 1 - shorter;
    const available = ends[taller]! - ends[shorter]!;
    if (available >= Math.min(height + gap, roomToStartCard)) {
      positions.set(index, { column: shorter + 1, row: ends[shorter]!, span: 1, height });
      ends[shorter] = ends[shorter]! + height + gap;
      continue;
    }

    const row = ends[taller]!;
    const next = visible[i + 1];
    if (next === undefined) {
      positions.set(index, { column: 1, row, span: 2, height });
      break;
    }
    const nextHeight = heights[next]!;
    const matchHeight = empty[index] && empty[next];
    const leftHeight = matchHeight ? Math.max(height, nextHeight) : height;
    const rightHeight = matchHeight ? leftHeight : nextHeight;
    positions.set(index, {
      column: 1,
      row,
      span: 1,
      height: leftHeight,
      fill: leftHeight > height,
    });
    positions.set(next, {
      column: 2,
      row,
      span: 1,
      height: rightHeight,
      fill: rightHeight > nextHeight,
    });
    ends[0] = row + leftHeight + gap;
    ends[1] = row + rightHeight + gap;
    i += 1;
  }
  return positions;
}

export function HomeCardLayout({ children }: HomeCardLayoutProps) {
  const cards = Children.toArray(children);
  const grid = useRef<HTMLDivElement>(null);
  const lastHalfWidthHeight = useRef(new WeakMap<Element, number>());
  const [positions, setPositions] = useState<Map<number, Position>>();

  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const measure = () => {
      const tiles = Array.from(element.children);
      const actual = tiles.map((tile) =>
        Math.ceil(tile.firstElementChild?.getBoundingClientRect().height ?? 0),
      );
      const heights = tiles.map((tile, index) => {
        const height = actual[index]!;
        if (height === 0 || tile.getAttribute("data-span") !== "2") {
          lastHalfWidthHeight.current.set(tile, height);
          return height;
        }
        // Use the two-column measurement to avoid switching widths when text wraps differently.
        return lastHalfWidthHeight.current.get(tile) ?? height;
      });
      const next = placeCards(
        heights,
        tiles.map((tile) => Boolean(tile.querySelector("[data-home-empty]"))),
      );
      for (const [index, position] of next) {
        if (position.span === 2) position.height = actual[index]!;
      }
      setPositions((previous) =>
        previous?.size === next.size &&
        [...next].every(([i, p]) => {
          const old = previous.get(i);
          return (
            old?.row === p.row &&
            old.column === p.column &&
            old.span === p.span &&
            old.height === p.height &&
            old.fill === p.fill
          );
        })
          ? previous
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    const observeCards = () => {
      observer.disconnect();
      for (const tile of Array.from(element.children)) {
        if (tile.firstElementChild) observer.observe(tile.firstElementChild);
      }
      measure();
    };
    const childrenObserver = new MutationObserver(observeCards);
    childrenObserver.observe(element, { childList: true });
    const emptyObserver = new MutationObserver(measure);
    emptyObserver.observe(element, {
      attributes: true,
      attributeFilter: ["data-home-empty"],
      subtree: true,
    });
    observeCards();
    return () => {
      observer.disconnect();
      childrenObserver.disconnect();
      emptyObserver.disconnect();
    };
  }, []);

  return (
    <div
      ref={grid}
      style={{
        display: "grid",
        position: "relative",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gridAutoRows: positions ? "1px" : undefined,
        columnGap: gap,
        rowGap: positions ? undefined : gap,
        alignItems: "start",
      }}
    >
      {cards.map((card, index) => {
        const position = positions?.get(index);
        return (
          <div
            key={typeof card === "object" && "key" in card ? card.key : index}
            data-span={position?.span}
            className={position?.fill ? "kc-home-card-fill" : undefined}
            style={{
              minWidth: 0,
              gridColumn: position ? `${position.column} / span ${position.span}` : undefined,
              gridRow: position ? `${position.row} / span ${position.height}` : undefined,
              position: positions && !position ? "absolute" : undefined,
              width: positions && !position ? "calc((100% - 16px) / 2)" : undefined,
              visibility: positions && !position ? "hidden" : undefined,
            }}
          >
            <div>{card}</div>
          </div>
        );
      })}
    </div>
  );
}
