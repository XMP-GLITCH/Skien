import { useSyncState } from '../lib/syncState';

export function SyncDot() {
  const s = useSyncState();
  if (!s.enabled || s.state === 'idle' || s.state === 'saving') return null;
  const text = s.state === 'offline' ? 'Will save when online' : 'Will try again soon';
  return (
    <div className={`syncdot ${s.state}`} title={text}>
      <span className="d" /> <span className="t">{text}</span>
    </div>
  );
}
