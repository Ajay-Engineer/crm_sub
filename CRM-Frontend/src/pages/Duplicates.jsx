import React, { useState } from 'react';
import { DUPES, useToast } from '../data/seed.js';
import { Avatar, Badge, Button, EmptyState } from '../components/ui.jsx';


/* Duplicates */
function Duplicates({ convos }) {
  const toast = useToast();
  const [resolved, setResolved] = useState([]);

  let items = [];
  if (convos !== undefined) {
    // Dynamic duplicates detection from real live contacts
    const mapByPhone = new Map();
    const mapByEmail = new Map();
    const list = Array.isArray(convos) ? convos : [];
    
    for (const c of list) {
      if (c.phone) {
        const cleanPhone = String(c.phone).replace(/\s+/g, '');
        if (mapByPhone.has(cleanPhone)) {
          const prev = mapByPhone.get(cleanPhone);
          items.push({
            id: `dup-p-${c.id || c._id}-${prev.id || prev._id}`,
            match: 'Phone number',
            conf: 'High',
            a: { name: c.name, source: c.source || 'Website widget', created: 'Recently', ch: c.channel || 'whatsapp' },
            b: { name: prev.name, source: prev.source || 'Contact form', created: 'Older', ch: prev.channel || 'email' }
          });
        } else {
          mapByPhone.set(cleanPhone, c);
        }
      }
      if (c.email) {
        const cleanEmail = String(c.email).toLowerCase().trim();
        if (mapByEmail.has(cleanEmail)) {
          const prev = mapByEmail.get(cleanEmail);
          items.push({
            id: `dup-e-${c.id || c._id}-${prev.id || prev._id}`,
            match: 'Email address',
            conf: 'High',
            a: { name: c.name, source: c.source || 'Lead Ad', created: 'Recently', ch: c.channel || 'email' },
            b: { name: prev.name, source: prev.source || 'Website widget', created: 'Older', ch: prev.channel || 'email' }
          });
        } else {
          mapByEmail.set(cleanEmail, c);
        }
      }
    }
  } else {
    items = DUPES;
  }

  const open = items.filter(d => !resolved.includes(d.id));

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <h1 className="text-lg font-semibold text-ink">Possible duplicates</h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Matched on phone first, then email, then name plus suburb. Flagged for review, never merged automatically.
        </p>
      </div>
      <div className="p-4 @md:p-6 space-y-4 max-w-4xl">
        {open.length === 0 ? (
          <EmptyState title="No duplicates to review." body="New matches appear here as leads arrive."/>
        ) : (
          open.map(d => (
            <div key={d.id} className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-line flex items-center gap-2">
                <Badge tone="brand">{d.match}</Badge>
                <span className={`text-[11px] font-semibold ${d.conf === 'High' ? 'text-st-warm' : 'text-ink-muted'}`}>
                  {d.conf} confidence
                </span>
              </div>
              <div className="grid grid-cols-2 divide-x divide-line">
                {[d.a, d.b].map((r, i) => (
                  <div key={i} className="p-4">
                    <div className="flex items-center gap-2">
                      <Avatar name={r.name} ch={r.ch} size="sm"/>
                      <span className="font-semibold text-sm text-ink">{r.name}</span>
                      {i === 1 && <Badge>Older, keep this</Badge>}
                    </div>
                    <div className="mt-3 space-y-1 text-xs">
                      <div className="flex justify-between text-ink-muted">
                        <span>Source</span>
                        <span className="text-ink font-medium">{r.source}</span>
                      </div>
                      <div className="flex justify-between text-ink-muted">
                        <span>Created</span>
                        <span className="text-ink font-medium">{r.created}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 bg-app-sunken border-t border-line flex items-center justify-between">
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { setResolved(p => [...p, d.id]); toast('Merged', 'Records merged into single contact.'); }}>
                    Merge
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => { setResolved(p => [...p, d.id]); toast('Ignored', 'Marked as distinct contacts.'); }}>
                    Not a duplicate
                  </Button>
                </div>
                <span className="text-[11px] text-ink-subtle">
                  Merging keeps the older record and cannot be undone.
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export { Duplicates };
