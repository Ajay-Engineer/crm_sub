import React, { useState } from 'react';
import { AGENTS, NOT_WIRED, useToast } from '../data/seed.js';
import { Avatar, Badge } from '../components/ui.jsx';
import { PAGES, effectivePerms } from '../lib/permissions.js';
import { api } from '../lib/api.js';


/* Access control */
function AccessControl({ groups, setGroups, userGroups, setUserGroups, agents, onUserCreated }) {
  const toast = useToast();
  const [tab, setTab] = useState('groups');
  const [selG, setSelG] = useState('g2');
  const [addingGroup, setAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');

  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserGroups, setNewUserGroups] = useState([]);
  const [showUserPassword, setShowUserPassword] = useState(false);
  const [addUserBusy, setAddUserBusy] = useState(false);
  const [addUserErr, setAddUserErr] = useState(null);

  const g = groups.find(x => (x.id || x.key) === selG) || groups[0];
  const people = (agents && agents.length) ? agents : AGENTS;

  const handleCreateUser = async (e) => {
    if (e) e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || !newUserPassword.trim()) {
      setAddUserErr('Please fill in name, email and password.');
      return;
    }
    setAddUserBusy(true);
    setAddUserErr(null);
    try {
      const created = await api.addUser({
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword.trim(),
        groups: newUserGroups
      });
      const uid = created.id || created._id;
      setUserGroups(ug => ({ ...ug, [uid]: newUserGroups }));
      if (onUserCreated) onUserCreated(created);
      toast('User created', `Created user account for ${created.name} (${created.email}).`);
      setShowAddUser(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserGroups([]);
    } catch (err) {
      setAddUserErr(err.message || 'Failed to create user account.');
    } finally {
      setAddUserBusy(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) { toast('Error', 'Please enter a group name.'); return; }
    try {
      const created = await api.createGroup({ name: newGroupName.trim(), desc: newGroupDesc.trim() || 'Custom group' });
      setGroups(gs => [...gs, created]);
      setSelG(created.id || created.key);
      toast('Group created', `Created ${created.name} group successfully.`);
    } catch {
      const newId = `g${groups.length + 1}`;
      const fallback = { id: newId, key: newId, name: newGroupName.trim(), desc: newGroupDesc.trim() || 'Custom group', perms: {} };
      setGroups(gs => [...gs, fallback]);
      setSelG(newId);
      toast('Group created', `Created ${fallback.name} group.`);
    } finally {
      setAddingGroup(false);
      setNewGroupName('');
      setNewGroupDesc('');
    }
  };

  const handleDeleteGroup = async (targetGroup) => {
    const gKey = targetGroup.id || targetGroup.key;
    if (targetGroup.system || gKey === 'g1') {
      toast('Cannot delete system group', 'The Administrators group cannot be deleted.');
      return;
    }
    if (!confirm(`Are you sure you want to delete the "${targetGroup.name}" group?`)) return;

    try {
      await api.deleteGroup(gKey);
    } catch {
      // Client fallback if offline
    }

    setGroups(gs => gs.filter(x => (x.id || x.key) !== gKey));
    setSelG('g1');
    toast('Group deleted', `Deleted ${targetGroup.name} group.`);
  };

  const cyclePerm = pageKey => {
    if (!g) return;
    if (g.system) { toast('Administrators cannot be restricted',
      'This is deliberate. If every group could be locked down you could remove your own access and nobody could get it back.'); return; }
    const rawPerms = g.perms instanceof Map ? Object.fromEntries(g.perms) : (g.perms || {});
    const cur = rawPerms[pageKey] || null;
    const next = cur===null ? 'view' : cur==='view' ? 'edit' : null;
    const gId = g.id || g.key;
    setGroups(gs=>gs.map(x=>{
      const xId = x.id || x.key;
      if (xId !== gId) return x;
      const p = {...(x.perms instanceof Map ? Object.fromEntries(x.perms) : (x.perms || {}))};
      if (next===null) delete p[pageKey]; else p[pageKey]=next;
      api.updateGroup(gId, { perms: p }).catch(() => {});
      return {...x, perms:p};
    }));
  };

  const toggleMember = (uid, targetGId) => {
    const gId = targetGId || (g ? (g.id || g.key) : null);
    if (!gId) return;
    setUserGroups(ug => {
      const cur = ug[uid] || [];
      const has = cur.includes(gId);
      if (has && gId === 'g1') {
        const admins = Object.entries(ug).filter(([k, v]) => v.includes('g1')).length;
        if (admins <= 1) {
          toast('Cannot remove the last administrator',
            'At least one person must keep full access or nobody can manage the system.');
          return ug;
        }
      }
      const nextGroups = has ? cur.filter(x => x !== gId) : [...cur, gId];
      api.updateUser(uid, { groups: nextGroups }).catch(() => {});
      return { ...ug, [uid]: nextGroups };
    });
  };

  const PermCell = ({ pageKey }) => {
    if (!g) return null;
    const rawPerms = g.perms instanceof Map ? Object.fromEntries(g.perms) : (g.perms || {});
    const v = g.perms==='ALL' ? 'edit' : (rawPerms[pageKey]||null);
    const map = {
      edit: { t:'Edit',    c:'bg-se-primary text-white border-se-primary' },
      view: { t:'View',    c:'bg-se-soft text-se-primary border-se-gold' },
      null: { t:'No access',c:'bg-app-sunken text-ink-subtle border-line' }
    }[String(v)];
    return (
      <button onClick={()=>cyclePerm(pageKey)} disabled={g.system}
        className={`px-2.5 h-7 rounded border text-[11px] font-semibold w-24 transition-colors focus-se
          ${map.c} ${g.system?'cursor-not-allowed opacity-70':'hover:opacity-80'}`}>
        {map.t}
      </button>
    );
  };

  return (
    <div className="h-full flex flex-col">
      <div className="px-4 @md:px-6 py-3.5 border-b border-line bg-app-surface flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-lg font-semibold text-ink">Access control</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Pages are assigned to groups, groups are assigned to people. Deny by default.
          </p>
          <div className="flex gap-1 mt-3">
            {[['groups','Groups and pages'],['users','People and groups'],['effective','Effective access']].map(([k,l])=>(
              <button key={k} onClick={()=>setTab(k)}
                className={`px-3 h-7 rounded text-xs font-semibold transition-colors focus-se
                  ${tab===k?'bg-se-primary text-white':'text-ink-muted hover:bg-app-sunken'}`}>{l}</button>
            ))}
          </div>
        </div>

        <button onClick={() => setShowAddUser(true)}
          className="h-8 px-3 rounded bg-se-primary text-white text-xs font-semibold hover:bg-se-dark focus-se flex items-center gap-1.5 shadow-sm">
          <span>+</span> Create user
        </button>
      </div>

      <div className="flex-1 overflow-hidden">
        {tab==='groups' && (
          <div className="h-full grid grid-cols-1 @lg:grid-cols-4">
            <div className="border-r border-line overflow-y-auto p-3 space-y-1.5">
              {groups.map((x, idx)=>{
                const xId = x.id || x.key || `g-${idx}`;
                const permsCount = x.perms === 'ALL' ? 'all pages' : Object.keys(x.perms instanceof Map ? Object.fromEntries(x.perms) : (x.perms || {})).length + ' pages';
                const active = (g && (g.id || g.key) === xId) || selG === xId;
                return (
                  <button key={xId} onClick={()=>setSelG(xId)}
                    className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors focus-se
                      ${active?'bg-se-soft border-se-gold':'border-transparent hover:bg-app-sunken'}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{x.name}</span>
                      {x.system && <Badge tone="brand">System</Badge>}
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      {Object.entries(userGroups).filter(([k,v])=>v.includes(xId)).length} people
                      {' | '}{permsCount}
                    </p>
                  </button>
                );
              })}
              <button onClick={() => setAddingGroup(true)}
                className="w-full border border-dashed border-line-strong rounded-md py-2 text-xs font-semibold text-ink-muted hover:bg-app-sunken focus-se">
                + Add group
              </button>
            </div>

            <div className="@lg:col-span-3 overflow-y-auto p-4 @md:p-6">
              {g ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-ink">{g.name}</h2>
                      <p className="text-xs text-ink-muted mt-0.5">{g.desc}</p>
                    </div>
                    {!g.system && (g.id || g.key) !== 'g1' && (
                      <button onClick={() => handleDeleteGroup(g)}
                        className="px-3 h-7 rounded text-xs font-semibold text-red-600 bg-red-50 border border-red-200 hover:bg-red-100 transition-colors focus-se">
                        Delete group
                      </button>
                    )}
                  </div>
                  {g.system && (
                    <div className="mt-3 bg-se-soft border border-se-gold rounded-md px-3 py-2">
                      <p className="text-xs text-ink leading-relaxed">
                        This group always has every page. It cannot be edited, which is deliberate:
                        a system where all groups can be restricted is a system you can lock yourself out of.
                      </p>
                    </div>
                  )}

                  <table className="w-full mt-5 text-sm">
                    <thead className="border-b border-line">
                      <tr>
                        <th className="text-left pb-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Page</th>
                        <th className="text-left pb-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide w-32">Access</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {PAGES.map(p=>(
                        <tr key={p.key}>
                          <td className="py-2.5">
                            <p className="font-medium text-ink">{p.label}</p>
                            <p className="text-[11px] text-ink-muted">{p.desc}</p>
                          </td>
                          <td className="py-2.5"><PermCell pageKey={p.key}/></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!g.system && (
                    <p className="text-[11px] text-ink-muted mt-3">
                      Click a cell to cycle: No access, View, Edit. Edit includes view.
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-ink-muted">No group selected.</p>
              )}
            </div>
          </div>
        )}

        {tab==='users' && (
          <div className="p-6 max-w-4xl">
            <div className="bg-app-surface border border-line rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>
                    <th className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide">Person</th>
                    {groups.map((x, idx)=>{
                      const xId = x.id || x.key || `g-${idx}`;
                      return (
                        <th key={xId} className="px-3 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide text-center">
                          {x.name}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {people.map((a, aIdx)=>{
                    const aId = a.id || a._id || `a-${aIdx}`;
                    const uGrps = userGroups[aId] || a.groups || [];
                    const isAdm = uGrps.includes('g1');
                    const hasRole = uGrps.length > 0;
                    return (
                      <tr key={aId} className="hover:bg-app-sunken">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Avatar name={a.name} size="sm"/>
                            <div>
                              <p className="font-medium text-ink">{a.name}</p>
                              <p className={`text-[11px] ${isAdm ? 'text-se-primary font-semibold' : hasRole ? 'text-ink-subtle' : 'text-amber-600 font-medium'}`}>
                                {isAdm ? 'Administrator' : hasRole ? 'Standard user' : 'Dashboard only (No role assigned)'}
                              </p>
                            </div>
                          </div>
                        </td>
                        {groups.map((x, idx)=>{
                          const xId = x.id || x.key || `g-${idx}`;
                          return (
                            <td key={xId} className="px-3 py-2.5 text-center">
                              <input type="checkbox" className="accent-se-primary"
                                checked={uGrps.includes(xId)}
                                onChange={()=>{ setSelG(xId); toggleMember(aId, xId); }}
                                aria-label={a.name+' in '+x.name}/>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-ink-muted mt-3 leading-relaxed">
              A person can be in several groups. Their access is the union of all of them, and the
              most permissive wins. Assigning a group instantly unlocks those pages for the user.
            </p>
          </div>
        )}

        {tab==='effective' && (
          <div className="p-6 max-w-5xl">
            <p className="text-sm text-ink mb-1 font-semibold">What each person can actually reach</p>
            <p className="text-xs text-ink-muted mb-4">
              Resolved from all their groups. This is the view to check before you tell someone their access is fixed.
            </p>
            <div className="bg-app-surface border border-line rounded-lg overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-app-sunken border-b border-line">
                  <tr>
                    <th className="text-left px-4 py-2 text-[11px] font-semibold text-ink-subtle uppercase tracking-wide sticky left-0 bg-app-sunken">Person</th>
                    {PAGES.map(p=>(
                      <th key={p.key} className="px-2 py-2 text-[10px] font-semibold text-ink-subtle text-center whitespace-nowrap">{p.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {people.map((a, aIdx)=>{
                    const aId = a.id || a._id || `a-${aIdx}`;
                    const eff = effectivePerms(aId, groups, userGroups);
                    return (
                      <tr key={aId}>
                        <td className="px-4 py-2.5 font-medium text-ink whitespace-nowrap sticky left-0 bg-app-surface">{a.name}</td>
                        {PAGES.map(p=>{
                          const v = eff[p.key];
                          return (
                            <td key={p.key} className="px-2 py-2.5 text-center">
                              <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold
                                ${v==='edit'?'bg-se-primary text-white':v==='view'?'bg-se-soft text-se-primary':'text-ink-subtle'}`}>
                                {v==='edit'?'Edit':v==='view'?'View':'-'}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {addingGroup && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-app-surface border border-line rounded-lg shadow-xl max-w-md w-full p-5 space-y-4">
            <h3 className="text-base font-semibold text-ink">Create new group</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1">Group name</label>
                <input type="text" value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                  placeholder="e.g. Operations, Finance, Junior Agents"
                  className="w-full h-9 px-3 border border-line rounded text-xs bg-white focus:outline-none focus:border-se-primary" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-muted mb-1">Description (optional)</label>
                <input type="text" value={newGroupDesc} onChange={e => setNewGroupDesc(e.target.value)}
                  placeholder="Short summary of this group's role"
                  className="w-full h-9 px-3 border border-line rounded text-xs bg-white focus:outline-none focus:border-se-primary" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setAddingGroup(false)}
                className="px-3 h-8 rounded text-xs font-semibold border border-line hover:bg-app-sunken">
                Cancel
              </button>
              <button onClick={handleCreateGroup}
                className="px-4 h-8 rounded text-xs font-semibold bg-se-primary text-white hover:bg-se-dark">
                Create Group
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddUser && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-app-surface border border-line rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h3 className="text-base font-semibold text-ink">Create new user account</h3>
                <p className="text-xs text-ink-muted">Add a team member and assign their group permissions</p>
              </div>
              <button onClick={() => setShowAddUser(false)} className="text-ink-muted hover:text-ink text-sm font-semibold">✕</button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-ink">Full name</label>
                <input className="w-full h-9 px-3 mt-1 rounded border border-line-strong bg-app-bg text-xs text-ink focus-se"
                  placeholder="e.g. Gopika Sharma" value={newUserName} required
                  onChange={e => setNewUserName(e.target.value)} />
              </div>

              <div>
                <label className="text-xs font-semibold text-ink">Email address</label>
                <input type="email" className="w-full h-9 px-3 mt-1 rounded border border-line-strong bg-app-bg text-xs text-ink focus-se"
                  placeholder="e.g. gopika@company.com" value={newUserEmail} required
                  onChange={e => setNewUserEmail(e.target.value)} />
              </div>

              <div>
                <label className="text-xs font-semibold text-ink">Password</label>
                <div className="relative mt-1">
                  <input type={showUserPassword ? 'text' : 'password'}
                    className="w-full h-9 px-3 pr-12 rounded border border-line-strong bg-app-bg text-xs text-ink focus-se"
                    placeholder="At least 6 characters" value={newUserPassword} required minLength={6}
                    onChange={e => setNewUserPassword(e.target.value)} />
                  <button type="button" onClick={() => setShowUserPassword(s => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-semibold text-se-primary hover:underline px-1 py-0.5">
                    {showUserPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-ink">Assign Groups / Roles</label>
                <div className="mt-1.5 space-y-1.5 max-h-36 overflow-y-auto p-2 border border-line rounded bg-app-bg">
                  {groups.map(gItem => {
                    const gKey = gItem.id || gItem.key;
                    const isChecked = newUserGroups.includes(gKey);
                    return (
                      <label key={gKey} className="flex items-center gap-2 text-xs text-ink cursor-pointer hover:bg-app-sunken p-1 rounded">
                        <input type="checkbox" checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) setNewUserGroups(prev => [...prev, gKey]);
                            else setNewUserGroups(prev => prev.filter(x => x !== gKey));
                          }}
                          className="rounded border-line-strong text-se-primary focus-se" />
                        <span className="font-semibold">{gItem.name}</span>
                        {gItem.system && <span className="text-[10px] bg-se-soft text-se-primary px-1.5 py-0.5 rounded">System</span>}
                      </label>
                    );
                  })}
                </div>
              </div>

              {addUserErr && (
                <p className="text-xs text-st-bad font-semibold bg-red-50 border border-red-200 rounded p-2">{addUserErr}</p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <button type="button" onClick={() => setShowAddUser(false)}
                  className="px-3 h-8 rounded border border-line-strong text-xs font-semibold text-ink hover:bg-app-sunken">
                  Cancel
                </button>
                <button type="submit" disabled={addUserBusy || !newUserName || !newUserEmail || !newUserPassword}
                  className="px-4 h-8 rounded bg-se-primary text-white text-xs font-semibold hover:bg-se-hover disabled:opacity-50">
                  {addUserBusy ? 'Creating...' : 'Create user account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* Audit trail */

export { AccessControl };
