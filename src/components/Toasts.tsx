import { useEffect } from 'react';
import { useGame } from '../game/store';
import type { Toast } from '../game/types';

export function Toasts() {
  const { state: s } = useGame();
  return (
    <div className="toasts">
      {s.toasts.map((t) => (
        <ToastItem key={t.id} toast={t} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: Toast }) {
  const { dispatch } = useGame();
  useEffect(() => {
    const id = window.setTimeout(() => dispatch({ type: 'dismiss-toast', id: toast.id }), 4200);
    return () => window.clearTimeout(id);
  }, [toast.id, dispatch]);
  return <div className={`toast ${toast.kind}`}>{toast.text}</div>;
}
