import React, { useState, useEffect } from 'react';
import { AD_ROWS, CH, I, bandLabel, bandStyle, derive, scoreBand } from '../data/seed.js';
import { fmtLeft, windowState } from '../lib/format.js';


/* Primitives */
/**
 * Everything a dialog owes a keyboard or screen reader user.
 *
 * Put on the panel element, not the backdrop. Four behaviours, and each one is a
 * real complaint if it is missing:
 *
 *   Escape closes it. Without this a keyboard user is trapped in a box with a
 *   Cancel button they may not be able to reach.
 *   Focus moves in on open. Otherwise a screen reader keeps reading the page
 *   behind the dialog, which is still there and now unreachable.
 *   Tab cycles inside. Tabbing out of an open dialog puts focus on a page the
 *   user cannot see, which is the most disorienting thing an interface can do.
 *   Focus returns to whatever opened it. Without this, closing a dialog dumps
 *   focus at the top of the document and the person loses their place.
 */
function useDialog(onClose) {
  const ref = React.useRef(null);

  /**
   * onClose is nearly always an inline arrow, so it is a new function on every
   * render. Putting it in the dependency array made this effect tear down and
   * set up again on each render: focus was handed back to the opener and then
   * recaptured, and by the time the dialog actually closed the remembered
   * element was the dialog itself. Hold it in a ref and run the effect once.
   */
  const closeRef = React.useRef(onClose);
  closeRef.current = onClose;

  /**
   * Remember the opener during render, not in the effect.
   *
   * React applies autoFocus while it commits the DOM, which is before any effect
   * runs. Capturing in the effect therefore recorded the dialog's own first
   * input as the element to return to, and closing the dialog left focus on the
   * body. Render happens before the commit, so this is the last moment the
   * opener is still the focused element.
   */
  const openerRef = React.useRef(null);
  if (openerRef.current === null && typeof document !== 'undefined') {
    openerRef.current = document.activeElement;
  }

  React.useEffect(() => {
    const opener = openerRef.current;
    const panel = ref.current;
    const focusable = () => panel
      ? [...panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
          .filter(el => !el.disabled && el.getAttribute('aria-hidden') !== 'true')
      : [];

    const first = focusable()[0];
    if (first) first.focus();
    else if (panel) { panel.setAttribute('tabindex', '-1'); panel.focus(); }

    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current && closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const firstEl = items[0], lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      // Only restore focus if the opener is still on the page. Focusing a
      // detached node silently sends focus to the document body instead.
      if (opener && opener.focus && document.body.contains(opener)) opener.focus();
    };
  }, []);
  return ref;
}


function Icon({ d, cls='w-4 h-4' }) {
  return <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>;
}


function Avatar({ name, ch, size='md' }) {
  const safeName = (typeof name === 'string' && name.trim()) ? name.trim() : 'User';
  const init = safeName.split(' ').map(w=>w[0]).filter(Boolean).slice(0,2).join('').toUpperCase() || 'U';
  const hues = ['#8F714A','#6B7B8C','#8C6B7B','#7B8C6B','#8C7B6B','#6B8C87'];
  let h = 0; for (let i=0;i<safeName.length;i++) h = safeName.charCodeAt(i) + ((h<<5)-h);
  const bg = hues[Math.abs(h) % hues.length];
  const dim = size==='sm' ? 'w-7 h-7 text-[10px]' : size==='lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';
  const channelObj = ch && CH[ch];
  return (
    <div className="relative shrink-0">
      <div className={`${dim} rounded-full grid place-items-center text-white font-semibold`} style={{background:bg}}>{init}</div>
      {channelObj && <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full grid place-items-center text-[7px] font-bold border-2 border-white"
        style={{background:channelObj.bg, color:channelObj.fg}}>{channelObj.short}</span>}
    </div>
  );
}


function ScoreChip({ score }) {
  if (score === null) return <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold border bg-se-soft text-se-primary border-se-gold">BOT</span>;
  const b = scoreBand(score);
  return <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${bandStyle[b]}`} title={`Score ${score}/100`}>{bandLabel[b]}</span>;
}


function Badge({ children, tone='neutral' }) {
  const t = { neutral:'bg-app-sunken text-ink-muted border-line',
              brand:'bg-se-soft text-se-primary border-se-gold' }[tone];
  return <span className={`px-2 py-0.5 rounded text-[11px] font-medium border ${t} whitespace-nowrap`}>{children}</span>;
}


function Button({ children, variant='primary', size='md', onClick, disabled, title }) {
  const v = {
    primary:  'bg-se-primary text-white hover:bg-se-hover border-se-primary',
    secondary:'bg-white text-ink hover:bg-app-sunken border-line-strong',
    ghost:    'bg-transparent text-ink-muted hover:bg-app-sunken border-transparent'
  }[variant];
  const s = size==='sm' ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm';
  return <button onClick={onClick} disabled={disabled} title={title}
    className={`${v} ${s} rounded-md border font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-se inline-flex items-center gap-1.5`}>{children}</button>;
}


function WindowTimer({ expires, channel }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(()=>tick(n=>n+1), 15000); return ()=>clearInterval(t); }, []);
  const w = windowState(expires, channel);
  if (w.s === 'none') return null;
  const map = {
    open:    { cls:'text-ink-subtle',                              txt:`Window open | ${fmtLeft(w.left)}` },
    closing: { cls:'bg-amber-50 text-st-warm border border-amber-200 px-2 py-1 rounded-full', txt:`Closing in ${fmtLeft(w.left)}` },
    urgent:  { cls:'bg-red-50 text-st-bad border border-red-200 px-2 py-1 rounded-full pulse-soft', txt:`Closing in ${fmtLeft(w.left)}` },
    closed:  { cls:'bg-app-sunken text-ink-subtle border border-line px-2 py-1 rounded-full', txt:'Window closed, template only' }
  }[w.s];
  return <span className={`text-[11px] font-semibold inline-flex items-center gap-1 ${map.cls}`}>
    <Icon d={I.clock} cls="w-3 h-3"/>{map.txt}</span>;
}


function EmptyState({ title, body }) {
  return <div className="h-full grid place-items-center text-center px-8">
    <div><p className="font-semibold text-ink">{title}</p><p className="text-sm text-ink-muted mt-1">{body}</p></div>
  </div>;
}

/* Dashboard */


/* Dashboard */
function Kpi({ label, value, delta, up, suffix }) {
  return (
    <div className="bg-app-surface border border-line rounded-lg p-4">
      <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-ink mt-1.5">{value}<span className="text-base font-semibold text-ink-muted">{suffix}</span></p>
      {delta && <p className={`text-xs font-semibold mt-1 inline-flex items-center gap-1 ${up?'text-st-ok':'text-st-bad'}`}
        title="Period comparison. Seeded in this prototype, computed from stored history once the backend exists.">
        <Icon d={up?I.arrowUp:I.arrowDown} cls="w-3 h-3"/>{delta} vs last period</p>}
    </div>
  );
}


function Funnel({ convos, mult=1, label='last 30 days' }) {
  const d = convos !== undefined ? {
    leads: convos.length,
    qual: convos.filter(c => c.stage === 'qualified' || c.persona).length,
    sess: convos.filter(c => ['booked','brief','searching','negotiating'].includes(c.stage)).length,
    agree: convos.filter(c => ['agreement','exchanged'].includes(c.stage)).length,
    settled: convos.filter(c => c.stage === 'settled' || c.stage === 'portfolio').length,
  } : derive(mult);

  const pc = n => d.leads > 0 ? Math.round(n / d.leads * 100) : 0;
  const rows = [
    { l:'New enquiries',     n:d.leads,   p: d.leads > 0 ? 100 : 0 },
    { l:'Qualified by form', n:d.qual,    p:pc(d.qual) },
    { l:'Session booked',    n:d.sess,    p:pc(d.sess) },
    { l:'Agreement signed',  n:d.agree,   p:pc(d.agree) },
    { l:'Settled',           n:d.settled, p:pc(d.settled) }
  ];
  return (
    <div className="bg-app-surface border border-line rounded-lg p-5">
      <h3 className="text-sm font-semibold text-ink mb-4">Funnel, {label}</h3>
      <div className="space-y-3">
        {rows.map((r,i)=>(
          <div key={r.l}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-ink-muted font-medium">{r.l}</span>
              <span className="text-ink font-semibold">{r.n} <span className="text-ink-subtle font-normal">| {r.p}%</span></span>
            </div>
            <div className="h-2 bg-app-sunken rounded-full overflow-hidden">
              <div className="h-full rounded-full" style={{width:r.p+'%', background:`rgba(143,113,74,${1-i*0.14})`}}/>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


function FormFunnel({ convos, mult=1 }) {
  const d = convos !== undefined ? {
    leads: convos.length,
    qual: convos.filter(c => c.stage === 'qualified' || c.persona).length
  } : derive(mult);

  const opened = Math.round(d.leads * 0.81);
  const steps = [
    { q:'Form sent', c: d.leads > 0 ? 100 : 0, n: d.leads },
    { q:'Opened',    c: d.leads > 0 ? Math.round(opened / d.leads * 100) : 0, n: opened },
    { q:'Submitted', c: d.leads > 0 ? Math.round(d.qual / d.leads * 100) : 0, n: d.qual }
  ];
  return (
    <div className="bg-app-surface border border-line rounded-lg p-5">
      <div className="flex items-start justify-between mb-1">
        <h3 className="text-sm font-semibold text-ink">Qualification form funnel</h3>
        <Badge tone="brand">Watch this one</Badge>
      </div>
      <p className="text-xs text-ink-muted mb-4">
        One form, not five questions. Median time to complete: 38 seconds, which is why the invite says
        "about 30 seconds" rather than a precise number.
      </p>
      <div className="flex items-end gap-6 h-32">
        {steps.map((x,i)=>(
          <div key={x.q} className="flex-1 flex flex-col items-center gap-1.5">
            <span className="text-[11px] font-semibold text-ink">{x.c}% <span className="text-ink-subtle font-normal">({x.n})</span></span>
            <div className="w-full bg-app-sunken rounded-t" style={{height:`${x.c}%`}}>
              <div className="w-full h-full rounded-t" style={{background:`rgba(143,113,74,${1-i*0.2})`}}/>
            </div>
            <span className="text-[10px] text-ink-subtle text-center leading-tight">{x.q}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-muted mt-3 pt-3 border-t border-line">
        19% never open the form. Test the invite wording. Stating "about 30 seconds" already lifted opens by 12%.
      </p>
    </div>
  );
}


function ConsentChip({ state }) {
  const map = {
    on:  { t:'Marketing on',  c:'bg-green-50 text-st-ok border-green-200' },
    off: { t:'No consent',    c:'bg-app-sunken text-ink-subtle border-line' },
    out: { t:'Opted out',     c:'bg-red-50 text-st-bad border-red-200' }
  }[state];
  return <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${map.c} whitespace-nowrap`}>{map.t}</span>;
}


/* Reports */
function BarRow({ label, value, pct, sub }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-ink-muted font-medium">{label}</span>
        <span className="text-ink font-semibold">{value}{sub && <span className="text-ink-subtle font-normal"> | {sub}</span>}</span>
      </div>
      <div className="h-2 bg-app-sunken rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{width:pct+'%', background:'#8F714A'}}/>
      </div>
    </div>
  );
}

/* Only the multiplier is stored. Every figure derives from AD_ROWS so the
   KPI cards, the funnel and the ad table can never disagree again. */


/* Settings */
function Section({ title, sub, children }) {
  return (
    <div className="bg-app-surface border border-line rounded-lg">
      <div className="px-5 py-3.5 border-b border-line">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {sub && <p className="text-xs text-ink-muted mt-0.5">{sub}</p>}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}


/* Revenue: the 6 Ways dashboard */
/* A headline number with its target beside it. Used for Revenue and Contribution. */
function SummaryCard({ title, card, sub, foot }){
  return (
    <div className="bg-app-surface border border-line rounded-lg p-5">
      <p className="text-sm font-semibold text-ink">{title}</p>
      <div className="grid grid-cols-2 gap-3 mt-4">
        <div>
          <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Actual</p>
          <p className="text-3xl font-bold text-ink mt-0.5">{card.actualText}</p>
        </div>
        <div>
          <p className="text-[11px] text-ink-subtle uppercase tracking-wide">Target</p>
          <p className="text-3xl font-bold text-ink-muted mt-0.5">{card.targetText}</p>
        </div>
      </div>
      {sub && <p className="text-[11px] text-ink-subtle mt-1">{sub}</p>}
      {card.against!=null && (
        <p className={`text-xs font-semibold mt-2 ${card.against>=0?'text-st-ok':'text-st-bad'}`}>
          {card.against>=0?'+':''}{card.against.toFixed(1)}% against plan
        </p>
      )}
      {foot && <p className="text-[11px] text-ink-muted mt-3 leading-relaxed">{foot}</p>}
    </div>
  );
}

/**
 * Edit the plan.
 *
 * Two rules worth stating. Revenue and agreements are linked through the average
 * fee, so the dialog shows the arithmetic and warns when the three disagree by
 * more than five percent. And a blank target is allowed: an honest 'not set'
 * beats a made up number that everyone then measures against.
 */

export { useDialog, Icon, Avatar, ScoreChip, Badge, Button, WindowTimer, EmptyState, Kpi, Funnel, FormFunnel, ConsentChip, BarRow, Section, SummaryCard };
