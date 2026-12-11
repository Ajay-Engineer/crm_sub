import React, { useState } from 'react';
import { BACKUP_DEST, BACKUP_RETENTION, BACKUP_RUNS, I, useToast } from '../data/seed.js';
import { Button } from '../components/ui.jsx';

function Backups(){
  const toast = useToast();
  const [runs, setRuns] = useState(BACKUP_RUNS);
  const [running, setRunning] = useState(false);
  const lastGood = runs.find(r=>r.status==='ok');
  const lastAttempt = runs[0];
  const health = !lastGood ? 'never'
               : lastAttempt.status==='failed' ? 'last-failed'
               : lastAttempt.status==='unverified' ? 'unverified'
               : 'ok';
  const TONE = {
    ok:          ['bg-green-50 border-green-200 text-st-ok', 'The last backup completed and verified.'],
    unverified:  ['bg-amber-50 border-amber-200 text-st-warm', 'The last backup wrote a file but it did not read back correctly. Treat it as not usable.'],
    'last-failed':['bg-red-50 border-red-200 text-st-bad', 'The most recent attempt failed. The last good copy is older than it should be.'],
    never:       ['bg-red-50 border-red-200 text-st-bad', 'No backup has ever completed. There is no copy of this data.']
  };
  const [tone, message] = TONE[health];

  const run = () => {
    setRunning(true);
    setTimeout(()=>{
      setRuns([{ at:'Just now', docs:1291, kb:97, status:'ok', verified:true,
                 note:'Read back 1,291 documents across 12 collections.', by:'Chandra Vasudevan' }, ...runs]);
      setRunning(false);
      toast('Backup completed and verified','The file was written, read back and counted against the live database. Recorded in the audit trail.');
    }, 900);
  };

  const chip = r => {
    const c = r.status==='ok' ? 'bg-green-50 text-st-ok border-green-200'
            : r.status==='unverified' ? 'bg-amber-50 text-st-warm border-amber-200'
            : 'bg-red-50 text-st-bad border-red-200';
    const label = r.status==='ok' ? 'verified' : r.status==='unverified' ? 'not verified' : 'failed';
    return <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${c} whitespace-nowrap`}>{label}</span>;
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <h1 className="text-lg font-semibold text-ink">Backups</h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Atlas M0 has no automated backups, so this is the only copy of the data
        </p>
      </div>

      <div className="p-4 @md:p-6 space-y-5 max-w-4xl">

        <div className={`border rounded-lg p-4 ${tone}`}>
          <p className="text-xs font-semibold uppercase tracking-wide">
            {health==='ok' ? 'Healthy' : 'Needs attention'}
          </p>
          <p className="text-sm mt-1.5 leading-relaxed text-ink">{message}</p>
          {lastGood && (
            <p className="text-xs text-ink-muted mt-2">
              Last good copy: {lastGood.at}, {lastGood.docs.toLocaleString('en-AU')} documents. {lastGood.note}
            </p>
          )}
        </div>

        {BACKUP_DEST.warnings.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-xs font-semibold text-st-warm uppercase tracking-wide">Where the files go</p>
            <p className="text-xs text-ink mt-1.5">
              Writing to <code className="font-mono">{BACKUP_DEST.dir}</code>, keeping{' '}
              {BACKUP_RETENTION.daily} daily and {BACKUP_RETENTION.weekly} weekly.
            </p>
            {BACKUP_DEST.warnings.map(w=>(
              <p key={w} className="text-xs text-ink mt-1.5 leading-relaxed"><strong>{w}</strong></p>
            ))}
          </div>
        )}

        <div className="bg-app-surface border border-line rounded-lg p-5">
          <h3 className="text-sm font-semibold text-ink">Every backup is read back before it counts</h3>
          <p className="text-xs text-ink-muted mt-1 leading-relaxed">
            After the file is written it is opened, decompressed and every document counted, then compared
            against the live database. A file that does not read back is marked not verified rather than
            recorded as a success. A backup nobody has read is a hope, not a backup. The row two days ago is
            an example: it wrote a file, the file was short, and the screen says so.
          </p>
          <p className="text-xs text-ink-muted mt-2 leading-relaxed">
            Raw webhook payloads and the job queue are left out. They are debug material with their own
            expiry and nobody would restore them.
          </p>
          <div className="flex gap-2 mt-4">
            <Button size="sm" onClick={run} disabled={running}>
              {running ? 'Running the backup' : 'Run one now'}
            </Button>
            <Button size="sm" variant="secondary"
              onClick={()=>toast('Restoring is a command line job','Deliberately not a button. A restore overwrites live data, so it takes a decision and a typed confirmation: npm run restore -- <file>, which does a dry run first.')}>
              How do I restore?
            </Button>
          </div>
        </div>

        <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-line">
            <h3 className="text-sm font-semibold text-ink">Recent runs</h3>
          </div>
          <table className="w-full text-xs">
            <thead className="bg-app-sunken">
              <tr className="text-left text-ink-subtle">
                <th className="px-4 py-2 font-semibold">When</th>
                <th className="px-4 py-2 font-semibold">Documents</th>
                <th className="px-4 py-2 font-semibold">Size</th>
                <th className="px-4 py-2 font-semibold">Started by</th>
                <th className="px-4 py-2 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r,i)=>(
                <tr key={i} className="border-t border-line">
                  <td className="px-4 py-2.5 text-ink">{r.at}</td>
                  <td className="px-4 py-2.5 text-ink">{r.docs ? r.docs.toLocaleString('en-AU') : '-'}</td>
                  <td className="px-4 py-2.5 text-ink-muted">{r.kb ? r.kb+' KB' : '-'}</td>
                  <td className="px-4 py-2.5 text-ink-muted">{r.by}</td>
                  <td className="px-4 py-2.5">
                    {chip(r)}
                    <p className="text-[11px] text-ink-muted mt-1 leading-snug">{r.note}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-app-sunken border border-line rounded-lg p-4">
          <p className="text-xs font-semibold text-ink">What this does not solve</p>
          <p className="text-[11px] text-ink-muted mt-1 leading-relaxed">
            A daily file is a recovery point of up to 24 hours. If the database is lost at 1am, a day of work
            is gone. That is the trade for staying on the free tier, and it is a decision rather than an
            oversight. The paid Atlas tier adds continuous backup and point in time recovery. The other
            outstanding item is off-site copying: until something moves these files to different hardware,
            losing the host loses the backups with it.
          </p>
        </div>
      </div>
    </div>
  );
}

/* Revenue: the 6 Ways dashboard */
/* A headline number with its target beside it. Used for Revenue and Contribution. */

export { Backups };
