import { memo, useLayoutEffect, useRef, useState } from 'react';
import { ASSETS, FRUITS, samePosition, type Board as BoardData, type Position } from '../game/engine';

type Props = { board: BoardData; selected: Position | null; hint: Position[]; path: Position[]; disabled: boolean; onTile: (p: Position) => void };
export const Board = memo(function Board({ board, selected, hint, path, disabled, onTile }: Props) {
  const rows = board.length, cols = board[0].length;
  const ref = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ transposed: false, width: 0, height: 0, gutter: 6 });
  useLayoutEffect(() => {
    const space = ref.current!.parentElement!;
    // Choose the orientation that gives each tile more space, without changing
    // logical coordinates in the game, saved progress, or matching paths.
    const update = (width: number, height: number) => {
      const gutter = Math.max(6, Math.min(12, Math.min(width / cols, height / rows) * .12));
      const normalSize = Math.min((width - 2 * gutter) / cols, (height - 2 * gutter) / rows);
      const transposedSize = Math.min((width - 2 * gutter) / rows, (height - 2 * gutter) / cols);
      const transposed = transposedSize > normalSize;
      const displayRows = transposed ? cols : rows, displayCols = transposed ? rows : cols;
      // Modest rectangular cells use more of tall and wide screens while keeping
      // the illustrations undistorted. The path gutter stays a few pixels wide.
      const gridWidth = Math.min(width - 2 * gutter, (height - 2 * gutter) / displayRows * displayCols * 1.24);
      const gridHeight = Math.min(height - 2 * gutter, gridWidth / displayCols * displayRows * 1.18);
      setLayout({ transposed, width: gridWidth + 2 * gutter, height: gridHeight + 2 * gutter, gutter });
    };
    update(space.clientWidth, space.clientHeight);
    const observer = new ResizeObserver(([entry]) => update(entry.contentRect.width, entry.contentRect.height));
    observer.observe(space);
    return () => observer.disconnect();
  }, [rows, cols]);
  const { transposed, width, height, gutter } = layout;
  const displayRows = transposed ? cols : rows, displayCols = transposed ? rows : cols;
  const cellWidth = (width - 2 * gutter) / displayCols, cellHeight = (height - 2 * gutter) / displayRows;
  const cellStyle = (row: number, col: number) => ({ gridRow: (transposed ? col : row) + 1, gridColumn: (transposed ? row : col) + 1 });
  const coordinate = (index: number, count: number, size: number, extent: number) =>
    index < 0 ? gutter / 2 : index >= count ? extent - gutter / 2 : gutter + (index + .5) * size;
  const pathPoints = path.map(p => {
    const row = transposed ? p.col : p.row, col = transposed ? p.row : p.col;
    return `${coordinate(col, displayCols, cellWidth, width)},${coordinate(row, displayRows, cellHeight, height)}`;
  }).join(' ');
  return <div ref={ref} className="board" style={{ width, height }} aria-label="Game board" data-transposed={transposed}>
    <div className="tile-grid" style={{ inset: gutter, gridTemplateColumns: `repeat(${displayCols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${displayRows}, minmax(0, 1fr))` }} role="group" aria-label={`${rows} rows, ${cols} columns`}>
      {board.flatMap((row, r) => row.map((fruit, c) => {
        const p = { row: r, col: c };
        const highlighted = hint.some(x => samePosition(x, p));
        return fruit === null ? <span key={`${r}-${c}`} className="empty-tile" style={cellStyle(r, c)} aria-hidden="true" /> :
          <button key={`${r}-${c}`} className={`tile ${selected && samePosition(selected, p) ? 'selected' : ''} ${highlighted ? 'hinted' : ''}`}
            style={cellStyle(r, c)}
            aria-label={`R${r + 1}C${c + 1} ${FRUITS[fruit]}`} aria-pressed={!!selected && samePosition(selected, p)}
            data-row={r} data-col={c} data-fruit={fruit} disabled={disabled} onClick={() => onTile(p)}>
            <img src={`/assets/${ASSETS[fruit]}.png`} alt="" draggable="false" />
          </button>;
      }))}
    </div>
    {path.length > 1 && width > 0 ? <svg className="link-path" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={pathPoints} fill="none" stroke="#ffca52" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={pathPoints} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg> : null}
  </div>;
});
