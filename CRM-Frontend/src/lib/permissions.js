

/* Pages, groups and permissions */
const PAGES = [
  { key:'dashboard', label:'Dashboard', desc:'Overview and daily priorities' },
  { key:'myday',     label:'My day',    desc:'Tasks due today and overdue' },
  { key:'inbox',     label:'Inbox',     desc:'All conversations, reply to leads' },
  { key:'pipeline',  label:'Pipeline',  desc:'Kanban across the 10-step journey' },
  { key:'contacts',  label:'Contacts',  desc:'Full contact table, budget and finance data' },
  { key:'duplicates',label:'Duplicates',desc:'Review and merge possible duplicate records' },
  { key:'revenue',   label:'Revenue',   desc:'The 6 Ways revenue levers' },
  { key:'reports',   label:'Reports',   desc:'Performance and ad spend' },
  { key:'builder',   label:'Report builder', desc:'Build and save your own reports' },
  { key:'bot',       label:'Form admin',desc:'Edit and publish the qualification form' },
  { key:'templates', label:'Templates', desc:'WhatsApp message templates' },
  { key:'privacy',   label:'Privacy',   desc:'Consent, requests, retention, breaches' },
  { key:'audit',     label:'Audit trail',desc:'Who did what, system wide' },
  { key:'access',    label:'Access control', desc:'Groups, pages and user assignment' },
  { key:'import',    label:'Import',    desc:'Bring existing contacts in from CSV' },
  { key:'settings',  label:'Settings',  desc:'Assignment, hours, notifications' },
  { key:'backups',   label:'Backups',   desc:'Daily backup, when it last ran and whether it verified' }
];

/* 'edit' implies view. null means no access. Deny by default. */


/* 'edit' implies view. null means no access. Deny by default. */
const GROUPS = [
  { id:'g1', name:'Administrators', system:true,
    desc:'Full access. Cannot be restricted, which prevents lockout.',
    perms:'ALL' },
  { id:'g2', name:'Buyers agents', system:false,
    desc:'Day to day lead work. No admin tooling.',
    perms:{ dashboard:'view', myday:'edit', inbox:'edit', pipeline:'edit', contacts:'edit',
            duplicates:'edit', reports:'view', builder:'view' } },
  { id:'g3', name:'Marketing', system:false,
    desc:'Campaign and content work. No access to client conversations.',
    perms:{ dashboard:'view', myday:'edit', revenue:'view', reports:'edit', builder:'edit', templates:'edit', bot:'edit' } },
  { id:'g5', name:'Manager reports', system:false,
    desc:'Revenue oversight. Aggregate performance without individual client data.',
    perms:{ dashboard:'view', myday:'view', revenue:'edit', reports:'view', builder:'edit', pipeline:'view' } },
  { id:'g4', name:'Compliance', system:false,
    desc:'Privacy and audit oversight. Read-only on contact data.',
    perms:{ dashboard:'view', myday:'view', contacts:'view', privacy:'edit', audit:'view' } }
];


const USER_GROUPS = { a1:['g1','g2'], a2:['g2','g5'], a3:['g2','g3'], a4:['g2','g4'] };


function effectivePerms(userId, groups, userGroups) {
  const mine = (userGroups[userId]||[]).map(gid=>groups.find(g=>(g.id||g.key)===gid)).filter(Boolean);
  if (mine.some(g=>g.perms==='ALL')) {
    return PAGES.reduce((a,p)=>{ a[p.key]='edit'; return a; },{});
  }
  const out = {};
  for (const g of mine) {
    const rawPerms = g.perms instanceof Map ? Object.fromEntries(g.perms) : (g.perms || {});
    for (const [k,v] of Object.entries(rawPerms)) {
      if (out[k]==='edit') continue;
      out[k] = v;
    }
  }
  if (Object.keys(out).length === 0) {
    out.dashboard = 'view';
  }
  return out;
}

/* Change log: field level before and after, per record */

export { PAGES, GROUPS, USER_GROUPS, effectivePerms };
