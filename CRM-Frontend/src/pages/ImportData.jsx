import React, { useState } from 'react';
import { I, SAMPLE_CSV_ROWS, useToast } from '../data/seed.js';
import { Button, Icon } from '../components/ui.jsx';


function downloadSampleCsv(toast) {
  const csv = SAMPLE_CSV_ROWS.map(r=>r.map(c=>'"'+String(c).replace(/"/g,'""')+'"').join(',')).join('\n');
  try {
    if (typeof window === 'undefined' || !window.URL || !window.URL.createObjectURL) throw new Error('no blob support');
    const blob = new Blob([csv], { type:'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'suburb-experts-contact-import-template.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    toast('Template downloaded','suburb-experts-contact-import-template.csv. Keep the header row exactly as it is.');
  } catch(e) {
    toast('Template','Download is not available in this environment. The columns are: '+SAMPLE_CSV_ROWS[0].join(', '));
  }
}


/* Import */
function ImportData() {
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [map, setMap] = useState({});
  const COLS = [['Name','name'],['Mobile','phone'],['Email','email'],['Suburb','suburb'],['Budget','budget'],['Notes','notes']];
  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <h1 className="text-lg font-semibold text-ink">Import contacts</h1>
        <p className="text-xs text-ink-muted mt-0.5">CSV import with column mapping, duplicate checking and a dry run before anything is written.</p>
      </div>
      <div className="p-4 @md:p-6 max-w-3xl">
        <div className="flex gap-2 mb-5">
          {['Upload','Map columns','Dry run','Import'].map((l,i)=>(
            <div key={l} className={`flex-1 px-3 py-2 rounded-md border text-xs font-semibold text-center
              ${step===i+1?'bg-se-primary text-white border-se-primary':step>i+1?'bg-se-soft text-se-primary border-se-gold':'bg-app-sunken text-ink-subtle border-line'}`}>
              {i+1}. {l}
            </div>
          ))}
        </div>

        {step===1 && (<>
          <div className="border-2 border-dashed border-line-strong rounded-lg p-10 text-center">
            <Icon d={I.file} cls="w-8 h-8 text-ink-subtle mx-auto"/>
            <p className="text-sm font-semibold text-ink mt-3">Drop a CSV here</p>
            <p className="text-xs text-ink-muted mt-1">First row must be column headers. Maximum 5,000 rows per import.</p>
            <div className="mt-4 flex gap-2 justify-center">
              <Button size="sm" onClick={()=>setStep(2)}>Choose file</Button>
              <Button size="sm" variant="secondary" onClick={()=>downloadSampleCsv(toast)}>Download sample template</Button>
            </div>
          </div>
          <div className="mt-4 bg-app-surface border border-line rounded-lg p-4 text-left">
            <p className="text-sm font-semibold text-ink">Expected columns</p>
            <p className="text-xs text-ink-muted mt-1">
              Only <strong>Name</strong> and <strong>Mobile</strong> are required. Everything else is optional and
              can be left blank or removed. Extra columns are ignored.
            </p>
            <div className="mt-3 overflow-x-auto border border-line rounded-md">
              <table className="w-full text-[11px]">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>{SAMPLE_CSV_ROWS[0].map(h=>(
                    <th key={h} className="text-left px-2 py-1.5 font-semibold text-ink-subtle whitespace-nowrap">
                      {h}{(h==='Name'||h==='Mobile') && <span className="text-st-bad"> *</span>}
                    </th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {SAMPLE_CSV_ROWS.slice(1).map((r,i)=>(
                    <tr key={i}>{r.map((c,j)=>(
                      <td key={j} className="px-2 py-1.5 text-ink-muted whitespace-nowrap">{c || '-'}</td>
                    ))}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-ink-muted mt-2">
              Mobile numbers in any common Australian format are accepted and normalised to +61 on import.
            </p>
          </div>
        </>)}

        {step===2 && (
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <p className="text-sm font-semibold text-ink mb-3">Map your columns</p>
            <div className="space-y-2">
              {COLS.map(([csv,field])=>(
                <div key={csv} className="flex items-center gap-3">
                  <span className="text-xs font-mono text-ink-muted w-28">{csv}</span>
                  <span className="text-ink-subtle text-xs">maps to</span>
                  <select value={map[csv]||field} aria-label={'Map '+csv}
                    onChange={e=>setMap(m=>({...m,[csv]:e.target.value}))}
                    className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white flex-1 outline-none focus:border-se-primary">
                    {COLS.map(([,f])=><option key={f} value={f}>{f}</option>)}
                    <option value="">Do not import</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="secondary" onClick={()=>setStep(1)}>Back</Button>
              <Button size="sm" onClick={()=>setStep(3)}>Continue</Button>
            </div>
          </div>
        )}

        {step===3 && (
          <div className="bg-app-surface border border-line rounded-lg p-5">
            <p className="text-sm font-semibold text-ink">Dry run complete</p>
            <p className="text-xs text-ink-muted mt-1">Nothing has been written yet.</p>
            <dl className="mt-4 space-y-2">
              {[['Rows read','412'],['Will create','389'],['Likely duplicates, skipped','19'],
                ['Invalid phone numbers','4'],['Missing required name','0']].map(([k,v])=>(
                <div key={k} className="flex justify-between text-sm border-b border-line pb-1.5">
                  <dt className="text-ink-muted">{k}</dt><dd className="text-ink font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 bg-amber-50 border border-amber-200 rounded-md p-3">
              <p className="text-xs text-ink leading-relaxed">
                Imported contacts have no marketing consent. They are set to No consent and cannot receive
                marketing templates until they opt in. This is deliberate and should not be overridden.
              </p>
            </div>
            <div className="mt-4 flex gap-2">
              <Button size="sm" variant="secondary" onClick={()=>setStep(2)}>Back</Button>
              <Button size="sm" onClick={()=>{ setStep(4); toast('Import started','389 contacts queued. You will get a notification when it finishes.'); }}>
                Import 389 contacts
              </Button>
            </div>
          </div>
        )}

        {step===4 && (
          <div className="bg-app-surface border border-line rounded-lg p-8 text-center">
            <Icon d={I.check} cls="w-8 h-8 text-st-ok mx-auto"/>
            <p className="text-sm font-semibold text-ink mt-3">389 contacts imported</p>
            <p className="text-xs text-ink-muted mt-1">19 skipped as duplicates, 4 had invalid phone numbers.</p>
            <div className="mt-4"><Button size="sm" variant="secondary" onClick={()=>setStep(1)}>Import another file</Button></div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Change log, field level history for one record */

export { downloadSampleCsv, ImportData };
