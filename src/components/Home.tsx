import { Icon } from './Icon';
import type { Mode } from '../game/engine';
export function Home({ onStart, onContinue, canContinue, sound, toggleSound, onRules, best }: {
  onStart: (mode: Mode) => void; onContinue: () => void; canContinue: boolean; sound: boolean;
  toggleSound: () => void; onRules: () => void; best: number;
}) {
  return <section className="home-screen" aria-label="Main menu">
    <header className="home-brand">
      <div className="brand-leaf"><span /><Icon name="leaf" /><span /></div>
      <h1>Veggie Link</h1>
    </header>
    <img className="hero" src="/assets/friends-hero.png" alt="A smiling strawberry, carrot and apple" draggable="false" />
    <div className="mode-buttons">
      <button className="mode-button green" onClick={() => onStart('casual')}><Icon name="play" /><strong>Casual</strong><span className="chevron">&rsaquo;</span></button>
      <button className="mode-button coral" onClick={() => onStart('timed')}><Icon name="clock" /><strong>Timed</strong><span className="chevron">&rsaquo;</span></button>
      {canContinue ? <button className="continue-button" aria-label="Continue" onClick={onContinue}><Icon name="play" />Continue<span className="chevron" aria-hidden="true">&rsaquo;</span></button> : null}
    </div>
    <footer className="home-footer">
      <button className="utility" aria-label={sound ? 'Mute sound' : 'Unmute sound'} onClick={toggleSound}><span><Icon name={sound ? 'sound' : 'mute'} /></span>Sound {sound ? 'on' : 'off'}</button>
      <div className="best"><small>Best</small><strong><Icon name="star" />{best.toLocaleString('en-US')}</strong></div>
      <button className="utility" onClick={onRules}><span><Icon name="help" /></span>Rules</button>
    </footer>
    <div className="garden" aria-hidden="true"><Icon name="leaf" /><Icon name="leaf" /></div>
  </section>;
}
