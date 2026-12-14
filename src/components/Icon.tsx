export type IconName = 'play' | 'clock' | 'back' | 'pause' | 'sound' | 'mute' | 'hint' | 'shuffle' | 'help' | 'home' | 'restart' | 'close' | 'star' | 'leaf';
const paths: Record<IconName, React.ReactNode> = {
  play: <path d="M8 5v14l12-7z" fill="currentColor" stroke="none" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6h5" /></>,
  back: <path d="m15 4-8 8 8 8" />,
  pause: <><path d="M8 5v14M16 5v14" strokeWidth="4" /></>,
  sound: <><path d="m11 5-5 4H3v6h3l5 4z" fill="currentColor" /><path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" /></>,
  mute: <><path d="m11 5-5 4H3v6h3l5 4z" fill="currentColor" /><path d="m16 9 5 6m0-6-5 6" /></>,
  hint: <><path d="M9 18h6m-5 3h4M8 14a7 7 0 1 1 8 0c-1 1-1 2-1 3H9c0-1 0-2-1-3" /></>,
  shuffle: <><path d="M3 5h3c5 0 6 14 11 14h4m-4-4 4 4-4 3M3 19h3c2 0 3-2 4-4m4-6c1-2 2-4 4-4h3m-4-3 4 3-4 4" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9 8a3 3 0 0 1 6 1c0 2-3 2-3 5m0 3v.1" /></>,
  home: <><path d="m3 11 9-8 9 8M6 9v12h12V9M10 21v-7h4v7" /></>,
  restart: <><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  star: <path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#ffc849" stroke="#e9a622" />,
  leaf: <><path d="M12 21C3 17 1 11 3 6c7-1 10 3 9 15Z" fill="currentColor" stroke="none" /><path d="M12 21C9 10 13 3 22 2c1 11-3 17-10 19Z" fill="currentColor" stroke="none" /><path d="m12 21 6-12M12 21 6 11" stroke="#fff9eb" strokeWidth="1.5" /></>,
};
export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
