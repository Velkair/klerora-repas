// Indicateur de synchronisation du foyer.
import { useEffect, useState } from 'react';
import * as sync from '../../services/sync';
import { go } from '../nav';

export function useSync() {
  const [s, setS] = useState(sync.getState());
  useEffect(() => {
    const off = sync.subscribe(setS);
    return off;
  }, []);
  return s;
}

const LABEL: Record<sync.SyncStatus, string> = {
  off: 'Sur ce téléphone',
  syncing: 'Synchronisation…',
  ok: 'Synchronisé',
  offline: 'Hors connexion',
  error: 'À vérifier',
};

export function SyncBadge() {
  const s = useSync();
  const status = s.household ? s.status : 'off';
  return (
    <button className="app-sync" onClick={() => go('profil')} aria-label={`Synchronisation : ${LABEL[status]}`}>
      <i className={`dot ${status}`} />
      {s.household ? LABEL[status] : 'Non partagé'}
      {s.pending > 0 && status !== 'ok' ? ` · ${s.pending}` : ''}
    </button>
  );
}
