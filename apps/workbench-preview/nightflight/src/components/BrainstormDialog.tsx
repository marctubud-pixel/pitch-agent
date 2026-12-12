import { useLayoutEffect, useRef, type KeyboardEventHandler, type ReactNode } from 'react';

export function BrainstormDialog({ title, children, close, kind = '', escape, onKeyDown }: {
  title: string; children: ReactNode; close: () => void; kind?: string; escape?: () => void; onKeyDown?:KeyboardEventHandler<HTMLDialogElement>
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.matches(':disabled')) {
        trigger.focus({preventScroll:true});
      }
    };
  }, []);
  return <dialog ref={ref} className={'bs-modal ' + kind} aria-label={title}
    onKeyDown={onKeyDown} onCancel={e => { e.preventDefault(); (escape || close)(); }}>
    <div className="bs-modal-head bs-line"><h2>{title}</h2>
      <button className="bs-close" aria-label="关闭" onClick={close}>×</button>
    </div>
    {children}
  </dialog>;
}

export function DownloadText({ text, name, label = '导出文字' }: { text: string; name: string; label?: string }) {
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    link.download = name + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return <button className="bs-outline" onClick={download}>{label}</button>;
}
