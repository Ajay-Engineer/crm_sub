import React, { useState } from 'react';
import { AGENTS, CHANGE_LOG } from '../data/seed.js';


/* Change log, field level history for one record */
function ChangeLog({ recordId, compact }) {
  const [open, setOpen] = useState(!compact);
  const rows = CHANGE_LOG.filter(r=>r.rec===recordId);
  if (rows.length===0) return (
    <p className="text-xs text-ink-muted">No changes recorded yet.</p>
  );
  const shown = open ? rows : rows.slice(0,3);
  return (
    <div>
      <div className="space-y-2.5">
        {shown.map((r,i)=>(
          <div key={i} className="border-l-2 border-line pl-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-ink">{r.field}</span>
              <span className="text-[10px] text-ink-subtle shrink-0">{r.at}</span>
            </div>
            {r.from!=='' ? (
              <p className="text-[11px] mt-0.5 leading-relaxed">
                <span className="text-ink-subtle line-through">{r.from}</span>
                <span className="text-ink-subtle"> to </span>
                <span className="text-ink font-medium">{r.to}</span>
              </p>
            ) : (
              <p className="text-[11px] mt-0.5 text-ink leading-relaxed">{r.to}</p>
            )}
            <p className="text-[10px] text-ink-subtle mt-0.5">
              {(AGENTS.find(a=>a.id===r.who || a._id===r.who)||{}).name || r.whoName || r.who || 'System'} | {r.src}
            </p>
          </div>
        ))}
      </div>
      {compact && rows.length>3 && (
        <button onClick={()=>setOpen(o=>!o)}
          className="text-[11px] font-semibold text-se-primary mt-2 focus-se">
          {open ? 'Show less' : 'Show all '+rows.length+' changes'}
        </button>
      )}
    </div>
  );
}

/* Access control */

export { ChangeLog };
