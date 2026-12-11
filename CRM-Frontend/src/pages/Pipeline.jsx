import React, { useState } from 'react';
import { buildContacts } from '../lib/contacts.js';
import { AGENTS, EXTRA_LEADS, STAGES, hrs, useToast } from '../data/seed.js';
import { ScoreChip } from '../components/ui.jsx';
import { LostModal } from '../components/modals.jsx';
import { api } from '../lib/api.js';

/* Pipeline with Drag and Drop between stages */
function Pipeline({ convos, setConvos, go, canEdit = true }) {
  const toast = useToast();
  const [collapsed, setCollapsed] = useState({ settled: true, lost: true });
  const [agentF, setAgentF] = useState('');
  const [personaF, setPersonaF] = useState('');
  
  // Drag-and-drop state
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverStage, setDragOverStage] = useState(null);
  const [lostFor, setLostFor] = useState(null);

  // Every contact with a stage belongs on the board
  const all = buildContacts(convos).map(c => {
    const conv = convos.find(x => x.id === c.id || (x.contactId && x.contactId === c.contactId));
    const firstMsgAt = conv?.msgs?.[0]?.at || Date.now();
    return {
      ...c,
      days: conv ? Math.max(1, Math.round((Date.now() - firstMsgAt) / hrs(24)))
                 : (EXTRA_LEADS.find(l => l.id === c.id) || {}).days || 5
    };
  }).filter(l => (!agentF || l.agent === agentF) && (!personaF || l.persona === personaF));

  // Perform stage transition
  const moveStage = async (leadId, contactId, targetStageKey, leadName, reason) => {
    // 1. Optimistic UI update
    if (setConvos) {
      setConvos(prev => prev.map(c => {
        const isMatch = c.id === leadId || (contactId && (c.contactId === contactId || c._id === contactId || c.id === contactId));
        return isMatch ? { ...c, stage: targetStageKey } : c;
      }));
    }

    const stObj = STAGES.find(s => s.key === targetStageKey);
    toast('Stage updated', `${leadName || 'Lead'} moved to ${stObj?.label || targetStageKey}${reason ? ` (${reason})` : ''}.`);

    // 2. Persist to Backend API if valid MongoDB contact exists
    const cid = contactId || leadId;
    if (cid && typeof cid === 'string' && cid.length === 24) {
      try {
        const body = { stage: targetStageKey };
        if (reason) body.lostReason = reason;
        await api.updateContact(cid, body);
      } catch (err) {
        console.warn('[Pipeline] API update failed:', err);
      }
    }
  };

  const handleDragStart = (e, l) => {
    if (!canEdit) return;
    const payload = {
      id: l.id,
      contactId: l.contactId || l.id,
      name: l.name,
      stage: l.stage
    };
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'move';
    setDraggingId(l.id);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverStage(null);
  };

  const handleDragOver = (e, stageKey) => {
    if (!canEdit) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverStage !== stageKey) {
      setDragOverStage(stageKey);
    }
  };

  const handleDragLeave = (e, stageKey) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dragOverStage === stageKey) {
      setDragOverStage(null);
    }
  };

  const handleDrop = (e, targetStageKey) => {
    if (!canEdit) return;
    e.preventDefault();
    setDragOverStage(null);
    setDraggingId(null);
    try {
      const raw = e.dataTransfer.getData('text/plain');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data || !data.id || data.stage === targetStageKey) return;

      if (targetStageKey === 'lost') {
        // Lost reason is mandatory per CRM business rules
        setLostFor({ id: data.id, contactId: data.contactId, name: data.name, targetStage: 'lost' });
        return;
      }

      moveStage(data.id, data.contactId, targetStageKey, data.name);
    } catch (err) {
      console.error('[Pipeline] Drop error:', err);
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* HEADER */}
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold text-ink">Pipeline</h1>
            {canEdit && (
              <span className="text-[11px] font-medium bg-se-gold/15 text-se-primary px-2 py-0.5 rounded-full border border-se-gold/30">
                Drag &amp; drop active
              </span>
            )}
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            {all.length} leads across the 10-step journey{(agentF || personaF) && ' (filtered)'} • Drag cards between columns to change stage
          </p>
        </div>
        <div className="flex gap-2">
          <select value={agentF} aria-label="Filter the pipeline by agent" onChange={e => setAgentF(e.target.value)}
            className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
            <option value="">All agents</option>
            {AGENTS.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select value={personaF} aria-label="Filter the pipeline by persona" onChange={e => setPersonaF(e.target.value)}
            className="border border-line-strong rounded-md h-8 px-2 text-xs bg-white outline-none focus:border-se-primary">
            <option value="">All personas</option>
            {['First-Home Buyer', 'Investor', 'Busy Professional', 'Expat / Interstate', 'Upsizer / Downsizer', 'SMSF Investor']
              .map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </div>

      {/* KANBAN BOARD */}
      <div className="flex-1 overflow-x-auto overflow-y-hidden p-4">
        <div className="flex gap-3 h-full">
          {STAGES.map(st => {
            const cards = all.filter(l => l.stage === st.key);
            const isCol = collapsed[st.key];
            const isOver = dragOverStage === st.key;

            if (isCol) {
              return (
                <button
                  key={st.key}
                  onClick={() => setCollapsed(p => ({ ...p, [st.key]: false }))}
                  onDragOver={e => handleDragOver(e, st.key)}
                  onDragLeave={e => handleDragLeave(e, st.key)}
                  onDrop={e => handleDrop(e, st.key)}
                  title={`Expand ${st.label}`}
                  className={`w-12 shrink-0 bg-app-surface border rounded-lg flex flex-col items-center py-3 gap-2 hover:bg-app-sunken transition-all focus-se
                    ${isOver ? 'border-se-gold ring-2 ring-se-gold bg-se-gold/15 scale-[1.02]' : 'border-line'}`}>
                  <span className="text-[11px] font-bold text-ink">{cards.length}</span>
                  <span className="text-[11px] font-semibold text-ink-muted" style={{ writingMode: 'vertical-rl' }}>
                    {st.label}
                  </span>
                </button>
              );
            }

            return (
              <div
                key={st.key}
                onDragOver={e => handleDragOver(e, st.key)}
                onDragLeave={e => handleDragLeave(e, st.key)}
                onDrop={e => handleDrop(e, st.key)}
                className={`w-[15rem] @md:w-64 shrink-0 flex flex-col rounded-lg border transition-all duration-150
                  ${isOver 
                    ? 'bg-se-gold/10 border-se-gold ring-2 ring-se-gold/50 shadow-md' 
                    : 'bg-app-sunken/60 border-line'}`}>
                
                {/* COLUMN HEADER */}
                <div className={`px-3 py-2.5 flex items-center justify-between border-b transition-colors
                  ${isOver ? 'border-se-gold/40 bg-se-gold/15' : 'border-line'}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-ink truncate">{st.label}</span>
                    <span className="text-[11px] font-bold text-ink-subtle bg-app-surface border border-line px-1.5 rounded">
                      {cards.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setCollapsed(p => ({ ...p, [st.key]: true }))}
                    className="text-ink-subtle hover:text-ink text-xs px-1 focus-se"
                    title="Collapse column"
                    aria-label="Collapse column">
                    &lt;
                  </button>
                </div>

                {/* CARDS LIST */}
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                  {/* Visual Drop Target Highlight when dragging over */}
                  {isOver && draggingId && (
                    <div className="border-2 border-dashed border-se-gold bg-se-gold/20 rounded-md py-2 px-3 text-center text-xs font-semibold text-se-primary animate-pulse">
                      Drop here to move to {st.label}
                    </div>
                  )}

                  {cards.length === 0 ? (
                    <p className="text-[11px] text-ink-subtle text-center py-6">
                      Nothing in this stage.
                    </p>
                  ) : (
                    cards.map(l => {
                      const stale = l.days > st.stale;
                      const isDragging = draggingId === l.id;

                      return (
                        <div
                          key={l.id}
                          draggable={canEdit}
                          onDragStart={e => handleDragStart(e, l)}
                          onDragEnd={handleDragEnd}
                          onClick={() => go('lead', l.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') go('lead', l.id); }}
                          className={`w-full text-left bg-app-surface border rounded-md p-2.5 transition-all select-none group
                            ${canEdit ? 'cursor-grab active:cursor-grabbing hover:border-se-gold hover:shadow-sm' : 'cursor-pointer hover:border-line-strong'}
                            ${isDragging ? 'opacity-30 scale-95 border-dashed border-se-primary bg-se-primary/5' : 'border-line'}
                            focus-se`}>
                          
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {canEdit && (
                                <svg className="w-3 h-3 text-ink-subtle opacity-40 group-hover:opacity-100 shrink-0" fill="currentColor" viewBox="0 0 16 16" title="Drag to move">
                                  <circle cx="5" cy="4" r="1.2"/>
                                  <circle cx="11" cy="4" r="1.2"/>
                                  <circle cx="5" cy="8" r="1.2"/>
                                  <circle cx="11" cy="8" r="1.2"/>
                                  <circle cx="5" cy="12" r="1.2"/>
                                  <circle cx="11" cy="12" r="1.2"/>
                                </svg>
                              )}
                              <span className="text-sm font-semibold text-ink leading-tight truncate">{l.name}</span>
                            </div>
                            <ScoreChip score={l.score}/>
                          </div>

                          <p className="text-[11px] text-ink-muted mt-1.5">{l.persona || 'General buyer'}</p>
                          <p className="text-[11px] text-ink-subtle mt-0.5 truncate">
                            {l.suburb || 'Looking'} {l.budget ? `| ${l.budget}` : ''}
                          </p>

                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-line">
                            <span className={`text-[10px] font-semibold ${stale ? 'text-st-warm' : 'text-ink-subtle'}`}>
                              {stale && 'Stale: '}{l.days}d in stage
                            </span>
                            {l.agent ? (
                              <span className="text-[10px] font-bold text-white bg-ink-subtle w-5 h-5 rounded-full grid place-items-center">
                                {(AGENTS.find(a => a.id === l.agent || a._id === l.agent) || {}).initials || '?'}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-se-primary">Unassigned</span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mandatory Lost Reason Modal when dropping to Lost / Nurture */}
      {lostFor && (
        <LostModal
          name={lostFor.name}
          onClose={() => setLostFor(null)}
          onSave={reason => {
            moveStage(lostFor.id, lostFor.contactId, 'lost', lostFor.name, reason);
            setLostFor(null);
          }}
        />
      )}
    </div>
  );
}

export { Pipeline };
