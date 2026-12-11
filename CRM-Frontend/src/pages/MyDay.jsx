import React, { useState } from 'react';
import { AGENTS, TASKS, useToast } from '../data/seed.js';
import { Button, EmptyState } from '../components/ui.jsx';


/* My day */
function MyDay({ convos, go, tasks:TK, onToggleTask, onAdd, meId }) {
  const toast = useToast();
  const [who, setWho] = useState(meId||'a1');
  const mine = (TK||TASKS).filter(t=>t.who===who);
  const overdue = mine.filter(t=>t.overdue && !t.done);
  const today = mine.filter(t=>!t.overdue && !t.done && t.due.startsWith('Today'));
  const later = mine.filter(t=>!t.overdue && !t.done && !t.due.startsWith('Today'));
  const done = mine.filter(t=>t.done);
  const nameOf = rec => (convos.find(c=>c.id===rec)||{}).name || 'Lead';

  const Group = ({ title, items, tone }) => items.length===0 ? null : (
    <div>
      <p className={`text-[11px] font-semibold uppercase tracking-wide mb-2 ${tone||'text-ink-subtle'}`}>
        {title} ({items.length})
      </p>
      <div className="space-y-2">
        {items.map(t=>(
          <div key={t.id} className={`flex items-start gap-3 p-3 rounded-lg border
            ${t.overdue?'border-red-200 bg-red-50':'border-line bg-app-surface'}`}>
            <input type="checkbox" aria-label={'Mark done: '+t.title} checked={t.done} onChange={()=>onToggleTask(t.id)}
              className="accent-se-primary mt-0.5"/>
            <div className="flex-1 min-w-0">
              <p className={`text-sm ${t.done?'line-through text-ink-subtle':'text-ink'}`}>{t.title}</p>
              <button onClick={()=>go('lead', t.rec)}
                className="text-[11px] font-semibold text-se-primary mt-0.5 focus-se">{nameOf(t.rec)}</button>
              <span className={`text-[11px] ml-2 ${t.overdue?'text-st-bad font-semibold':'text-ink-muted'}`}>{t.due}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-6 py-3.5 border-b border-line bg-app-surface flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-ink">My day</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {overdue.length>0 ? overdue.length+' overdue, ' : ''}{today.length} due today
          </p>
        </div>
        <div className="flex gap-2">
          <select value={who} onChange={e=>setWho(e.target.value)} aria-label="Task owner"
            className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
            {AGENTS.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <Button size="sm" onClick={onAdd}>Add task</Button>
        </div>
      </div>
      <div className="p-4 @md:p-6 space-y-6 max-w-3xl">
        {mine.filter(t=>!t.done).length===0 && <EmptyState title="Nothing due." body="No open tasks for this person."/>}
        <Group title="Overdue" items={overdue} tone="text-st-bad"/>
        <Group title="Due today" items={today}/>
        <Group title="Later" items={later}/>
        <Group title="Completed" items={done}/>
      </div>
    </div>
  );
}

/* Marking a lead Lost requires a reason. The reason is the only useful part. */

export { MyDay };
