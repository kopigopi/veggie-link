import { describe, expect, it } from 'vitest';
import { analyzeLayout, boardSize, BOARD_PAIRS, FRUITS, findMove, findPath, generate, generateGame, levelDifficulty, match, random, remaining, removePair, shuffleBoard, startGame, tick, type Board, type Position } from './engine';

function validatePath(board: Board, path: Position[]) {
  expect(path.length).toBeGreaterThanOrEqual(2);
  expect(path.length).toBeLessThanOrEqual(4);
  const end = path.at(-1)!;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    expect(a.row === b.row || a.col === b.col).toBe(true);
    const dr = Math.sign(b.row - a.row), dc = Math.sign(b.col - a.col);
    let r = a.row + dr, c = a.col + dc;
    while (true) {
      expect(r >= -1 && r <= board.length && c >= -1 && c <= board[0].length).toBe(true);
      if (r !== end.row || c !== end.col) expect(board[r]?.[c] == null).toBe(true);
      if (r === b.row && c === b.col) break;
      r += dr; c += dc;
    }
  }
}

// Independent direction-state BFS checks the engine's corner enumeration.
function oracle(board: Board, a: Position, b: Position) {
  const directions = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const queue = [{ ...a, direction: -1, turns: 0 }];
  const visited = new Set<string>();
  for (let index = 0; index < queue.length; index++) {
    const current = queue[index];
    for (let direction = 0; direction < directions.length; direction++) {
      const [dr, dc] = directions[direction];
      const row = current.row + dr, col = current.col + dc;
      const turns = current.turns + (current.direction < 0 || current.direction === direction ? 0 : 1);
      if (turns > 2 || row < -1 || row > board.length || col < -1 || col > board[0].length) continue;
      if (row === b.row && col === b.col) return true;
      if (board[row]?.[col] != null) continue;
      const key = `${row},${col},${direction},${turns}`;
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ row, col, direction, turns });
    }
  }
  return false;
}

describe('classic paths', () => {
  it('connects straight, rejects different fruit and the same cell', () => {
    expect(findPath([[0,null,0]],{row:0,col:0},{row:0,col:2})).toHaveLength(2);
    expect(findPath([[0,1]],{row:0,col:0},{row:0,col:1})).toBeNull();
    expect(findPath([[0,0]],{row:0,col:0},{row:0,col:0})).toBeNull();
  });
  it('allows two turns around the outside and rejects blocked interior pairs', () => {
    const board: Board = [[0,1,0],[1,1,1],[1,1,1]];
    const path = findPath(board,{row:0,col:0},{row:0,col:2})!;
    validatePath(board,path); expect(path.some(p=>p.row===-1)).toBe(true);
    expect(findPath([[1,1,1,1,1],[1,0,1,0,1],[1,1,1,1,1]],{row:1,col:1},{row:1,col:3})).toBeNull();
  });
  it('matches an independent exhaustive oracle for 400 randomized occupancies', () => {
    const rng = random(8181);
    for(let i=0;i<400;i++) {
      const board:Board = Array.from({length:4},()=>Array.from({length:4},()=>rng()<.45?null:1));
      const a={row:Math.floor(rng()*4),col:Math.floor(rng()*4)}, b={row:Math.floor(rng()*4),col:Math.floor(rng()*4)};
      if(a.row===b.row && a.col===b.col) continue;
      board[a.row][a.col]=0; board[b.row][b.col]=0;
      const path=findPath(board,a,b);
      expect(!!path,JSON.stringify({board,a,b})).toBe(oracle(board,a,b));
      if(path) validatePath(board,path);
    }
  });
});

describe('solvable generation and shuffle', () => {
  it('is reproducible and every recorded solution clears the board across 150 seeds', () => {
    expect(generate(8,6,8,12)).toEqual(generate(8,6,8,12));
    for(let seed=0;seed<150;seed++) {
      const generated=generate([6,8,10][seed%3],6,8,seed);
      let board=generated.board;
      for(const {a,b} of generated.solution) {
        const path=findPath(board,a,b); expect(path).not.toBeNull(); validatePath(board,path!);
        board=removePair(board,a,b);
      }
      expect(remaining(board)).toBe(0);
    }
  });
  it('preserves holes and exact fruit counts when shuffling a partly cleared board', () => {
    const generated=generate(8,6,8,999);
    let board=generated.board;
    for(const {a,b} of generated.solution.slice(0,9)) board=removePair(board,a,b);
    const shuffled=shuffleBoard(board,123);
    expect(shuffled.flat().filter(x=>x!==null).sort()).toEqual(board.flat().filter(x=>x!==null).sort());
    board.forEach((row,r)=>row.forEach((x,c)=>expect(shuffled[r][c]===null).toBe(x===null)));
    expect(findMove(shuffled)).not.toBeNull();
  });
  it('rejects invalid sizes and odd fruit counts',()=>{
    expect(()=>generate(3,3,8,1)).toThrow();
    expect(()=>shuffleBoard([[0,1]],1)).toThrow();
  });
});

describe('game transitions',()=>{
  it('casual never expires, timed expires precisely and paused time freezes',()=>{
    expect(tick(startGame('casual',1),1e9).status).toBe('playing');
    const game=startGame('timed',1);
    expect(tick(game,game.totalMs-1).remainingMs).toBe(1);
    expect(tick(game,game.totalMs).status).toBe('lost');
    expect(tick({...game,status:'paused'},1e9).remainingMs).toBe(game.totalMs);
  });
  it('scores only legal moves and wins after the last pair',()=>{
    const game={...startGame('casual',1),board:[[0,0]]};
    expect(match({...game,status:'paused'},{row:0,col:0},{row:0,col:1}).path).toBeNull();
    const result=match(game,{row:0,col:0},{row:0,col:1});
    expect(result.game.score).toBe(100);expect(result.game.status).toBe('won');
    expect(match(result.game,{row:0,col:0},{row:0,col:1}).game.score).toBe(100);
  });
  it('retains the completed-stage score baseline for a retry',()=>{
    const game=startGame('timed',1,4,4000);
    expect(game.baseScore).toBe(4000);
    expect(game.board).toHaveLength(12);
  });
});

describe('screen density and difficulty progression', () => {
  it('uses 36 portrait pairs and scales landscape density with available space', () => {
    expect(boardSize(381, 646, true)).toEqual({ rows: 12, cols: 6 });
    expect(boardSize(708, 920, true)).toEqual({ rows: 12, cols: 6 });
    const sizes = [[548, 210], [832, 278], [1268, 688], [2548, 968]].map(([width, height]) => boardSize(width, height, false));
    const counts = sizes.map(size => size.rows * size.cols / 2);
    expect(counts).toEqual([22, 40, 42, 117]);
    for (const size of sizes) {
      const generated = generateGame('timed', 42, 100, size);
      let board = generated.board;
      expect(remaining(board)).toBe(size.rows * size.cols);
      for (const { a, b } of generated.solution) {
        expect(findPath(board, a, b)).not.toBeNull();
        board = removePair(board, a, b);
      }
      expect(remaining(board)).toBe(0);
      const game = startGame('timed', 42, 100, 0, size);
      expect(game.totalMs / counts[sizes.indexOf(size)]).toBeCloseTo(levelDifficulty(100).totalMs / 36, 0);
      const casual = generateGame('casual', 42, 1, size);
      expect(generateGame('timed', 42, 1, size)).toEqual(casual);
    }
  }, 10000);

  it('starts the campaign with the same layouts and measured difficulty as casual mode', () => {
    for (let seed = 0; seed < 12; seed++) {
      const casual = generateGame('casual', seed);
      const firstLevel = generateGame('timed', seed, 1);
      expect(firstLevel).toEqual(casual);
      expect(new Set(firstLevel.board.flat()).size).toBe(12);
      expect(analyzeLayout(firstLevel.board, firstLevel.solution).score).toBeGreaterThanOrEqual(
        analyzeLayout(casual.board, casual.solution).score);
    }
  }, 10000);

  it('keeps portrait stages at 36 pairs and proves complete solutions at every difficulty range', () => {
    for (const mode of ['casual', 'timed'] as const) {
      for (const level of [1, 2, 5, 10, 25, 100, 1000, 1000000]) {
        const generated = generateGame(mode, level, level);
        let board = generated.board;
        expect(board).toHaveLength(12);
        expect(board.every(row => row.length === 6)).toBe(true);
        expect(remaining(board)).toBe(BOARD_PAIRS * 2);
        expect(generated.solution).toHaveLength(36);
        for (const { a, b } of generated.solution) {
          const path = findPath(board, a, b);
          expect(path).not.toBeNull();
          validatePath(board, path!);
          board = removePair(board, a, b);
        }
        expect(remaining(board)).toBe(0);
      }
    }
  }, 10000);

  it('reaches 99% at level 100 and retains a gentle clock bounded by 150 seconds', () => {
    let previous = levelDifficulty(1);
    for (let level = 2; level <= 10000; level++) {
      const difficulty = levelDifficulty(level);
      expect(difficulty.target).toBeGreaterThanOrEqual(previous.target);
      expect(difficulty.kinds).toBeGreaterThanOrEqual(previous.kinds);
      expect(difficulty.totalMs).toBeGreaterThanOrEqual(150000);
      expect(previous.totalMs - difficulty.totalMs).toBeLessThanOrEqual(1400);
      previous = difficulty;
    }
    expect(levelDifficulty(1).totalMs).toBe(180000);
    expect(levelDifficulty(99).progress).toBeLessThan(.99);
    expect(levelDifficulty(100).progress).toBeCloseTo(.99, 12);
    expect(levelDifficulty(101).progress).toBeGreaterThan(.99);
    expect(levelDifficulty(1000).kinds).toBe(FRUITS.length);
  });

  it('increases measured layout difficulty across early, middle and expert ranges', () => {
    let previous = -Infinity;
    const ratings: ReturnType<typeof analyzeLayout>[][] = [];
    for (const level of [1, 5, 10, 25, 50, 100]) {
      const samples = Array.from({ length: 12 }, (_, seed) => {
        const generated = generateGame('timed', seed, level);
        return analyzeLayout(generated.board, generated.solution);
      });
      const mean = samples.reduce((sum, rating) => sum + rating.score, 0) / samples.length;
      expect(mean).toBeGreaterThan(previous + (level === 100 ? .005 : .025));
      previous = mean;
      ratings.push(samples);
    }
    const average = (samples: typeof ratings[number], key: 'openingMoves' | 'adjacentMoves') =>
      samples.reduce((sum, rating) => sum + rating[key], 0) / samples.length;
    expect(average(ratings.at(-1)!, 'openingMoves')).toBeLessThan(average(ratings[0], 'openingMoves') / 3);
    expect(average(ratings.at(-1)!, 'adjacentMoves')).toBeLessThan(average(ratings[0], 'adjacentMoves') / 4);
  }, 20000);

  it('uses the expanded palette reproducibly and keeps expert shuffles at expert difficulty', () => {
    expect(generateGame('timed', 62, 50)).toEqual(generateGame('timed', 62, 50));
    const generated = generateGame('timed', 62, 1000);
    expect(new Set(generated.board.flat()).size).toBe(FRUITS.length);
    const shuffled = shuffleBoard(generated.board, 42, levelDifficulty(1000));
    expect(shuffled.flat().sort()).toEqual(generated.board.flat().sort());
    expect(findMove(shuffled)).not.toBeNull();
    const palette = new Set<number>();
    for (let seed = 0; seed < 8; seed++) generateGame('casual', seed).board.flat().forEach(value => palette.add(value!));
    expect(palette.size).toBe(FRUITS.length);
  }, 10000);
});
