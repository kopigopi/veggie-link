export type Position = { row: number; col: number };
export type Board = (number | null)[][];
export type Mode = 'casual' | 'timed';
export type Status = 'playing' | 'paused' | 'won' | 'lost';
export type Game = {
  board: Board; mode: Mode; level: number; score: number; baseScore: number;
  remainingMs: number; totalMs: number; seed: number; status: Status;
};

// Saved boards use the array index as the tile ID.
export const FRUITS = ['Strawberry', 'Apple', 'Orange', 'Lemon', 'Grapes', 'Carrot', 'Broccoli', 'Eggplant',
  'Banana', 'Watermelon', 'Pear', 'Peach', 'Pineapple', 'Cherry', 'Blueberry', 'Kiwi',
  'Corn', 'Pumpkin', 'Tomato', 'Cucumber', 'Cabbage', 'Mushroom', 'Bell Pepper', 'Radish'] as const;
export const ASSETS = ['strawberry', 'apple', 'orange', 'lemon', 'grapes', 'carrot', 'broccoli', 'eggplant',
  'banana', 'watermelon', 'pear', 'peach', 'pineapple', 'cherry', 'blueberry', 'kiwi',
  'corn', 'pumpkin', 'tomato', 'cucumber', 'cabbage', 'mushroom', 'bell-pepper', 'radish'] as const;
export const BOARD_ROWS = 12;
export const BOARD_COLS = 6;
export const BOARD_PAIRS = BOARD_ROWS * BOARD_COLS / 2;
export type BoardSize = { rows: number; cols: number };
export const PORTRAIT_BOARD: BoardSize = { rows: BOARD_ROWS, cols: BOARD_COLS };

/** Choose once at stage start; resizing only changes how this board is displayed. */
export function boardSize(width: number, height: number, portrait: boolean): BoardSize {
  if (portrait) return PORTRAIT_BOARD;
  const cell = Math.max(48, Math.min(96, (height - 12) / 7));
  const rows = Math.max(2, Math.floor((height - 12) / cell));
  let cols = Math.max(2, Math.floor((width - 12) / cell));
  if (rows * cols % 2) cols--;
  return { rows, cols };
}
export const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;
export const remaining = (board: Board) => board.reduce((n, row) => n + row.filter(x => x !== null).length, 0);

export function random(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rng: () => number) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Search one cell of empty border as well as the board, with at most two bends. */
export function findPath(board: Board, a: Position, b: Position): Position[] | null {
  const rows = board.length, cols = board[0]?.length ?? 0;
  const at = (p: Position) => board[p.row]?.[p.col];
  if (!rows || samePosition(a, b) || at(a) == null || at(a) !== at(b)) return null;
  const clear = (p: Position, q: Position) => {
    if (p.row !== q.row && p.col !== q.col) return false;
    const dr = Math.sign(q.row - p.row), dc = Math.sign(q.col - p.col);
    let row = p.row, col = p.col;
    for (;;) {
      if (board[row]?.[col] != null && !(row === a.row && col === a.col) && !(row === b.row && col === b.col)) return false;
      if (row === q.row && col === q.col) return true;
      row += dr; col += dc;
    }
  };
  if (clear(a, b)) return [a, b];
  for (const corner of [{ row: a.row, col: b.col }, { row: b.row, col: a.col }]) {
    if (clear(a, corner) && clear(corner, b)) return [a, corner, b];
  }
  // All two-bend paths have either a shared intermediate row or column.
  // Enumeration avoids allocating a BFS queue for every generation candidate.
  for (let row = -1; row <= rows; row++) {
    const p = { row, col: a.col }, q = { row, col: b.col };
    if (clear(a, p) && clear(p, q) && clear(q, b)) return [a, p, q, b];
  }
  for (let col = -1; col <= cols; col++) {
    const p = { row: a.row, col }, q = { row: b.row, col };
    if (clear(a, p) && clear(p, q) && clear(q, b)) return [a, p, q, b];
  }
  return null;
}

export type Move = { a: Position; b: Position; path: Position[] };
function* moves(board: Board): Generator<Move> {
  const groups = new Map<number, Position[]>();
  board.forEach((row, r) => row.forEach((value, c) => {
    if (value !== null) {
      const group = groups.get(value) ?? [];
      group.push({ row: r, col: c });
      groups.set(value, group);
    }
  }));
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
      const path = findPath(board, group[i], group[j]);
      if (path) yield { a: group[i], b: group[j], path };
    }
  }
}

export function findMove(board: Board): Move | null {
  return moves(board).next().value ?? null;
}

export function removePair(board: Board, a: Position, b: Position): Board {
  return board.map((row, r) => row.map((value, c) =>
    (r === a.row && c === a.col) || (r === b.row && c === b.col) ? null : value));
}

/** Empty row/column corridors expose every pair reachable with at most two bends. */
function* occupancyMoves(board: Board): Generator<Move> {
  const rows = board.length, cols = board[0].length;
  const seen = new Set<number>();
  const cells = rows * cols;
  for (const transposed of [false, true]) {
    const lines = transposed ? cols : rows, length = transposed ? rows : cols;
    const position = (line: number, index: number): Position => transposed ?
      { row: index, col: line } : { row: line, col: index };
    const occupied = (line: number, index: number) => {
      const p = position(line, index);
      return board[p.row]?.[p.col] != null;
    };
    for (let line = -1; line <= lines; line++) {
      let left = -2;
      for (let right = -1; right <= length + 1; right++) {
        if (right <= length && !occupied(line, right)) continue;
        const endpoints: Position[] = [];
        if (left >= 0) endpoints.push(position(line, left));
        if (right < length) endpoints.push(position(line, right));
        for (let index = left + 1; index < right; index++) {
          if (index < 0 || index >= length) continue;
          for (const direction of [-1, 1]) {
            for (let other = line + direction; other >= 0 && other < lines; other += direction) {
              if (occupied(other, index)) { endpoints.push(position(other, index)); break; }
            }
          }
        }
        for (let i = 0; i < endpoints.length; i++) for (let j = i + 1; j < endpoints.length; j++) {
          const a = endpoints[i], b = endpoints[j];
          const first = a.row * cols + a.col, second = b.row * cols + b.col;
          if (first === second) continue;
          const key = Math.min(first, second) * cells + Math.max(first, second);
          if (seen.has(key)) continue;
          seen.add(key);
          const path = findPath(board, a, b);
          if (path) yield { a, b, path };
        }
        left = right;
      }
    }
  }
}

/** Generate an occupancy removal plan first; assigning equal icons to its pairs proves a full solution. */
export function arrange(mask: Board, pairs: number[], seed: number, complexity = .35): { board: Board; solution: Move[] } {
  const rng = random(seed);
  let work: Board = mask.map(row => row.map(x => x === null ? null : 0));
  const output = work.map(row => row.slice());
  const solution: Move[] = [];
  for (const value of shuffled(pairs, rng)) {
    let move: Move | null = null, best = -Infinity;
    const extent = work.length + work[0].length - 2 || 1;
    const direction = rng() < complexity ? 1 : -1;
    for (const candidate of occupancyMoves(work)) {
      const distance = Math.abs(candidate.a.row - candidate.b.row) + Math.abs(candidate.a.col - candidate.b.col);
      const effort = .6 * distance / extent + .4 * (candidate.path.length - 2) / 2;
      const preference = direction * effort + rng() * .12;
      if (preference > best) { best = preference; move = candidate; }
    }
    if (!move) throw new Error('An even occupancy mask must admit a pair');
    output[move.a.row][move.a.col] = value;
    output[move.b.row][move.b.col] = value;
    work = removePair(work, move.a, move.b);
    solution.push(move);
  }
  return { board: output, solution };
}

export function generate(rows: number, cols: number, kinds: number, seed: number, complexity = .35) {
  if (rows < 1 || cols < 1 || rows * cols % 2 || kinds < 1 || kinds > FRUITS.length) throw new Error('Invalid board dimensions');
  return arrange(Array.from({ length: rows }, () => Array<number>(cols).fill(0)),
    Array.from({ length: rows * cols / 2 }, (_, i) => i % kinds), seed, complexity);
}

export type Difficulty = { progress: number; kinds: number; complexity: number; target: number; totalMs: number };

const CASUAL_DIFFICULTY: Difficulty = { progress: 0, kinds: 12, complexity: .3, target: .26, totalMs: 0 };

/** A bounded curve approaches expert layouts without making the clock unplayable. */
export function levelDifficulty(level: number): Difficulty {
  const progress = 1 - Math.exp(-Math.log(100) * (Math.max(1, level) - 1) / 99);
  return { progress, kinds: Math.min(FRUITS.length, CASUAL_DIFFICULTY.kinds + Math.floor(progress * 13)),
    complexity: CASUAL_DIFFICULTY.complexity + .7 * progress, target: CASUAL_DIFFICULTY.target + .49 * progress,
    totalMs: Math.round(180000 - 30000 * progress) };
}

/** Structural rating along a proved solution; this is an estimate of human difficulty. */
export function analyzeLayout(board: Board, solution: Move[]) {
  let work = board;
  let scarcity = 0, bends = 0, samples = 0, distance = 0, initiallyBlocked = 0;
  const extent = board.length + board[0].length - 2 || 1;
  for (let index = 0; index < solution.length; index++) {
    const { a, b } = solution[index];
    distance += (Math.abs(a.row - b.row) + Math.abs(a.col - b.col)) / extent;
    if (!findPath(board, a, b)) initiallyBlocked++;
    if (index % 5 === 0) {
      const available = [...moves(work)];
      scarcity += 1 - Math.min(1, available.length / (remaining(work) / 2));
      bends += available.reduce((sum, move) => sum + (move.path.length - 2) / 2, 0) / Math.max(1, available.length);
      samples++;
    }
    work = removePair(work, a, b);
  }
  const opening = [...moves(board)];
  const blocked = initiallyBlocked / Math.max(1, solution.length);
  const spread = distance / Math.max(1, solution.length);
  const score = .45 * scarcity / Math.max(1, samples) + .2 * bends / Math.max(1, samples) + .2 * blocked + .15 * spread;
  return { score, openingMoves: opening.length,
    adjacentMoves: opening.filter(move => Math.abs(move.a.row - move.b.row) + Math.abs(move.a.col - move.b.col) === 1).length,
    blocked, spread };
}

function gradedArrangement(mask: Board, pairs: number[], seed: number, difficulty: Difficulty) {
  let best: ReturnType<typeof arrange> | null = null, error = Infinity;
  // A fixed search budget keeps generation bounded on mobile devices.
  for (let candidate = 0; candidate < 12; candidate++) {
    const complexity = candidate < 9 ? candidate / 8 :
      Math.max(0, Math.min(1, difficulty.complexity + (candidate - 10) * .08));
    const generated = arrange(mask, pairs, (seed + Math.imul(candidate, 0x9e3779b9)) >>> 0, complexity);
    const delta = Math.abs(analyzeLayout(generated.board, generated.solution).score - difficulty.target);
    if (delta < error) { best = generated; error = delta; }
  }
  return best!;
}

export function generateGame(mode: Mode, seed: number, level = 1, size: BoardSize = PORTRAIT_BOARD) {
  if (!Number.isInteger(size.rows) || !Number.isInteger(size.cols) || size.rows < 2 || size.cols < 2 || size.rows * size.cols % 2) {
    throw new Error('Invalid board dimensions');
  }
  const difficulty = mode === 'timed' ? levelDifficulty(level) : CASUAL_DIFFICULTY;
  const palette = shuffled(Array.from({ length: FRUITS.length }, (_, index) => index), random(seed ^ 0xa511e9b3)).slice(0, difficulty.kinds);
  const mask = Array.from({ length: size.rows }, () => Array<number>(size.cols).fill(0));
  const pairs = Array.from({ length: size.rows * size.cols / 2 }, (_, index) => palette[index % palette.length]);
  return gradedArrangement(mask, pairs, seed, difficulty);
}

export function shuffleBoard(board: Board, seed: number, difficulty?: Difficulty): Board {
  const counts = new Map<number, number>();
  board.flat().forEach(x => { if (x !== null) counts.set(x, (counts.get(x) ?? 0) + 1); });
  const pairs = [...counts].flatMap(([value, count]) => {
    if (count % 2) throw new Error('Tiles must occur in pairs');
    return Array<number>(count / 2).fill(value);
  });
  return difficulty ? gradedArrangement(board, pairs, seed, difficulty).board : arrange(board, pairs, seed).board;
}

export function startGame(mode: Mode, seed = Math.floor(Math.random() * 4294967296), level = 1, score = 0, size: BoardSize = PORTRAIT_BOARD): Game {
  const totalMs = mode === 'casual' ? 0 : Math.round(levelDifficulty(level).totalMs * size.rows * size.cols / (BOARD_PAIRS * 2));
  return { board: generateGame(mode, seed, level, size).board,
    mode, level, score, baseScore: score, totalMs, remainingMs: totalMs, seed, status: 'playing' };
}

export function tick(game: Game, elapsedMs: number): Game {
  if (game.status !== 'playing' || game.mode === 'casual') return game;
  const remainingMs = Math.max(0, game.remainingMs - Math.max(0, elapsedMs));
  return { ...game, remainingMs, status: remainingMs === 0 ? 'lost' : 'playing' };
}

export function match(game: Game, a: Position, b: Position): { game: Game; path: Position[] | null; reshuffled: boolean } {
  if (game.status !== 'playing') return { game, path: null, reshuffled: false };
  const path = findPath(game.board, a, b);
  if (!path) return { game, path: null, reshuffled: false };
  let board = removePair(game.board, a, b);
  const won = remaining(board) === 0;
  const reshuffled = !won && !findMove(board);
  if (reshuffled) board = shuffleBoard(board, game.seed + game.score + 31, game.mode === 'timed' ? levelDifficulty(game.level) : undefined);
  const bonus = won && game.mode === 'timed' ? Math.floor(game.remainingMs / 1000) * 5 : 0;
  return { game: { ...game, board, score: game.score + 100 + bonus, status: won ? 'won' : 'playing' }, path, reshuffled };
}
