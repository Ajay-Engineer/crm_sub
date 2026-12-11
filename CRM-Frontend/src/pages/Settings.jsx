import React, { useState } from 'react';
import { AGENTS, ME, useToast } from '../data/seed.js';
import { Avatar, Badge, Button, Section } from '../components/ui.jsx';
import { COST_MODEL, REV } from '../lib/revenue.js';


function Settings({ costRate, setCostRate, nps, setNps }) {
  const toast = useToast();
  const [asg, setAsg] = useState({rr:true, skip:true, hot:true});
  const [afterHours, setAfterHours] = useState('Our team will come back to you first thing tomorrow morning.');
  const [notif, setNotif] = useState({});
  const NOTIFS = [
    ['Hot lead assigned to me', true, true],
    ['New unassigned lead', true, false],
    ['Window closing in 1 hour', true, true],
    ['Form sent but not opened after 24h', false, true],
    ['Task overdue', true, false],
    ['Message failed to send', true, true]
  ];
  const HOURS = [['Monday','9:00','17:30'],['Tuesday','9:00','17:30'],['Wednesday','9:00','17:30'],
                 ['Thursday','9:00','17:30'],['Friday','9:00','17:00'],['Saturday','9:00','13:00'],['Sunday','Closed','Closed']];
  return (
    <div className="h-full overflow-y-auto">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface">
        <h1 className="text-lg font-semibold text-ink">Settings</h1>
        <p className="text-xs text-ink-muted mt-0.5">Admin only</p>
      </div>

      <div className="p-4 @md:p-6 grid grid-cols-1 @lg:grid-cols-2 gap-5 max-w-6xl">
        <Section title="Agents" sub="Accounts and roles come from Microsoft 365">
          <div className="space-y-3">
            {AGENTS.map(a=>(
              <div key={a.id} className="flex items-center gap-3">
                <Avatar name={a.name} size="sm"/>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{a.name}</p>
                  <p className="text-[11px] text-ink-subtle font-mono">
                    {a.name.toLowerCase().replace(/[^a-z]/g,'.')}@suburbexperts.com.au
                  </p>
                </div>
                <Badge tone={a.id===ME.id?'brand':'neutral'}>{a.id===ME.id?'CRM.Admin':'CRM.Agent'}</Badge>
                {a.away && <Badge>Away</Badge>}
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-line">
            <p className="text-xs text-ink-muted leading-relaxed">
              Roles are managed in Entra ID, not here. Duplicating role management in two places
              is how people end up with access they should not have.
            </p>
            <Button variant="secondary" size="sm" onClick={()=>toast('Opens Entra ID','Roles are managed in Microsoft 365, not here. Duplicating role management in two places is how people end up with access they should not have.')}>Open Entra admin centre</Button>
          </div>
        </Section>

        <Section title="Lead assignment" sub="How new leads reach an agent">
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" checked={asg.rr} onChange={e=>setAsg({...asg,rr:e.target.checked})} className="accent-se-primary"/> Round-robin assignment
            </label>
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" checked={asg.skip} onChange={e=>setAsg({...asg,skip:e.target.checked})} className="accent-se-primary"/> Skip agents marked Away
            </label>
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" checked={asg.hot} onChange={e=>setAsg({...asg,hot:e.target.checked})} className="accent-se-primary"/> Assign hot leads first
            </label>
            <div className="pt-2">
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Fallback agent when everyone is away</label>
              <select defaultValue={AGENTS[0].name} aria-label="Fallback agent when everyone is away" onChange={e=>toast('Fallback agent set', e.target.value+' will receive leads when everyone is away.')}
                className="w-full mt-1 border border-line-strong rounded-md h-9 px-2 text-sm bg-white outline-none focus:border-se-primary">
                {AGENTS.map(a=><option key={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
        </Section>

        <Section title="Business hours" sub="Australia/Sydney. Used in after-hours form copy.">
          <div className="space-y-1.5">
            {HOURS.map(([d,o,c])=>(
              <div key={d} className="flex items-center justify-between text-sm">
                <span className="text-ink-muted w-24">{d}</span>
                <span className={`font-medium ${o==='Closed'?'text-ink-subtle':'text-ink'}`}>
                  {o==='Closed' ? 'Closed' : o+' to '+c}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-line">
            <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">After-hours line in the form confirmation</label>
            <textarea rows="2" value={afterHours} aria-label="After hours message" onChange={e=>setAfterHours(e.target.value)}
              className="w-full mt-1 border border-line-strong rounded-md px-3 py-2 text-sm resize-none outline-none focus:border-se-primary"/>
          </div>
        </Section>

        <Section title="Cost model" sub="Turns logged hours into a delivery cost on the Revenue dashboard">
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Agent cost per hour</label>
              <input value={costRate} aria-label="Agent cost per hour"
                onChange={e=>setCostRate(e.target.value.replace(/[^0-9]/g,''))}
                className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
              <p className="text-[11px] text-se-primary font-semibold mt-1">
                Revenue recalculates immediately. Contribution margin uses this rate.
              </p>
              <p className="text-[11px] text-ink-muted mt-1.5 leading-relaxed">{COST_MODEL.note}</p>
            </div>
            <div className="bg-app-sunken border border-line rounded-md p-3">
              <p className="text-xs font-semibold text-ink">Why this lives here</p>
              <p className="text-[11px] text-ink-muted mt-1 leading-relaxed">
                Profit Margins used to be marked "not in the CRM" and deferred to accounting. It is now computed
                from hours logged on each engagement at this rate, plus direct costs and attributed ad spend.
                One number set once makes an entire lever measurable.
              </p>
            </div>
          </div>
        </Section>

        <Section title="Client satisfaction survey" sub="Feeds the Retention lever">
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm text-ink">
              <input type="checkbox" aria-label="Send the NPS survey after settlement" checked={nps.on} onChange={e=>setNps({...nps,on:e.target.checked})}
                className="accent-se-primary"/>
              Send an NPS survey automatically after settlement
            </label>
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Days after settlement</label>
              <input value={nps.days} aria-label="Days after settlement"
                onChange={e=>setNps({...nps,days:e.target.value.replace(/[^0-9]/g,'')})}
                className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Question</label>
              <textarea rows="2" value={nps.q} aria-label="Survey question"
                onChange={e=>setNps({...nps,q:e.target.value})}
                className="w-full mt-1 border border-line-strong rounded-md px-3 py-2 text-sm resize-none outline-none focus:border-se-primary"/>
            </div>
            <div className="bg-app-sunken border border-line rounded-md p-3">
              <p className="text-[11px] text-ink-muted leading-relaxed">
                Sent as a WhatsApp Flow with a 0 to 10 scale and an optional comment. Responses land on the
                contact record, which is what turns NPS from something we did not measure into a live lever.
                Current response rate {REV.responseRate}%, NPS {REV.nps}.
              </p>
            </div>
          </div>
        </Section>

        <Section title="Notifications" sub="Desktop and email alerts">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="text-left pb-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Event</th>
                <th className="pb-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide w-16">Desktop</th>
                <th className="pb-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide w-16">Email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {NOTIFS.map(([label,d,e])=>(
                <tr key={label}>
                  <td className="py-2 text-ink">{label}</td>
                  <td className="py-2 text-center"><input type="checkbox" aria-label={'Desktop notification for '+label} checked={notif[label+'d']!==undefined?notif[label+'d']:d} onChange={ev=>setNotif({...notif,[label+'d']:ev.target.checked})} className="accent-se-primary"/></td>
                  <td className="py-2 text-center"><input type="checkbox" aria-label={'Email notification for '+label} checked={notif[label+'e']!==undefined?notif[label+'e']:e} onChange={ev=>setNotif({...notif,[label+'e']:ev.target.checked})} className="accent-se-primary"/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>
    </div>
  );
}

/* Privacy */

export { Settings };
