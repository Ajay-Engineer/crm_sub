import React, { useState, useEffect } from 'react';
import { api } from '../lib/api.js';
import { FORM_FIELDS, PREQUALIFICATION_FORM_FIELDS, ENQUIRY_FORM_FIELDS } from '../lib/scoring.js';
import { useToast } from '../data/seed.js';
import { Button, Badge } from '../components/ui.jsx';

/* Form Admin with Multi-Form Support, Form IDs, Save Draft, Publish & Meta/WhatsApp Dual Previews */
function FormAdmin() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('prequal'); // 'prequal' | 'meta_leadgen'
  const [formsList, setFormsList] = useState([]);
  const [selectedFormId, setSelectedFormId] = useState(null);
  const [activeForm, setActiveForm] = useState(null);
  const [fields, setFields] = useState(FORM_FIELDS);
  const [title, setTitle] = useState('Buyer Prequalification Flow');
  const [description, setDescription] = useState('Helps match you with an expert Buyer\'s Agent.');
  const [openKey, setOpenKey] = useState('intent');
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // New form modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [useTemplate, setUseTemplate] = useState(false);

  const TYPE_LABEL = { radio:'Radio buttons', dropdown:'Dropdown', text:'Text input', textarea:'Text area' };

  // Fetch all forms on load
  const loadForms = async (selectId = null) => {
    setLoading(true);
    try {
      const res = await api.forms();
      const rows = res.rows || [];
      setFormsList(rows);
      if (rows.length > 0) {
        const target = selectId ? rows.find(r => r._id === selectId || r.formId === selectId) || rows[0] : rows[0];
        selectForm(target);
      }
    } catch (e) {
      toast('Error loading forms', e.message || 'Could not fetch forms from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadForms();
  }, []);

  const selectForm = (form) => {
    setActiveForm(form);
    setSelectedFormId(form._id);
    setTitle(form.title || 'Buyer Prequalification Flow');
    setDescription(form.description || '');
    setFields(form.fields && form.fields.length ? form.fields : FORM_FIELDS);
    setOpenKey(form.fields && form.fields[0] ? form.fields[0].key : 'intent');
    setDirty(false);
  };

  const updateField = (key, patch) => {
    setFields(f => f.map(x => x.key === key ? { ...x, ...patch } : x));
    setDirty(true);
  };

  const addField = () => {
    const key = `field_${Date.now()}`;
    const newF = {
      key,
      label: 'New Question',
      type: 'radio',
      required: true,
      hint: '',
      opts: ['Option 1', 'Option 2']
    };
    setFields(f => [...f, newF]);
    setOpenKey(key);
    setDirty(true);
  };

  const removeField = (key) => {
    if (fields.length <= 1) {
      toast('Cannot remove', 'A form must contain at least one question.');
      return;
    }
    setFields(f => f.filter(x => x.key !== key));
    setDirty(true);
  };

  // Create new form in MongoDB
  const handleCreateForm = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    try {
      const freshFields = [
        {
          key: `q_${Date.now()}`,
          label: 'Enter your question text',
          type: 'radio',
          required: true,
          hint: '',
          opts: ['Option 1', 'Option 2']
        }
      ];

      const res = await api.createForm({
        title: newTitle.trim(),
        description: newDesc.trim(),
        fields: useTemplate ? FORM_FIELDS : freshFields
      });
      toast('Form Created', `New form "${res.item.title}" created with ID: ${res.item.formId}`);
      setShowCreateModal(false);
      setNewTitle('');
      setNewDesc('');
      setUseTemplate(false);
      await loadForms(res.item._id);
    } catch (err) {
      toast('Create Failed', err.message || 'Could not create new form.');
    } finally {
      setSaving(false);
    }
  };

  // Save draft to MongoDB
  const handleSaveDraft = async () => {
    if (!activeForm) return;
    setSaving(true);
    try {
      const res = await api.updateForm(activeForm._id, {
        title,
        description,
        fields,
        status: 'draft'
      });
      setActiveForm(res.item);
      setDirty(false);
      toast('Draft Saved', `Form ID: ${res.item.formId} saved as draft.`);
      await loadForms(res.item._id);
    } catch (err) {
      toast('Save Failed', err.message || 'Could not save draft.');
    } finally {
      setSaving(false);
    }
  };

  // Publish form to Meta
  const handlePublish = async () => {
    if (!activeForm) return;
    setSaving(true);
    try {
      if (dirty) {
        await api.updateForm(activeForm._id, { title, description, fields });
      }
      const res = await api.publishForm(activeForm._id);
      setActiveForm(res.item);
      setDirty(false);
      toast('Published to Meta', `Form ${res.item.formId} (v${res.item.version}) is now live!`);
      await loadForms(res.item._id);
    } catch (err) {
      toast('Publish Failed', err.message || 'Could not publish form.');
    } finally {
      setSaving(false);
    }
  };

  // Delete Form
  const handleDeleteForm = async () => {
    if (!activeForm) return;
    if (formsList.length <= 1) {
      toast('Cannot delete', 'You must keep at least one qualification form in the system.');
      return;
    }
    if (!window.confirm(`Are you sure you want to delete form ${activeForm.formId}?`)) return;
    try {
      await api.deleteForm(activeForm._id);
      toast('Form Deleted', `Form ID ${activeForm.formId} removed.`);
      await loadForms();
    } catch (err) {
      toast('Delete Failed', err.message || 'Could not delete form.');
    }
  };

  if (loading) {
    return (
      <div className="h-full grid place-items-center bg-app-bg p-6">
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <div className="w-4 h-4 border-2 border-se-primary border-t-transparent rounded-full animate-spin"/>
          Loading forms from database...
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Top Bar with Multi-Form Selector & Actions */}
      <div className="px-6 py-3.5 border-b border-line bg-app-surface flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold text-ink">{title}</h1>
              {activeForm && (
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-se-soft text-se-primary border border-se-gold">
                  ID: {activeForm.formId}
                </span>
              )}
              {activeForm && (
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded uppercase border ${
                  activeForm.status === 'published' ? 'bg-green-50 text-st-ok border-green-200' : 'bg-amber-50 text-st-warm border-amber-200'
                }`}>
                  {activeForm.status}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Version {activeForm?.version || 1} | {activeForm?.submissions || 0} submissions | Median {activeForm?.medianTimeSecs || 38} seconds
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Form Switcher Dropdown */}
          <div className="flex items-center gap-1.5 bg-app-sunken border border-line rounded-md px-2.5 h-8">
            <span className="text-xs font-semibold text-ink-subtle uppercase">Select Form:</span>
            <select
              value={selectedFormId || ''}
              onChange={(e) => {
                const found = formsList.find(f => f._id === e.target.value);
                if (found) selectForm(found);
              }}
              className="bg-transparent text-xs font-semibold text-ink outline-none cursor-pointer">
              {formsList.map(f => (
                <option key={f._id} value={f._id}>
                  {f.formId} - {f.title} ({f.status})
                </option>
              ))}
            </select>
          </div>

          <Button variant="secondary" size="sm" onClick={() => setShowCreateModal(true)}>
            + New Form
          </Button>

          {dirty && <span className="text-xs font-semibold text-st-warm">Unsaved changes</span>}

          <Button variant="secondary" size="sm" disabled={!dirty || saving} onClick={handleSaveDraft}>
            {saving ? 'Saving...' : 'Save draft'}
          </Button>

          <Button size="sm" disabled={saving} onClick={handlePublish}>
            {saving ? 'Publishing...' : 'Publish to Meta'}
          </Button>

          {formsList.length > 1 && (
            <button
              onClick={handleDeleteForm}
              title="Delete Form"
              className="text-xs text-ink-subtle hover:text-st-bad p-1.5 border border-line rounded-md transition-colors">
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Mode / Preview Tab Selector */}
      <div className="px-6 py-2 border-b border-line bg-app-sunken flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('prequal')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeTab === 'prequal'
                ? 'bg-se-primary text-white shadow-xs'
                : 'text-ink-muted hover:text-ink hover:bg-app-surface'
            }`}>
            WhatsApp Prequalification Flow
          </button>
          <button
            onClick={() => setActiveTab('meta_leadgen')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
              activeTab === 'meta_leadgen'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-ink-muted hover:text-ink hover:bg-app-surface'
            }`}>
            Meta Instant Lead Form (Ad Enquiry)
          </button>
        </div>

        <span className="text-[11px] text-ink-subtle hidden sm:inline">
          {activeTab === 'prequal' ? 'Interactive WhatsApp Flow Builder' : 'Instant Form / Webhook Lead Capture View'}
        </span>
      </div>

      {/* Main Builder & Preview Columns */}
      <div className="flex-1 @container grid grid-cols-1 @lg:grid-cols-5 overflow-hidden">
        {/* Editor Column */}
        <div className="@lg:col-span-3 overflow-y-auto p-4 @md:p-6 space-y-4">
          <div className="bg-app-surface border border-line rounded-lg p-4 space-y-3">
            <div>
              <label className="text-xs font-semibold text-ink">Form Title</label>
              <input value={title} onChange={e => { setTitle(e.target.value); setDirty(true); }}
                className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary"/>
            </div>
            <div>
              <label className="text-xs font-semibold text-ink">Description</label>
              <input value={description} onChange={e => { setDescription(e.target.value); setDirty(true); }}
                placeholder="Shown on the welcome screen"
                className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary"/>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
              Questions ({fields.length})
            </p>
            <span className="text-[11px] text-ink-subtle">Drag to reorder - click to edit</span>
          </div>

          {fields.map((f, i) => {
            const isOpen = openKey === f.key;
            return (
              <div key={f.key} className="bg-app-surface border border-line rounded-lg overflow-hidden transition-all">
                <div onClick={() => setOpenKey(isOpen ? null : f.key)}
                  className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-app-sunken">
                  <div className="flex items-center gap-3">
                    <span className="w-5 h-5 rounded-full bg-se-soft text-se-primary text-xs font-semibold grid place-items-center">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{f.label}</p>
                      <p className="text-[11px] text-ink-muted">
                        {TYPE_LABEL[f.type] || f.type}
                        {f.opts?.length ? ` · ${f.opts.length} options` : ''}
                        {f.required ? ' · Required' : ' · Optional'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={(e) => { e.stopPropagation(); removeField(f.key); }}
                      className="text-xs text-ink-subtle hover:text-st-bad px-2 py-1">Delete</button>
                    <span className="text-ink-subtle text-xs">{isOpen ? '▲' : '▼'}</span>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-line p-4 space-y-3 bg-app-sunken/40">
                    <div>
                      <label className="text-xs font-semibold text-ink">Question Label</label>
                      <input value={f.label} onChange={e => updateField(f.key, { label: e.target.value })}
                        className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary bg-app-surface"/>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-ink">Input Type</label>
                        <select value={f.type} onChange={e => updateField(f.key, { type: e.target.value })}
                          className="w-full mt-1 border border-line-strong rounded-md px-3 h-8 text-sm outline-none focus:border-se-primary bg-app-surface">
                          <option value="radio">Radio buttons</option>
                          <option value="dropdown">Dropdown</option>
                          <option value="text">Text input</option>
                          <option value="textarea">Text area</option>
                        </select>
                      </div>
                      <div className="flex items-center pt-5">
                        <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                          <input type="checkbox" checked={!!f.required}
                            onChange={e => updateField(f.key, { required: e.target.checked })}
                            className="rounded accent-se-primary"/>
                          Required question
                        </label>
                      </div>
                    </div>

                    {(f.type === 'radio' || f.type === 'dropdown') && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-semibold text-ink">Options</label>
                          <span className="text-[10px] text-ink-subtle">Max 30 chars per option (WhatsApp rule)</span>
                        </div>
                        <div className="space-y-1.5">
                          {(f.opts || []).map((o, oi) => {
                            const over = o.length > 30;
                            return (
                              <div key={oi} className="flex items-center gap-2">
                                <input value={o} onChange={e => {
                                  const next = [...(f.opts || [])];
                                  next[oi] = e.target.value;
                                  updateField(f.key, { opts: next });
                                }}
                                className={`flex-1 border rounded-md px-3 h-8 text-sm outline-none bg-app-surface ${
                                  over ? 'border-st-bad focus:border-st-bad' : 'border-line-strong focus:border-se-primary'
                                }`}/>
                                <span className={`text-[10px] font-mono w-12 text-right ${over ? 'text-st-bad font-bold' : 'text-ink-subtle'}`}>
                                  {o.length}/30
                                </span>
                                <button onClick={() => {
                                  const next = f.opts.filter((_, idx) => idx !== oi);
                                  updateField(f.key, { opts: next });
                                }} className="text-xs text-ink-subtle hover:text-st-bad px-1">✕</button>
                              </div>
                            );
                          })}
                          <button onClick={() => updateField(f.key, { opts: [...(f.opts || []), `Option ${(f.opts || []).length + 1}`] })}
                            className="text-xs font-semibold text-se-primary hover:underline mt-1">
                            + Add Option
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button onClick={addField} className="w-full border border-dashed border-line-strong rounded-lg py-3 text-sm font-semibold text-ink-muted hover:bg-app-sunken focus-se">
            + Add Field to {activeForm?.formId || 'Form'}
          </button>
        </div>

        {/* Live Preview Column */}
        <div className="@lg:col-span-2 @lg:border-l border-line bg-app-sunken @lg:overflow-y-auto p-4 @md:p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">
              Live Preview ({activeForm?.formId})
            </p>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-se-soft text-se-primary border border-se-gold">
              {activeTab === 'prequal' ? 'WhatsApp Flow Rendering' : 'Meta Instant Form View'}
            </span>
          </div>

          {activeTab === 'prequal' ? (
            /* WhatsApp Flow Preview */
            <>
              <div className="bg-app-surface border border-line rounded-lg overflow-hidden mb-4">
                <div className="bg-se-dark px-3 py-2 flex items-center justify-between">
                  <p className="text-white text-xs font-semibold">Suburb Experts WhatsApp</p>
                  <span className="text-[10px] text-white/70">Flow Preview</span>
                </div>
                <div className="p-3 space-y-2">
                  <div className="bg-app-sunken border border-line rounded-lg px-3 py-2.5 text-xs leading-relaxed text-ink">
                    Hi {"{{name}}"}, thanks for your enquiry. Tap below to fill in details.
                    <div className="mt-2 pt-2 border-t border-line text-center font-semibold text-se-primary cursor-pointer">
                      Start Qualification (30 sec)
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-line">
                  <p className="text-sm font-semibold text-ink">{title}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{description || 'About 30 seconds. Helps us match you.'}</p>
                </div>
                <div className="p-4 space-y-4">
                  {fields.map((f, idx) => (
                    <div key={f.key || idx}>
                      <p className="text-xs font-semibold text-ink mb-1.5">
                        {f.label}{!f.required && <span className="text-ink-subtle font-normal"> (optional)</span>}
                      </p>
                      {f.type === 'radio' && (
                        <div className="space-y-1">
                          {(f.opts || []).map(o => (
                            <div key={o} className="flex items-center gap-2 text-xs text-ink-muted">
                              <span className="w-3.5 h-3.5 rounded-full border border-line-strong shrink-0"/>{o}
                            </div>
                          ))}
                        </div>
                      )}
                      {f.type === 'dropdown' && (
                        <div className="border border-line-strong rounded-md px-2.5 h-8 flex items-center text-xs text-ink-subtle bg-white">
                          {(f.opts && f.opts[0]) || 'Select option'}
                        </div>
                      )}
                      {f.type === 'text' && (
                        <div className="border border-line-strong rounded-md px-2.5 h-8 flex items-center text-xs text-ink-subtle bg-white">
                          {f.hint || 'Type answer here'}
                        </div>
                      )}
                      {f.type === 'textarea' && (
                        <div className="border border-line-strong rounded-md px-2.5 py-2 h-14 text-xs text-ink-subtle bg-white">
                          {f.hint || 'Type response here'}
                        </div>
                      )}
                    </div>
                  ))}

                  <div className="border-t border-line pt-3 space-y-2">
                    <p className="text-[10px] text-ink-muted leading-relaxed">
                      We collect this to match you with the right buyer's agent. Stored securely per APP 5.
                      See our <span className="text-se-primary underline">Privacy Policy</span>.
                    </p>
                    <div className="flex items-start gap-2">
                      <span className="w-3.5 h-3.5 rounded border border-line-strong shrink-0 mt-0.5" />
                      <p className="text-[10px] text-ink leading-relaxed">
                        Yes, send me property updates & market insights. Opt out anytime. (optional)
                      </p>
                    </div>
                  </div>

                  <div className="bg-se-primary text-white text-center text-xs font-semibold rounded-md py-2 cursor-pointer">
                    Submit Prequalification
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Meta Lead Ad Form Preview */
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden shadow-sm">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3 text-white">
                <p className="text-xs uppercase tracking-wider font-semibold opacity-90">Meta Instant Lead Form</p>
                <p className="text-base font-bold mt-0.5">Suburb Experts — Buyer's Agent Enquiry</p>
              </div>
              <div className="p-4 space-y-3.5">
                <p className="text-xs text-ink-muted">
                  Fill in your details below and our Sydney buyer's agent team will get in touch within 15 minutes.
                </p>
                {ENQUIRY_FORM_FIELDS.map(f => (
                  <div key={f.key}>
                    <label className="block text-xs font-semibold text-ink mb-1">
                      {f.label}{!f.required && <span className="text-ink-subtle font-normal"> (optional)</span>}
                    </label>
                    {f.type === 'dropdown' ? (
                      <div className="border border-line-strong rounded-md px-3 h-9 flex items-center text-xs text-ink-subtle bg-app-sunken">
                        {f.opts[0] || 'Select value'}
                      </div>
                    ) : f.type === 'radio' ? (
                      <div className="space-y-1 pt-1">
                        {f.opts.map(o => (
                          <div key={o} className="flex items-center gap-2 text-xs text-ink-muted">
                            <span className="w-3.5 h-3.5 rounded-full border border-line-strong shrink-0" />{o}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="border border-line-strong rounded-md px-3 h-9 flex items-center text-xs text-ink-subtle bg-app-sunken">
                        {f.hint || 'User response pre-filled by Meta'}
                      </div>
                    )}
                  </div>
                ))}

                <div className="border-t border-line pt-3 space-y-2">
                  <p className="text-[10px] text-ink-muted leading-relaxed">
                    By clicking Submit, you agree to send your info to Suburb Experts who agrees to use it according to their privacy policy. Facebook will also use it subject to Data Policy.
                  </p>
                </div>

                <div className="bg-blue-600 hover:bg-blue-700 text-white text-center text-xs font-semibold rounded-md py-2.5 cursor-pointer transition-colors shadow-xs">
                  Submit Enquiry
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 bg-app-surface border border-line rounded-lg p-3.5">
            <p className="text-xs font-semibold text-ink">Two separate Meta integrations</p>
            <p className="text-[11px] text-ink-muted mt-1.5 leading-relaxed">
              <strong>1. Meta Enquiry Form:</strong> Captures top-of-funnel ad clicks from Facebook & Instagram via Meta Webhooks (`field: leadgen`).<br/>
              <strong>2. Prequalification Form:</strong> Engages leads over WhatsApp Flow (`nfm_reply`), calculating lead score and buyer persona.
            </p>
          </div>
        </div>
      </div>

      {/* Modal for Creating New Form */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4">
          <div className="bg-app-surface border border-line rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div>
              <h3 className="text-lg font-semibold text-ink">Create New Form</h3>
              <p className="text-xs text-ink-muted mt-1">
                A new unique Form ID (e.g. FORM_QUAL_02) will be assigned in the database.
              </p>
            </div>
            <form onSubmit={handleCreateForm} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-ink">Form Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  placeholder="e.g. Mortgage Qualification Form"
                  className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
              </div>
              <div>
                <label className="text-xs font-semibold text-ink">Description</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={e => setNewDesc(e.target.value)}
                  placeholder="Optional brief description"
                  className="w-full mt-1 border border-line-strong rounded-md px-3 h-9 text-sm outline-none focus:border-se-primary"/>
              </div>
              <div>
                <label className="flex items-center gap-2 text-xs text-ink cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={useTemplate}
                    onChange={e => setUseTemplate(e.target.checked)}
                    className="accent-se-primary"/>
                  Copy default qualification questions template
                </label>
                <p className="text-[11px] text-ink-subtle mt-0.5 ml-5">
                  Leave unchecked to start with a completely fresh, blank form.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" size="sm" type="button" onClick={() => setShowCreateModal(false)}>
                  Cancel
                </Button>
                <Button size="sm" type="submit" disabled={saving || !newTitle.trim()}>
                  {saving ? 'Creating...' : 'Create Form'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export { FormAdmin };
