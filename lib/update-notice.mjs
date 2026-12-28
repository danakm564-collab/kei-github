// A local receipt is not remote authorization, host activation or a hub write.
export function versionCheckpoint(previous, current) {
  if (typeof previous !== 'string' || !previous || typeof current !== 'string' || !current || previous === current) return {};
  return {hubSync:{status:'pending-host-action',previous,current,
    next:'Reconcile an authorized private hub using its existing sync preference, or ask once to sync; no hub write performed.'}};
}
