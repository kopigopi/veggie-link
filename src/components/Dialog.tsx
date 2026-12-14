import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Dialog({ title, children, onClose, art }: { title: string; children: ReactNode; onClose?: () => void; art?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className="dialog" aria-labelledby="dialog-title" onCancel={e => { e.preventDefault(); onClose?.(); }}>
    {onClose ? <button className="dialog-close" aria-label="Close" onClick={onClose}><Icon name="close" /></button> : null}
    {art ? <img className="dialog-art" src={`/assets/${art}.png`} alt="" /> : null}
    <h2 id="dialog-title">{title}</h2>
    {children}
  </dialog>;
}
