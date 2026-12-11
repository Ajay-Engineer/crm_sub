import React, { useState } from 'react';
import { AGENTS, AUDIT_LOG, BREACH_LOG, DSR_QUEUE, I, NOT_WIRED, consentOf, useToast } from '../data/seed.js';
import { buildContacts } from '../lib/contacts.js';
import { Avatar, Badge, Button, ConsentChip, Icon, Kpi } from '../components/ui.jsx';


/* Privacy */
function Privacy({ convos }) {
  const toast = useToast();
  const [tab, setTab] = useState('requests');
  const TABS = [['requests','Requests'],['consent','Consent register'],['retention','Retention'],['breach','Breach register']];
  const all = buildContacts(convos);
  const counts = all.reduce((a,c)=>{ const m=consentOf(c.id).m; a[m]=(a[m]||0)+1; return a; },{});
  const overdue = DSR_QUEUE.filter(d=>d.due<0).length;

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-ink">Privacy and compliance</h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Privacy Act 1988 and Spam Act 2003. Compliance and Administrators. Every action here is logged.
            </p>
          </div>
          {overdue>0 && (
            <span className="bg-red-50 text-st-bad border border-red-200 px-3 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5">
              <Icon d={I.alert} cls="w-3.5 h-3.5"/>{overdue} request overdue
            </span>
          )}
        </div>
        <div className="flex gap-1 mt-3">
          {TABS.map(([k,l])=>(
            <button key={k} onClick={()=>setTab(k)}
              className={`px-3 h-7 rounded text-xs font-semibold transition-colors focus-se
                ${tab===k?'bg-se-primary text-white':'text-ink-muted hover:bg-app-sunken'}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 @md:p-6">
        {tab==='requests' && (
          <div className="space-y-4 max-w-5xl">
            <div className="flex justify-end">
              <Button size="sm" onClick={()=>toast('New request logged',
                'Pick the person and the type, and it lands in this queue with a due date. The clock starts the day it arrives, whether we log it or not.')}>
                Log a new request
              </Button>
            </div>
            <div className="bg-app-surface border border-line rounded-lg p-4">
              <p className="text-sm font-semibold text-ink">Response targets</p>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Access, correction and deletion: 30 days. Opt-out: 5 business days, and the system aims for
                instant. Complaints: acknowledge within 7 days. Overdue requests are the first thing a regulator
                asks about.
              </p>
            </div>
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>{['Person','Type','Opened','Days left','Status',''].map(h=>(
                    <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {DSR_QUEUE.map(d=>(
                    <tr key={d.id} className="hover:bg-app-sunken">
                      <td className="px-4 py-2.5 font-medium text-ink">{d.name}</td>
                      <td className="px-4 py-2.5"><Badge tone={d.type==='Complaint'?'brand':'neutral'}>{d.type}</Badge></td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">{d.opened}</td>
                      <td className={`px-4 py-2.5 text-xs font-semibold ${d.due<0?'text-st-bad':d.due<5?'text-st-warm':'text-ink'}`}>
                        {d.due<0 ? Math.abs(d.due)+' days overdue' : d.due+' days'}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-ink">{d.status}</td>
                      <td className="px-4 py-2.5"><Button size="sm" variant="secondary" onClick={()=>toast('Open request','Full request handling view. '+NOT_WIRED)}>Open</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab==='consent' && (
          <div className="space-y-4 max-w-5xl">
            <div className="grid grid-cols-3 gap-4">
              <Kpi label="Marketing consent on" value={counts.on||0}/>
              <Kpi label="No consent given" value={counts.off||0}/>
              <Kpi label="Opted out" value={counts.out||0}/>
            </div>
            <div className="bg-app-surface border border-line rounded-lg p-4">
              <p className="text-sm font-semibold text-ink">Exportable for a regulator request</p>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                If ACMA or the OAIC asks you to prove consent, this register is the answer. It holds the exact
                wording shown, the policy version, the timestamp and the IP for every contact. Records are
                immutable. Nobody can edit them, including admins.
              </p>
              <div className="mt-3"><Button size="sm" variant="secondary" onClick={()=>toast('Consent register export','This is what you hand a regulator to prove consent. Includes exact wording, policy version, timestamp and IP.')}>Export consent register</Button></div>
            </div>
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>{['Contact','State','Source','Recorded','Policy'].map(h=>(
                    <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {all.map(c=>{ const k=consentOf(c.id); return (
                    <tr key={c.id} className="hover:bg-app-sunken">
                      <td className="px-4 py-2.5 font-medium text-ink">{c.name}</td>
                      <td className="px-4 py-2.5"><ConsentChip state={k.m}/></td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">{k.src}</td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">{k.at || 'Never'}</td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted font-mono">{k.ver || 'n/a'}</td>
                    </tr>
                  );})}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab==='retention' && (
          <div className="space-y-4 max-w-4xl">
            <div className="bg-app-surface border border-line rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink">Retention job</p>
                  <p className="text-xs text-ink-muted mt-1">
                    Last run 1 July 2026, deleted 34 records. Next run 1 August 2026.
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={()=>toast('Retention job', NOT_WIRED)}>Run now</Button>
              </div>
              <p className="text-[11px] text-ink-muted mt-3 pt-3 border-t border-line leading-relaxed">
                APP 11 requires you to destroy or de-identify personal information once you no longer need it.
                A retention policy nobody can prove ran is not a control, so this job reports what it deleted.
              </p>
            </div>
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>{['Data','Retention','Due next run'].map(h=>(
                    <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[['Active client records','Engagement plus 7 years','0'],
                    ['Lost or nurture leads','24 months from last contact','6'],
                    ['Never-qualified leads','12 months','11'],
                    ['Consent records','7 years past consent ending','0'],
                    ['Raw webhook payloads','90 days','1,284'],
                    ['Audit and access logs','12 months minimum','0'],
                    ['Media in Cloudinary','Matches parent contact','3']].map(([a,b,c])=>(
                    <tr key={a} className="hover:bg-app-sunken">
                      <td className="px-4 py-2.5 text-ink">{a}</td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">{b}</td>
                      <td className={`px-4 py-2.5 text-xs font-semibold ${c==='0'?'text-ink-subtle':'text-ink'}`}>{c}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-muted leading-relaxed">
              The 7-year figures are a common Australian default, not verified for a licensed buyer's agency.
              Confirm the exact periods with your accountant and lawyer before this job goes live.
            </p>
          </div>
        )}

        {tab==='breach' && (
          <div className="space-y-4 max-w-4xl">
            <div className="bg-app-surface border border-line rounded-lg p-4">
              <p className="text-sm font-semibold text-ink">The 30-day rule</p>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Once you suspect an eligible data breach you must take all reasonable steps to complete your
                assessment within 30 calendar days. The OAIC treats 30 days as a maximum, not a target. If it is
                eligible, notify the OAIC and affected individuals as soon as practicable.
              </p>
            </div>
            {BREACH_LOG.map(b=>(
              <div key={b.id} className="bg-app-surface border border-line rounded-lg p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-ink">{b.what}</p>
                    <p className="text-xs text-ink-muted mt-0.5">Discovered {b.found}</p>
                  </div>
                  <Badge>{b.status}</Badge>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 mt-3 pt-3 border-t border-line">
                  <div className="flex justify-between text-xs"><dt className="text-ink-muted">Data involved</dt><dd className="text-ink font-medium">{b.data}</dd></div>
                  <div className="flex justify-between text-xs"><dt className="text-ink-muted">People affected</dt><dd className="text-ink font-medium">{b.people}</dd></div>
                </dl>
                <p className="text-xs text-ink mt-3 pt-3 border-t border-line">{b.outcome}</p>
              </div>
            ))}
            <Button size="sm" variant="secondary" onClick={()=>toast('New incident','Starts the 30 day assessment clock required by the Notifiable Data Breach scheme.')}>Log a new incident</Button>
          </div>
        )}

        {tab==='audit' && (
          <div className="space-y-4 max-w-5xl">
            <div className="bg-app-surface border border-line rounded-lg p-4">
              <p className="text-sm font-semibold text-ink">Why this exists</p>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Both ISO 27001 and SOC 2 require it, and without it you cannot answer "who looked at this record"
                during a breach assessment. Retained 12 months. Exports and blocked sends are highlighted, because
                an unnoticed export is the most likely breach vector in this system.
              </p>
            </div>
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>{['Agent','Action','Detail','When'].map(h=>(
                    <th key={h} className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{h}</th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {AUDIT_LOG.map((l,i)=>(
                    <tr key={i} className={l.flag?'bg-amber-50/60':'hover:bg-app-sunken'}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <Avatar name={(AGENTS.find(a=>a.id===l.who || a._id===l.who)||{}).name || l.whoName || l.who || 'User'} size="sm"/>
                          <span className="text-xs text-ink">{(AGENTS.find(a=>a.id===l.who || a._id===l.who)||{}).name || l.whoName || l.who || 'User'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-ink font-medium">{l.act}</td>
                      <td className="px-4 py-2.5 text-xs text-ink-muted">{l.det}</td>
                      <td className="px-4 py-2.5 text-xs text-ink-subtle">{l.at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Lead detail with merged activity timeline */

export { Privacy };
