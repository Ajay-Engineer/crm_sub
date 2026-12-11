import React, { useState } from 'react';
import { NOT_WIRED, TEMPLATES, useToast } from '../data/seed.js';
import { Badge, Button } from '../components/ui.jsx';


/* Templates */
function Templates() {
  const toast = useToast();
  const [sel, setSel] = useState(TEMPLATES[0]);
  const tone = { Approved:'text-st-ok bg-green-50 border-green-200',
                 Pending:'text-st-warm bg-amber-50 border-amber-200',
                 Rejected:'text-st-bad bg-red-50 border-red-200' };
  return (
    <div className="h-full flex flex-col">
      <div className="px-6 py-3.5 border-b border-line bg-app-surface flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-ink">Message templates</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Synced from your WhatsApp Business Account. Approval status is controlled by Meta, not by you.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={()=>toast('Sync from Meta', NOT_WIRED)}>Sync from Meta</Button>
          <Button size="sm" onClick={()=>toast('Submit new template', NOT_WIRED)}>Submit new template</Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto @lg:overflow-hidden @lg:grid @lg:grid-cols-5">
        <div className="@lg:col-span-3 @lg:overflow-y-auto overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-app-sunken border-b border-line">
              <tr>
                {['Name','Category','Status','Used','Last used'].map(h=>(
                  <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {TEMPLATES.map(t=>(
                <tr key={t.name} onClick={()=>setSel(t)}
                  className={`cursor-pointer ${sel.name===t.name?'bg-se-soft':'hover:bg-app-sunken'}`}>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-ink">{t.name}</div>
                    {t.flow && <span className="text-[10px] text-se-primary font-semibold">Opens qualification form</span>}
                  </td>
                  <td className="px-4 py-3"><Badge tone={t.cat==='Utility'?'neutral':'brand'}>{t.cat}</Badge></td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${tone[t.status]}`}>{t.status}</span>
                  </td>
                  <td className="px-4 py-3 text-ink">{t.used}</td>
                  <td className="px-4 py-3 text-xs text-ink-muted">{t.lastUsed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="@lg:col-span-2 @lg:border-l border-line bg-app-surface @lg:overflow-y-auto p-4 @md:p-5">
          <p className="font-mono text-sm font-semibold text-ink">{sel.name}</p>
          <div className="flex items-center gap-2 mt-2">
            <Badge tone={sel.cat==='Utility'?'neutral':'brand'}>{sel.cat}</Badge>
            <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${tone[sel.status]}`}>{sel.status}</span>
          </div>

          {sel.status==='Rejected' && (
            <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-xs font-semibold text-st-bad">Rejected by Meta</p>
              <p className="text-xs text-ink mt-1.5 leading-relaxed">{sel.reason}</p>
              <p className="text-[11px] text-ink-muted mt-2 leading-relaxed">
                This one breaks your own brand rules too. It uses "do not miss out", "limited time offer",
                "act now" and "guaranteed returns", all four are on the banned list.
              </p>
            </div>
          )}

          <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mt-4 mb-2">Body</p>
          <div className="bg-se-soft border border-line rounded-lg px-3.5 py-2.5 text-sm leading-relaxed text-ink">
            {sel.body}
            {sel.flow && (
              <div className="mt-2.5 pt-2.5 border-t border-line text-center text-xs font-semibold text-se-primary">
                Start (30 seconds)
              </div>
            )}
          </div>

          <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide mt-4 mb-2">Usage</p>
          <dl className="space-y-2">
            <div className="flex justify-between text-xs"><dt className="text-ink-muted">Times sent</dt><dd className="text-ink font-medium">{sel.used}</dd></div>
            <div className="flex justify-between text-xs"><dt className="text-ink-muted">Last used</dt><dd className="text-ink font-medium">{sel.lastUsed}</dd></div>
            <div className="flex justify-between text-xs"><dt className="text-ink-muted">Variables</dt><dd className="text-ink font-medium">{(sel.body.match(/\{\{\d\}\}/g)||[]).length}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}

/* Settings */

export { Templates };
