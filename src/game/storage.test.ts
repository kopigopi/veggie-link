import { expect, it } from 'vitest';
import { startGame } from './engine';
import { decodeSave, emptySave, validGame } from './storage';
it('recovers malformed or incompatible saves safely',()=>{
  for(const raw of [null,'{','null','{"version":99}','{"version":1,"sound":true}']) expect(decodeSave(raw)).toEqual(emptySave());
});
it('restores playing games paused and preserves completed results',()=>{
  const save={...emptySave(),saved:startGame('timed',123),bestTimed:300};
  expect(decodeSave(JSON.stringify(save)).saved?.status).toBe('paused');
  expect(decodeSave(JSON.stringify(save)).bestTimed).toBe(300);
});
it('rejects unpaired fruit, NaN, out-of-range values and contradictory states',()=>{
  const game=startGame('timed',123);
  expect(validGame(game)).toBe(true);
  const corrupt=structuredClone(game); corrupt.board[0][0]=null;
  expect(validGame(corrupt)).toBe(false);
  expect(validGame({...game,remainingMs:NaN})).toBe(false);
  expect(validGame({...game,status:'won'})).toBe(false);
  expect(validGame({...game,baseScore:game.score+1})).toBe(false);
});
it('keeps new fruit IDs, adaptive rectangles and legacy dimensions when restoring progress', () => {
  const game = startGame('timed', 12, 1000);
  expect(validGame(game)).toBe(true);
  expect(decodeSave(JSON.stringify({ ...emptySave(), saved: game })).saved?.board).toEqual(game.board);
  for (const rows of [6, 8, 10]) {
    const legacy = { ...game, board: Array.from({ length: rows }, () => [0, 0, 1, 1, 7, 7]) };
    expect(validGame(legacy)).toBe(true);
  }
  for (const size of [{ rows: 5, cols: 16 }, { rows: 7, cols: 12 }, { rows: 9, cols: 26 }]) {
    const adaptive = startGame('timed', 4, 100, 0, size);
    expect(decodeSave(JSON.stringify({ ...emptySave(), saved: adaptive })).saved?.board).toEqual(adaptive.board);
  }
  expect(validGame({ ...game, board: [[0, 0], [0]] })).toBe(false);
  expect(validGame({ ...game, board: [[null, null, null], [null, null, null], [null, null, null]] })).toBe(false);
  expect(validGame({ ...game, board: game.board.map(row => row.map(value => value === 23 ? 24 : value)) })).toBe(false);
});
