import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Home } from './components/Home';
import { Board } from './components/Board';
import { Dialog } from './components/Dialog';
import { Icon } from './components/Icon';
import { boardSize, findMove, levelDifficulty, match, remaining, samePosition, shuffleBoard, startGame, tick, type BoardSize, type Game, type Mode, type Position } from './game/engine';
import { loadSave, writeSave, type Save } from './game/storage';
import { playSound } from './game/sound';
import { matchHaptic } from './game/haptics';

export default function App() {
  const [save, setSave] = useState<Save>(loadSave);
  const [game, setGame] = useState<Game | null>(null);
  const [newGame, setNewGame] = useState<{ mode: Mode; level: number; score: number; size?: BoardSize } | null>(null);
  const boardSpace = useRef<HTMLDivElement>(null);
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  const [selected, setSelected] = useState<Position | null>(null);
  const [hint, setHint] = useState<Position[]>([]);
  const [path, setPath] = useState<Position[]>([]);
  const [notice, setNotice] = useState('');
  const [rules, setRules] = useState(false);
  const [pendingMode, setPendingMode] = useState<Mode | null>(null);
  const latest = useRef({ game, save });
  latest.current = { game, save };
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const next = { ...save, saved: game ?? save.saved,
      bestCasual: Math.max(save.bestCasual, game?.mode === 'casual' ? game.score : 0),
      bestTimed: Math.max(save.bestTimed, game?.mode === 'timed' ? game.score : 0) };
    if (!writeSave(next)) setNotice('Could not save. Check your device storage.');
    if (next.bestCasual !== save.bestCasual || next.bestTimed !== save.bestTimed) {
      setSave(previous => ({ ...previous, bestCasual: next.bestCasual, bestTimed: next.bestTimed }));
    }
  }, [game, save]);

  const pause = useCallback(() => {
    setGame(previous => previous?.status === 'playing' ? { ...previous, status: 'paused' } : previous);
    setSelected(null); setHint([]); setPath([]);
    const current = latest.current;
    writeSave({ ...current.save, saved: current.game ? { ...current.game,
      status: current.game.status === 'playing' ? 'paused' : current.game.status } : current.save.saved });
  }, []);

  useEffect(() => {
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', pause);
    window.addEventListener('app-pause', pause);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('app-pause', pause);
    };
  }, [pause]);

  useEffect(() => {
    if (game?.status !== 'playing' || game.mode !== 'timed' || screen !== 'game') return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now(), elapsed = now - last; last = now;
      setGame(previous => previous ? tick(previous, elapsed) : previous);
    }, 250);
    return () => clearInterval(timer);
  }, [game?.status, game?.mode, screen]);

  useEffect(() => {
    const back = () => {
      if (rules) setRules(false);
      else if (pendingMode) setPendingMode(null);
      else if (screen === 'game') {
        if (game?.status === 'playing') pause();
        else setScreen('home');
      }
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) back(); };
    window.addEventListener('keydown', key); window.addEventListener('app-back', back);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('app-back', back); };
  }, [rules, pendingMode, screen, game?.status, pause]);

  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 2800);
    return () => clearTimeout(timer);
  }, [notice]);

  useLayoutEffect(() => {
    if (!newGame || !boardSpace.current) return;
    const space = boardSpace.current;
    const shell = space.closest('.app-shell')!;
    const size = newGame.size ?? boardSize(space.clientWidth, space.clientHeight, shell.clientWidth < shell.clientHeight);
    setGame(startGame(newGame.mode, undefined, newGame.level, newGame.score, size));
    setNewGame(null);
  }, [newGame]);

  function begin(mode: Mode, level = 1, score = 0, size?: BoardSize) {
    setNewGame({ mode, level, score, size });
    setScreen('game'); setSelected(null); setHint([]); setPath([]); setPendingMode(null);
  }
  function requestStart(mode: Mode) {
    const current = game ?? save.saved;
    if (current && ['playing', 'paused'].includes(current.status)) setPendingMode(mode);
    else begin(mode);
  }
  function resume() {
    const current = game ?? save.saved;
    if (!current) return;
    setGame({ ...current, status: current.status === 'paused' ? 'playing' : current.status });
    setScreen('game');
  }
  function toggleSound() { setSave(previous => ({ ...previous, sound: !previous.sound })); }

  function onTile(p: Position) {
    if (!game || game.status !== 'playing') return;
    setHint([]);
    if (!selected) { setSelected(p); playSound('tap', save.sound); return; }
    if (samePosition(selected, p)) { setSelected(null); return; }
    const result = match(game, selected, p);
    if (!result.path) { setSelected(p); playSound('tap', save.sound); return; }
    setGame(result.game); setSelected(null); setPath(result.path);
    matchHaptic();
    playSound(result.game.status === 'won' ? 'win' : 'match', save.sound);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setPath([]), 320);
    if (result.reshuffled) setNotice('No moves left. Board shuffled.');
  }
  function showHint() {
    if (!game || game.status !== 'playing') return;
    const move = findMove(game.board);
    if (move) { setHint([move.a, move.b]); setSelected(null); }
  }
  function shuffle() {
    if (!game || game.status !== 'playing') return;
    const seed = (game.seed + 1) >>> 0;
    setGame({ ...game, board: shuffleBoard(game.board, seed, game.mode === 'timed' ? levelDifficulty(game.level) : undefined), seed });
    setSelected(null); setHint([]); setPath([]);
  }

  const view: Game | null = newGame ? { ...newGame, board: [], baseScore: newGame.score,
    seed: 0, totalMs: 1, remainingMs: 0, status: 'paused' } : game;
  const title = view?.mode === 'timed' ? `Level ${view.level}` : 'Casual';
  const seconds = Math.ceil((view?.remainingMs ?? 0) / 1000);
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <main className="app-shell">
    {screen === 'home' ? <Home onStart={requestStart} onContinue={resume} canContinue={!!(game ?? save.saved)}
      sound={save.sound} toggleSound={toggleSound} onRules={() => setRules(true)} best={Math.max(save.bestCasual, save.bestTimed)} /> : view ?
      <section className="game-screen" aria-label={title}>
        <div className="game-controls">
          <header className="game-header">
            <button className="round-button" aria-label="Home" onClick={() => { pause(); setScreen('home'); }}><Icon name="back" /></button>
            <h1>{title}</h1>
            <span className="game-score"><small>Score</small><strong data-testid="score">{view.score.toLocaleString('en-US')}</strong></span>
            <button className="round-button" aria-label="Pause game" onClick={pause}><Icon name="pause" /></button>
          </header>
          <div className="hud">
            <small>Pairs</small><strong data-testid="remaining">{remaining(view.board) / 2}</strong>
          </div>
          {view.mode === 'timed' ? <div className={`timer ${seconds < 20 ? 'urgent' : ''}`}><Icon name="clock" /><span aria-label={`Time left ${time}`} data-testid="time">{time}</span><div className="time-track"><span style={{ width: `${view.remainingMs / view.totalMs * 100}%` }} /></div></div> : null}
        </div>
        <div className="tools">
          <button className="tool-button green" onClick={showHint} disabled={view.status !== 'playing'}><Icon name="hint" />Hint</button>
          <button className="tool-button coral" onClick={shuffle} disabled={view.status !== 'playing'}><Icon name="shuffle" />Shuffle</button>
          <button className="tool-button green" aria-label={save.sound ? 'Mute sound' : 'Unmute sound'} onClick={toggleSound}><Icon name={save.sound ? 'sound' : 'mute'} />Sound</button>
        </div>
        <div className="board-space" ref={boardSpace}>
          {!newGame && game ? <Board board={game.board} selected={selected} hint={hint} path={path} disabled={game.status !== 'playing'} onTile={onTile} /> : null}
        </div>
        {!newGame && game?.status === 'paused' ? <Dialog title="Paused" art="lemon" onClose={resume}>
          <button className="action green" onClick={resume}><Icon name="play" />Continue</button>
          <button className="action light" onClick={() => setScreen('home')}><Icon name="home" />Home</button>
        </Dialog> : null}
        {!newGame && game?.status === 'won' ? <Dialog title={game.mode === 'timed' ? 'Level clear!' : 'Board clear!'} art="broccoli">
          <div className="result-score"><Icon name="star" /><span>Your score<strong>{game.score.toLocaleString('en-US')}</strong></span></div>
          <button className="action green" onClick={() => begin(game.mode, game.mode === 'timed' ? game.level + 1 : 1, game.mode === 'timed' ? game.score : 0)}><Icon name="play" />{game.mode === 'timed' ? 'Next level' : 'Play again'}</button>
          <button className="action light" onClick={() => setScreen('home')}><Icon name="home" />Home</button>
        </Dialog> : null}
        {!newGame && game?.status === 'lost' ? <Dialog title="Time is up!" art="eggplant">
          <div className="result-score"><Icon name="star" /><span>Your score<strong>{game.score.toLocaleString('en-US')}</strong></span></div>
          <button className="action coral" onClick={() => begin(game.mode, game.level, game.baseScore, { rows: game.board.length, cols: game.board[0].length })}><Icon name="restart" />Retry level</button>
          <button className="action light" onClick={() => setScreen('home')}><Icon name="home" />Home</button>
        </Dialog> : null}
      </section> : null}
    {rules ? <Dialog title="How to play" art="strawberry" onClose={() => setRules(false)}>
      <ol className="rules">
        <li>Tap matching tiles. Start with 36 pairs in portrait or a custom fit in landscape.</li>
        <li>Paths can turn twice and go around the edge. Avoid other tiles.</li>
        <li>Tiles stay put. Stuck boards shuffle automatically.</li>
        <li>Casual has no timer. Each Timed level gets harder.</li>
        <li>Hints and shuffles are free. Leaving pauses and saves.</li>
      </ol>
      <button className="action green" onClick={() => setRules(false)}>Got it</button>
    </Dialog> : null}
    {pendingMode ? <Dialog title="New game?" onClose={() => setPendingMode(null)}>
      <p>This replaces your current game. Your best score stays.</p>
      <button className="action green" onClick={() => begin(pendingMode)}>Start new game</button>
      <button className="action light" onClick={() => setPendingMode(null)}>Keep game</button>
    </Dialog> : null}
    <div className={`toast ${notice ? 'visible' : ''}`} role="status" aria-live="polite">{notice}</div>
  </main>;
}
