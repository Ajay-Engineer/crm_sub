import React from 'react';


/* Mock Data */
const NOW = Date.now();

const mins = m => m * 60000;

const hrs  = h => h * 3600000;


const AGENTS = [
  { id:'a1', name:'Sarah Mitchell', initials:'SM', away:false },
  { id:'a2', name:'James Chen',     initials:'JC', away:false },
  { id:'a3', name:'Priya Sharma',   initials:'PS', away:true  },
  { id:'a4', name:'Tom Wallace',    initials:'TW', away:false }
];

const ME = AGENTS[0];


const STAGES = [
  { key:'new',        label:'New enquiry',    stale:1  },
  { key:'qualified',  label:'Qualified',      stale:2  },
  { key:'booked',     label:'Session booked', stale:7  },
  { key:'brief',      label:'Buyer brief',    stale:5  },
  { key:'agreement',  label:'Agreement signed',stale:7 },
  { key:'searching',  label:'Searching',      stale:30 },
  { key:'negotiating',label:'Negotiating',    stale:14 },
  { key:'exchanged',  label:'Exchanged',      stale:45 },
  { key:'settled',    label:'Settled',        stale:99 },
  { key:'portfolio',  label:'Portfolio client',stale:190 },
  { key:'lost',       label:'Lost / Nurture', stale:99 }
];


const CH = {
  whatsapp:  { label:'WhatsApp',  short:'WA', bg:'#DCF2E4', fg:'#15803D' },
  messenger: { label:'Messenger', short:'MS', bg:'#E3ECFB', fg:'#1D4ED8' },
  instagram: { label:'Instagram', short:'IG', bg:'#FBE6EF', fg:'#A21A62' },
  web:       { label:'Web chat',  short:'WB', bg:'#F0EDE7', fg:'#8F714A' },
  email:     { label:'Email',     short:'EM', bg:'#EDEBF5', fg:'#4C4499' }
};


const CONVOS = [
  { id:'c1', name:'Rebecca Nguyen', phone:'+61 412 883 907', channel:'whatsapp',
    persona:'First-Home Buyer', score:85, stage:'qualified', agent:'a1', unread:2,
    expires: NOW + mins(47), suburb:'Blacktown, NSW', budget:'$600K-$750K',
    timeline:'Next 4-8 weeks', finance:'Pre-approved', source:'Website widget',
    campaign:'FHB Retargeting Jul', last:"Yes that works. Is Thursday arvo ok?",
    msgs:[
      { d:'in',  t:"Hi, I saw your site. Looking to buy my first place around Blacktown", at: NOW - hrs(23) },
      { d:'out', t:"Hi Rebecca, thanks for your enquiry about Blacktown. To match you with the right buyer's agent, could you fill in a few quick details? It takes about 30 seconds.",
        at: NOW - hrs(23) + mins(1), tpl:true, status:'read', flowCta:'Start (30 seconds)' },
      { d:'sys', t:"Form opened by Rebecca", at: NOW - hrs(22) - mins(50) },
      { d:'in',  form:true, at: NOW - hrs(22) - mins(48), formSecs:41, answers:[
          ['Looking to do','Buying my first home'],
          ['Budget','$500K-$750K'],
          ['Area','Blacktown, Mount Druitt, maybe Rooty Hill'],
          ['Timeline','Next 4-8 weeks'],
          ['Finance','Pre-approved'],
          ['Anything else',"First home, a bit nervous about the process"]
        ]},
      { d:'sys', t:"Form complete in 41s | Scored 85 (Hot) | First-Home Buyer | Assigned to Sarah Mitchell", at: NOW - hrs(22) - mins(48) },
      { d:'out', t:"That's brilliant Rebecca. Pre-approval puts you in a strong position. I'd like to book your free 60-minute strategy session. No obligation, no sales pitch. Would Thursday or Friday suit?", at: NOW - hrs(3), status:'read' },
      { d:'in',  t:"Yes that works. Is Thursday arvo ok?", at: NOW - mins(12) }
    ]},

  { id:'c2', name:'Michael O\'Brien', phone:'+61 438 220 156', channel:'whatsapp',
    persona:'Investor', score:75, stage:'booked', agent:'a2', unread:0,
    expires: NOW + hrs(3) + mins(12), suburb:'Logan, QLD', budget:'$500K-$750K',
    timeline:'3-6 months', finance:'Pre-approved', source:'Lead Ad',
    campaign:'Investor Yield QLD', last:"Sounds good, send through the details",
    msgs:[
      { d:'in',  t:"Interested in the investor report", at: NOW - hrs(30) },
      { d:'sys', t:"Form complete in 38s | Scored 75 (Hot) | Investor | Assigned to James Chen", at: NOW - hrs(29) },
      { d:'out', t:"Hi Michael, James here. Logan's a solid pick for yield right now, median gross around 5.2% in the pockets we're watching. Happy to walk you through the data on a strategy session.", at: NOW - hrs(6), status:'read' },
      { d:'in',  t:"Sounds good, send through the details", at: NOW - hrs(5) }
    ]},

  { id:'c3', name:'Aisha Rahman', phone:'Not set', channel:'web',
    persona:'Not yet known', score:null, stage:'new', agent:null, unread:1,
    expires:null, suburb:'Not set', budget:'Not set', timeline:'Not set', finance:'Not set',
    source:'Website widget', campaign:'Organic', formPending:true, formOpened:true,
    last:"Form opened, not submitted yet",
    msgs:[
      { d:'in',  t:"hi there", at: NOW - mins(14) },
      { d:'out', t:"Hi, thanks for getting in touch. To match you with the right buyer's agent, could you fill in a few quick details? It takes about 30 seconds.",
        at: NOW - mins(14), tpl:true, status:'delivered', flowCta:'Start (30 seconds)' },
      { d:'sys', t:"Form opened 11 minutes ago, not submitted yet", at: NOW - mins(11) }
    ]},

  { id:'c4', name:'David Thompson', phone:'+61 401 774 302', channel:'whatsapp',
    persona:'Upsizer / Downsizer', score:50, stage:'brief', agent:'a1', unread:0,
    expires: NOW - hrs(6), suburb:'Wollongong, NSW', budget:'$1M-$1.5M',
    timeline:'3-6 months', finance:'In progress', source:'Website widget',
    campaign:'Organic', last:"Thanks, I'll have a think and come back to you",
    msgs:[
      { d:'in',  t:"We're outgrowing our place in Corrimal", at: NOW - hrs(52) },
      { d:'sys', t:"Form complete in 1m 04s | Scored 50 (Warm) | Upsizer | Assigned to Sarah Mitchell", at: NOW - hrs(51) },
      { d:'out', t:"Completely understand David. The tricky part with upsizing is usually the timing between selling and buying. That's exactly what we map out in the buyer brief.", at: NOW - hrs(34), status:'read' },
      { d:'in',  t:"Thanks, I'll have a think and come back to you", at: NOW - hrs(30) }
    ]},

  { id:'c5', name:'Sophie Laurent', phone:'+61 466 190 845', channel:'instagram',
    persona:'Expat / Interstate', score:45, stage:'qualified', agent:'a4', unread:1,
    expires: NOW + hrs(18), suburb:'Brisbane, QLD', budget:'$750K-$1M',
    timeline:'6-12 months', finance:'Not started', source:'Instagram DM',
    campaign:'Organic', last:"I'm in Singapore until March so can't inspect myself",
    msgs:[
      { d:'in',  t:"Do you help people buying from overseas?", at: NOW - hrs(9) },
      { d:'sys', t:"Form complete in 52s | Scored 45 (Warm) | Expat | Assigned to Tom Wallace", at: NOW - hrs(8) },
      { d:'in',  t:"I'm in Singapore until March so can't inspect myself", at: NOW - hrs(2) }
    ]},

  { id:'c6', name:'Emma Wilson', phone:'+61 423 556 118', channel:'messenger',
    persona:'Busy Professional', score:70, stage:'agreement', agent:'a2', unread:0,
    expires: NOW + hrs(8), suburb:'Inner West, NSW', budget:'$1.5M+',
    timeline:'Next 4-8 weeks', finance:'Pre-approved', source:'Facebook',
    campaign:'Professional Sydney', last:"Signed and sent back just now",
    msgs:[
      { d:'in',  t:"I have zero time to do this myself", at: NOW - hrs(80) },
      { d:'sys', t:"Form complete in 29s | Scored 70 (Hot) | Busy Professional | Assigned to James Chen", at: NOW - hrs(79) },
      { d:'out', t:"That's exactly who we're built for Emma. You approve the shortlist, we handle inspections, due diligence and negotiation. $15,000 flat fee.", at: NOW - hrs(50), status:'read' },
      { d:'in',  t:"Signed and sent back just now", at: NOW - hrs(4) }
    ]},

  { id:'c7', name:'Raj Patel', phone:'+61 470 338 921', channel:'whatsapp',
    persona:'SMSF Investor', score:25, stage:'lost', agent:'a4', unread:0,
    expires: NOW - hrs(40), suburb:'Adelaide, SA', budget:'Not sure yet',
    timeline:'Just researching', finance:'Not started', source:'Website widget',
    campaign:'Organic', last:"Just researching for now, cheers",
    msgs:[
      { d:'in',  t:"Can you buy through an SMSF?", at: NOW - hrs(70) },
      { d:'sys', t:"Form complete in 33s | Scored 25 (Cold) | SMSF | Nurture track", at: NOW - hrs(69) },
      { d:'in',  t:"Just researching for now, cheers", at: NOW - hrs(66) }
    ]},

  { id:'c15', name:'Angela Ferrari', phone:'angela.ferrari@outlook.com', channel:'email',
    persona:'Investor', score:62, stage:'brief', agent:'a2', unread:1,
    expires:null, suburb:'Newcastle, NSW', budget:'$750K to $1M',
    timeline:'3-6 months', finance:'Pre-approved', source:'Referral',
    campaign:'Referral from Hannah Reid', last:'Attached is the signed buyer brief',
    msgs:[
      { d:'in',  t:"Hi, Hannah Reid suggested I get in touch. Looking at Newcastle for an investment.", at: NOW - hrs(96) },
      { d:'sys', t:"Form complete in 47s | Scored 62 (Warm) | Investor | Assigned to James Chen", at: NOW - hrs(95) },
      { d:'out', t:"Great to hear from you Angela. Hannah is a client of ours. I have attached the buyer brief template, have a read and we can go through it on a call.", at: NOW - hrs(70), status:'read' },
      { d:'in',  t:"Attached is the signed buyer brief", at: NOW - hrs(2) }
    ]},

  { id:'c8', name:'Chris Baker', phone:'+61 405 662 730', channel:'whatsapp',
    persona:'Not yet known', score:15, stage:'new', agent:null, unread:1,
    expires: NOW + hrs(22), suburb:'Not set', budget:'Not sure yet',
    timeline:'Just researching', finance:'Not started', source:'Website widget',
    campaign:'Organic', last:"how much do you charge",
    msgs:[
      { d:'in',  t:"how much do you charge", at: NOW - hrs(2) }
    ]}
];


const EXTRA_LEADS = [
  { id:'c9',  name:'Nina Kowalski', persona:'Investor',            score:60, stage:'searching',   agent:'a1', suburb:'Geelong, VIC',   budget:'$750K-$1M',  channel:'whatsapp', days:12 },
  { id:'c10', name:'Ben Harding',   persona:'First-Home Buyer',    score:55, stage:'searching',   agent:'a2', suburb:'Ipswich, QLD',   budget:'$500K-$750K',channel:'web',      days:21 },
  { id:'c11', name:'Grace Liu',     persona:'Busy Professional',   score:80, stage:'negotiating', agent:'a1', suburb:'Chatswood, NSW', budget:'$1.5M+',     channel:'whatsapp', days:6  },
  { id:'c12', name:'Peter Nowak',   persona:'Upsizer / Downsizer', score:65, stage:'exchanged',   agent:'a4', suburb:'Bendigo, VIC',   budget:'$750K-$1M',  channel:'whatsapp', days:18 },
  { id:'c13', name:'Hannah Reid',   persona:'Investor',            score:70, stage:'settled',     agent:'a2', suburb:'Townsville, QLD',budget:'$500K-$750K',channel:'messenger',days:3  },
  { id:'c14', name:'Omar Haddad',   persona:'SMSF Investor',       score:40, stage:'booked',      agent:'a4', suburb:'Perth, WA',      budget:'$500K-$750K',channel:'whatsapp', days:9  }
];


const TEMPLATES = [
  { name:'welcome_qualification_form', cat:'Utility', status:'Approved', used:142, lastUsed:'12 minutes ago', flow:true,
    body:'Hi {{1}}, thanks for getting in touch with Suburb Experts. Tap below to tell us what you are after. It takes about 30 seconds.' },
  { name:'session_booking_reminder',   cat:'Utility', status:'Approved', used:63,  lastUsed:'3 hours ago',
    body:'Hi {{1}}, a reminder about your strategy session on {{2}}. Reply here if you need to change it.' },
  { name:'inspection_update',          cat:'Utility', status:'Approved', used:38,  lastUsed:'Yesterday',
    body:'Hi {{1}}, we inspected {{2}} today. The notes are on the way through.' },
  { name:'monthly_market_update',      cat:'Marketing', status:'Approved', used:29, lastUsed:'2 days ago',
    body:'Hi {{1}}, here is this month\'s market update for {{2}}. Reply STOP to unsubscribe.' },
  { name:'qualification_form_invite', cat:'Utility', status:'Approved', used:142, lastUsed:'12 minutes ago', flow:true,
    body:'Hi {{1}}, thanks for your enquiry about {{2}}. To match you with the right buyer\'s agent, could you fill in a few quick details? It takes about 30 seconds.' },
  { name:'strategy_session_invite', cat:'Utility',   status:'Approved', used:63, lastUsed:'3 hours ago',
    body:'Hi {{1}}, would you like to book your free 60-minute strategy session? No obligation, no sales pitch.' },
  { name:'reengage_24h',            cat:'Utility',   status:'Approved', used:38, lastUsed:'Yesterday',
    body:'Hi {{1}}, just checking in on your property search in {{2}}. Reply here if you would like to pick this up again.' },
  { name:'session_reminder',        cat:'Utility',   status:'Approved', used:29, lastUsed:'2 days ago',
    body:'Hi {{1}}, a reminder about your strategy session on {{2}}. Looking forward to it.' },
  { name:'suburb_report_ready',     cat:'Marketing', status:'Pending',  used:0,  lastUsed:'Never',
    body:'Hi {{1}}, your free Suburb Intelligence Report for {{2}} is ready. Reply REPORT and we will send it through.' },
  { name:'market_update_monthly',   cat:'Marketing', status:'Rejected', used:0,  lastUsed:'Never',
    reason:'Content contains promotional language that may be considered misleading. Review the template content guidelines and resubmit.',
    body:'Hi {{1}}, do not miss out. Limited time offer on our buyer service this month only. Act now to secure guaranteed returns on your next purchase.' }
];


const AD_ROWS = [
  { c:'FHB Retargeting Jul',   spend:4820, leads:47, sessions:14, ch:'Facebook' },
  { c:'Investor Yield QLD',    spend:6150, leads:38, sessions:12, ch:'Facebook' },
  { c:'Professional Sydney',   spend:3900, leads:21, sessions:9,  ch:'Instagram' },
  { c:'Expat Interstate',      spend:1740, leads:12, sessions:3,  ch:'Facebook' },
  { c:'Organic / direct',      spend:0,    leads:24, sessions:3,  ch:'Website' }
];

/* Leads sum to the same total as AD_ROWS and SOURCE_ROWS. Sessions sum to the session total. */


/* Leads sum to the same total as AD_ROWS and SOURCE_ROWS. Sessions sum to the session total. */
const AGENT_ROWS = [
  { a:'a1', leads:42, median:'9m',  sessions:15 },
  { a:'a2', leads:45, median:'14m', sessions:13 },
  { a:'a3', leads:25, median:'26m', sessions:6  },
  { a:'a4', leads:30, median:'18m', sessions:7  }
];

/* Arrival channel: how the lead first reached us.
   This is a DIFFERENT cut from AD_ROWS, which is campaign attribution.
   A lead from a Facebook campaign may still arrive through the website widget.
   Both sum to the same total. Do not try to reconcile them row by row. */

const SOURCE_ROWS = [
  { s:'Website widget',  n:48 },
  { s:'WhatsApp inbound',n:30 },
  { s:'Instagram DM',    n:21 },
  { s:'Referral',        n:16 },
  { s:'Messenger',       n:16 },
  { s:'Email',           n:11 }
];


const PERSONA_ROWS = [
  { s:'First-Home Buyer',    n:38 },
  { s:'Investor',            n:34 },
  { s:'Busy Professional',   n:26 },
  { s:'Upsizer / Downsizer', n:21 },
  { s:'Expat / Interstate',  n:14 },
  { s:'SMSF Investor',       n:9  }
];

/* Everything below derives from AD_ROWS and these ratios so the numbers cannot drift apart. */


/* Everything below derives from AD_ROWS and these ratios so the numbers cannot drift apart. */
const TOTALS = AD_ROWS.reduce((a,r)=>({leads:a.leads+r.leads, spend:a.spend+r.spend, sessions:a.sessions+r.sessions}),
                              {leads:0,spend:0,sessions:0});

const FUNNEL_RATIO = { qualified:0.683, agreement:0.120, settled:0.063 };
/* Scale each campaign row, THEN sum. Scaling the total and rounding once gives a
   different answer from rounding each row, which is how the card and the table
   drifted apart at every range except 30 days. */

const scaleRows = mult => AD_ROWS.map(r=>({...r,
  spend:Math.round(r.spend*mult), leads:Math.round(r.leads*mult), sessions:Math.round(r.sessions*mult)}));

const derive = mult => {
  const rows  = scaleRows(mult);
  const leads = rows.reduce((a,r)=>a+r.leads,0);
  const sess  = rows.reduce((a,r)=>a+r.sessions,0);
  const spend = rows.reduce((a,r)=>a+r.spend,0);
  return { leads, sess, spend, rows,
    qual: Math.round(leads*FUNNEL_RATIO.qualified),
    agree: Math.round(leads*FUNNEL_RATIO.agreement),
    settled: Math.round(leads*FUNNEL_RATIO.settled),
    conv: (sess/leads*100),
    cpl: Math.round(spend/leads),
    cps: Math.round(spend/sess) };
};

/* Consent states: 'on' marketing allowed, 'off' never opted in, 'out' explicitly opted out */


/* Consent states: 'on' marketing allowed, 'off' never opted in, 'out' explicitly opted out */
const CONSENT = {
  c1:{ m:'on',  at:'23h ago',  src:'Qualification form', ver:'v3', ip:'203.0.113.44' },
  c2:{ m:'on',  at:'30h ago',  src:'Lead Ad form',       ver:'v3', ip:'203.0.113.91' },
  c3:{ m:'off', at:null,       src:'Not yet given',      ver:null, ip:null },
  c4:{ m:'out', at:'2d ago',   src:'Replied STOP',       ver:'v3', ip:'198.51.100.7', outAt:'2 days ago', outMsg:'STOP' },
  c5:{ m:'on',  at:'9h ago',   src:'Qualification form', ver:'v3', ip:'198.51.100.62' },
  c6:{ m:'off', at:null,       src:'Declined at form',   ver:'v3', ip:'203.0.113.18' },
  c7:{ m:'out', at:'3d ago',   src:'Replied UNSUBSCRIBE',ver:'v2', ip:'198.51.100.88', outAt:'3 days ago', outMsg:'unsubscribe please' },
  c8:{ m:'off', at:null,       src:'Not yet given',      ver:'v3', ip:'203.0.113.130' }
};
/* Explicit consent for every seeded contact. The previous hash-based fallback
   could only ever return 'off' for the ids in use, which made the register wrong. */

const CONSENT_FALLBACK = {
  c9:'on', c10:'off', c11:'on',  c12:'on',  c13:'on',  c14:'off',
  x1:'out',x2:'on',   x3:'on',   x4:'out',  x5:'on',   x6:'on', c15:'on'
};

let CONSENT_OVERRIDE = {};                       // set by the app when an opt-out is recorded

const setConsentOverride = o => { CONSENT_OVERRIDE = o; };

const consentOf = id => {
  const base = CONSENT[id] || { m: CONSENT_FALLBACK[id] || 'off',
    at:'earlier', src:'Qualification form', ver:'v3', ip:'203.0.113.1' };
  return CONSENT_OVERRIDE[id]
    ? { ...base, m:CONSENT_OVERRIDE[id], src:'Recorded by an agent', at:'just now',
        outAt:'just now', outMsg:'recorded in the CRM' }
    : base;
};


const TASKS = [
  { id:'t1', rec:'c1', title:'Call Rebecca to confirm Thursday session', due:'Today 2:00pm', overdue:false, done:false, who:'a1' },
  { id:'t2', rec:'c2', title:'Send Logan yield data pack',               due:'Today 4:30pm', overdue:false, done:false, who:'a2' },
  { id:'t3', rec:'c4', title:'Follow up on buyer brief',                 due:'Yesterday',    overdue:true,  done:false, who:'a1' },
  { id:'t4', rec:'c5', title:'Arrange video inspection for Sophie',      due:'Tomorrow',     overdue:false, done:false, who:'a4' },
  { id:'t5', rec:'c6', title:'Chase signed agency agreement',            due:'2 days ago',   overdue:true,  done:false, who:'a2' },
  { id:'t6', rec:'c1', title:'Send suburb report for Blacktown',         due:'Yesterday',    overdue:false, done:true,  who:'a1' },
  { id:'t7', rec:'c9', title:'Book building and pest inspection',        due:'Fri 10:00am',  overdue:false, done:false, who:'a1' }
];


const FILES = [
  { id:'f1', rec:'c1', name:'Buyer-brief-Rebecca-Nguyen.pdf', size:'241 KB', by:'a1', at:'3 hours ago', kind:'Buyer brief' },
  { id:'f2', rec:'c1', name:'CBA-pre-approval-letter.pdf',    size:'88 KB',  by:'a1', at:'22 hours ago', kind:'Finance' },
  { id:'f3', rec:'c4', name:'Agency-agreement-Thompson.pdf',  size:'310 KB', by:'a1', at:'2 days ago', kind:'Agreement' },
  { id:'f4', rec:'c6', name:'Contract-of-sale-Wilson.pdf',    size:'1.2 MB', by:'a2', at:'4 hours ago', kind:'Contract' }
];


const CALLS = [
  { id:'k1', rec:'c1', dir:'Outbound', mins:12, at:'3 hours ago',  who:'a1', note:'Confirmed pre-approval to $720K. Prefers Thursday afternoon.' },
  { id:'k2', rec:'c2', dir:'Inbound',  mins:6,  at:'5 hours ago',  who:'a2', note:'Asked about Logan vacancy rates. Sending data pack.' },
  { id:'k3', rec:'c4', dir:'Outbound', mins:3,  at:'2 days ago',   who:'a1', note:'No answer, left voicemail.' }
];


const DUPES = [
  { id:'dp1', match:'Phone number', conf:'High',
    a:{ name:'Rebecca Nguyen', ch:'whatsapp', src:'Website widget', created:'23 hours ago', msgs:8 },
    b:{ name:'R Nguyen',       ch:'instagram',src:'Instagram DM',   created:'2 days ago',   msgs:2 } },
  { id:'dp2', match:'Email and name', conf:'Medium',
    a:{ name:'Michael O\'Brien', ch:'whatsapp', src:'Lead Ad',    created:'30 hours ago', msgs:4 },
    b:{ name:'Mike OBrien',      ch:'email',    src:'Contact form',created:'6 days ago',   msgs:1 } }
];


const SAMPLE_CSV_ROWS = [
  ['Name','Mobile','Email','Suburb','Budget','Timeline','Finance','Source','Notes'],
  ['Jane Citizen','+61 400 111 222','jane.citizen@example.com','Blacktown NSW','$600K to $750K','3 to 6 months','Pre-approved','Referral','Referred by Hannah Reid'],
  ['Tom Nguyen','+61 411 333 444','tom.nguyen@example.com','Logan QLD','$500K to $750K','Next 4 to 8 weeks','In progress','Website','Investor, second property'],
  ['Sara Blake','+61 422 555 666','','Newcastle NSW','$750K to $1M','6 to 12 months','Not started','Expo','Met at property expo']
];


const SNIPPETS = [
  { k:'Session invite',  t:'Happy to lock in your free 60-minute strategy session. No obligation, no sales pitch. Would Thursday or Friday suit?' },
  { k:'Fee explainer',   t:'Our fee is a $15,000 flat fee, not a percentage. That means our advice does not change based on what you spend.' },
  { k:'What we do next', t:'Next step is your buyer brief. We document your strategy, budget, must-haves and target suburbs, then start the search.' },
  { k:'Off-market',      t:'A good portion of what we buy never hits the portals. We work our agent network so you see options others do not.' }
];


const NOTIFS = [
  { id:'n1', kind:'Hot lead assigned', body:'Rebecca Nguyen scored 85. Window closes in 47 minutes.', at:'12 min ago', unread:true, rec:'c1' },
  { id:'n2', kind:'Task overdue',      body:'Follow up on buyer brief, David Thompson.', at:'2 hours ago', unread:true, rec:'c4' },
  { id:'n3', kind:'Window closing',    body:"Michael O'Brien, 3 hours left to reply free-form.", at:'3 hours ago', unread:true, rec:'c2' },
  { id:'n4', kind:'Duplicate found',   body:'Rebecca Nguyen may match R Nguyen on phone number.', at:'5 hours ago', unread:false, rec:'c1' },
  { id:'n5', kind:'Message failed',    body:'Template send to Raj Patel blocked, contact opted out.', at:'3 days ago', unread:false, rec:'c7' }
];


const SAVED_VIEWS = [
  { id:'v1', name:'My hot leads',      f:{ agent:'a1',   score:'hot' } },
  { id:'v2', name:'Unassigned, new',   f:{ agent:'none', stage:'new' } },
  { id:'v3', name:'Opted out',         f:{ consent:'out' } },
  { id:'v4', name:'WhatsApp, hot',     f:{ channel:'whatsapp', score:'hot' } }
];

/* ---------------------------------------------------------------
   Everything the 6 Ways needs, captured in the CRM.
   Nothing on the Revenue page is typed in by a manager or imported
   from accounting. If a lever needs a number, the number is recorded here.
   --------------------------------------------------------------- */

/* ---------------------------------------------------------------
   Backups.

   Atlas M0 has no automated backups, so this is the only copy of the data.
   The screen exists because the failure mode of a backup system is silence:
   nobody notices it stopped until the day they need it.
   --------------------------------------------------------------- */

const BACKUP_DEST = {
  dir:'/data/backups', persistent:true,
  warnings:['Nothing here copies the files off this machine. A disk on the same host does not protect against losing the host.']
};

const BACKUP_RUNS = [
  { at:'Today, 2:00am',      docs:1284, kb:96,  status:'ok',         verified:true,  note:'Read back 1,284 documents across 12 collections.', by:'Scheduled' },
  { at:'Yesterday, 2:00am',  docs:1259, kb:94,  status:'ok',         verified:true,  note:'Read back 1,259 documents across 12 collections.', by:'Scheduled' },
  { at:'2 days ago, 2:00am', docs:1231, kb:92,  status:'unverified', verified:false, note:'Read back with differences. messages: 402 in the file, 511 live.', by:'Scheduled' },
  { at:'3 days ago, 2:00am', docs:1198, kb:90,  status:'ok',         verified:true,  note:'Read back 1,198 documents across 12 collections.', by:'Scheduled' },
  { at:'3 days ago, 4:12pm', docs:0,    kb:0,   status:'failed',     verified:false, note:'No database connection. The backup did not run.', by:'Chandra Vasudevan' }
];

const BACKUP_RETENTION = { daily:14, weekly:8 };

/* Cost model. Set in Settings, used to turn logged hours into a delivery cost. */


/* One engagement per signed agreement. 17 signed, 9 of them settled. */
const ENGAGEMENTS = [
  { id:'e1',  contact:'c6',  fee:17500, tier:'Premium',  multi:false, discount:0,    hours:38, direct:920,  settled:true, signedAgo:101 },
  { id:'e2',  contact:'c12', fee:15000, tier:'Standard', multi:false, discount:0,    hours:44, direct:760,  settled:true, signedAgo:112 },
  { id:'e3',  contact:'c13', fee:15000, tier:'Standard', multi:false, discount:0,    hours:36, direct:680,  settled:true, signedAgo:96 },
  { id:'e4',  contact:'c11', fee:22500, tier:'Premium',  multi:true,  discount:0,    hours:61, direct:1450, settled:true, signedAgo:118 },
  { id:'e5',  contact:'c9',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:47, direct:810,  settled:true, signedAgo:88 },
  { id:'e6',  contact:'c15', fee:15000, tier:'Standard', multi:false, discount:0,    hours:40, direct:700,  settled:true, signedAgo:105 },
  { id:'e7',  contact:'x2',  fee:15000, tier:'Standard', multi:false, discount:1000, hours:52, direct:890,  settled:true, signedAgo:81 },
  { id:'e8',  contact:'x6',  fee:18000, tier:'Premium',  multi:false, discount:0,    hours:43, direct:980,  settled:true, signedAgo:74 },
  { id:'e9',  contact:'x5',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:39, direct:640,  settled:true, signedAgo:66 },
  { id:'e10', contact:'c2',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:22, direct:410,  settled:false, signedAgo:58 },
  { id:'e11', contact:'c4',  fee:15000, tier:'Standard', multi:false, discount:500,  hours:18, direct:320,  settled:false, signedAgo:47 },
  { id:'e12', contact:'c10', fee:15000, tier:'Standard', multi:false, discount:0,    hours:31, direct:520,  settled:false, signedAgo:41 },
  { id:'e13', contact:'c14', fee:15000, tier:'Standard', multi:false, discount:0,    hours:12, direct:260,  settled:false, signedAgo:33 },
  { id:'e14', contact:'x3',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:26, direct:470,  settled:false, signedAgo:26 },
  { id:'e15', contact:'c1',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:8,  direct:180,  settled:false, signedAgo:18 },
  { id:'e16', contact:'c5',  fee:15000, tier:'Standard', multi:false, discount:0,    hours:15, direct:290,  settled:false, signedAgo:11 },
  { id:'e17', contact:'x4',  fee:16000, tier:'Premium',  multi:false, discount:0,    hours:20, direct:390,  settled:false, signedAgo:4 }
];

/* The oldest engagement on file. A window longer than this is not a full window,
   and saying so is the difference between a dashboard and a scare. */

const DATA_SPAN_DAYS = Math.max(...ENGAGEMENTS.map(e=>e.signedAgo));

/* Referral source, captured on the contact. Replaces the inferred figure. */


/* Referral source, captured on the contact. Replaces the inferred figure. */
const REFERRALS = {
  c15:{ src:'Past client', by:'Hannah Reid' },  x2:{ src:'Mortgage broker', by:'Northside Finance' },
  c11:{ src:'Past client', by:'Peter Nowak' },  x5:{ src:'Financial planner', by:'Meridian Wealth' },
  c13:{ src:'Past client', by:'Nina Kowalski' },x6:{ src:'Word of mouth', by:'' },
  c12:{ src:'Mortgage broker', by:'Northside Finance' }, x3:{ src:'Past client', by:'Grace Liu' },
  c9:{ src:'Financial planner', by:'Meridian Wealth' },  c10:{ src:'Word of mouth', by:'' },
  x1:{ src:'Past client', by:'Ben Harding' },   c14:{ src:'Mortgage broker', by:'Coast Lending' },
  x4:{ src:'Word of mouth', by:'' }, c6:{ src:'Past client', by:'Hannah Reid' },
  c3:{ src:'Word of mouth', by:'' }, c7:{ src:'Financial planner', by:'Meridian Wealth' }
};

/* NPS, collected by an automated WhatsApp survey sent 14 days after settlement. */


/* NPS, collected by an automated WhatsApp survey sent 14 days after settlement. */
const NPS_RESPONSES = [
  { contact:'c6',  score:10, at:'12 days ago', comment:'Saved us weeks. Would recommend to anyone.' },
  { contact:'c12', score:9,  at:'3 weeks ago', comment:'Very thorough on the due diligence.' },
  { contact:'c13', score:10, at:'5 weeks ago', comment:'Found us something off-market.' },
  { contact:'c11', score:8,  at:'6 weeks ago', comment:'Good outcome, communication could be tighter.' },
  { contact:'c9',  score:10, at:'8 weeks ago', comment:'' },
  { contact:'x2',  score:6,  at:'9 weeks ago', comment:'Took longer than I expected.' },
  { contact:'x6',  score:9,  at:'11 weeks ago',comment:'Straightforward and no pressure.' }
];

const NPS_SENT = 9;   // surveys sent, 7 responded

/* Portfolio reviews, the Step 10 relationship. */
/* Derived from the records, not typed. Eligible = settled engagements.
   Completed = contacts sitting at the Portfolio client stage. */

const DATASETS = {
  leads: { label:'Leads', rows:null, fields:[
    { k:'name',    label:'Name',        type:'text' },
    { k:'persona', label:'Persona',     type:'cat'  },
    { k:'band',    label:'Score band',  type:'cat'  },
    { k:'score',   label:'Score',       type:'num'  },
    { k:'stage',   label:'Stage',       type:'cat'  },
    { k:'agent',   label:'Agent',       type:'cat'  },
    { k:'channel', label:'Channel',     type:'cat'  },
    { k:'source',  label:'Source',      type:'cat'  },
    { k:'suburb',  label:'Area',        type:'text' },
    { k:'consent', label:'Consent',     type:'cat'  }
  ]},
  engagements: { label:'Engagements', rows:null, fields:[
    { k:'client',  label:'Client',      type:'text' },
    { k:'tier',    label:'Service tier',type:'cat'  },
    { k:'fee',     label:'Fee',         type:'money'},
    { k:'discount',label:'Discount',    type:'money'},
    { k:'hours',   label:'Hours',       type:'num'  },
    { k:'direct',  label:'Direct costs',type:'money'},
    { k:'delivery',label:'Delivery cost',type:'money'},
    { k:'contrib', label:'Contribution',type:'money'},
    { k:'status',  label:'Status',      type:'cat'  },
    { k:'multi',   label:'Multi-property',type:'cat'}
  ]},
  campaigns: { label:'Campaigns', rows:null, fields:[
    { k:'c',       label:'Campaign',    type:'text' },
    { k:'ch',      label:'Channel',     type:'cat'  },
    { k:'spend',   label:'Spend',       type:'money'},
    { k:'leads',   label:'Leads',       type:'num'  },
    { k:'sessions',label:'Sessions',    type:'num'  },
    { k:'cpl',     label:'Cost per lead',type:'money'},
    { k:'cps',     label:'Cost per session',type:'money'}
  ]},
  nps: { label:'NPS responses', rows:null, fields:[
    { k:'client',  label:'Client',      type:'text' },
    { k:'score',   label:'Score',       type:'num'  },
    { k:'band',    label:'Category',    type:'cat'  },
    { k:'at',      label:'When',        type:'text' },
    { k:'comment', label:'Comment',     type:'text' }
  ]}
};


const SAVED_REPORTS = [
  { id:'r1', name:'Contribution by service tier', ds:'engagements',
    cols:['tier','fee','contrib'], group:'tier', agg:'sum', aggField:'contrib', chart:'bar', filters:[] },
  { id:'r2', name:'Hot leads by agent',           ds:'leads',
    cols:['name','agent','score','stage'], group:'agent', agg:'count', aggField:'', chart:'bar',
    filters:[{f:'band',op:'is',v:'hot'}] },
  { id:'r3', name:'Cost per session by channel',  ds:'campaigns',
    cols:['c','ch','spend','sessions','cps'], group:'ch', agg:'sum', aggField:'spend', chart:'table', filters:[] }
];

/* Pages, groups and permissions */


/* Change log: field level before and after, per record */
const CHANGE_LOG = [
  { rec:'c1', field:'Stage',          from:'New enquiry', to:'Qualified',        who:'a1', at:'22h ago', src:'Form submitted, automatic' },
  { rec:'c1', field:'Assigned agent', from:'Unassigned',  to:'Sarah Mitchell',   who:'a1', at:'22h ago', src:'Round-robin, automatic' },
  { rec:'c1', field:'Score',          from:'Not set',     to:'85 (Hot)',         who:'a1', at:'22h ago', src:'Scoring engine, automatic' },
  { rec:'c1', field:'Budget',         from:'$500K-$750K', to:'$600K-$750K',      who:'a1', at:'3h ago',  src:'Manual edit' },
  { rec:'c1', field:'Note added',     from:'',            to:'Pre-approved with CBA to $720K', who:'a1', at:'3h ago', src:'Manual' },
  { rec:'c4', field:'Stage',          from:'Qualified',   to:'Buyer brief',      who:'a1', at:'34h ago', src:'Manual' },
  { rec:'c4', field:'Marketing consent', from:'On',       to:'Opted out',        who:'a1', at:'2d ago',  src:'Inbound STOP, automatic' },
  { rec:'c5', field:'Phone',          from:'+61 466 190 844', to:'+61 466 190 845', who:'a4', at:'2d ago', src:'Correction request' },
  { rec:'c2', field:'Stage',          from:'Qualified',   to:'Session booked',   who:'a2', at:'6h ago',  src:'Manual' }
];


const DSR_QUEUE = [
  { id:'d1', name:'David Thompson',  type:'Access',     opened:'4 days ago',  due:26, status:'In progress' },
  { id:'d2', name:'Raj Patel',       type:'Deletion',   opened:'12 days ago', due:18, status:'In progress' },
  { id:'d3', name:'Laura Bennett',   type:'Correction', opened:'28 days ago', due:2,  status:'In progress' },
  { id:'d4', name:'Scott Reilly',    type:'Access',     opened:'33 days ago', due:-3, status:'Overdue' },
  { id:'d5', name:'Mei Tanaka',      type:'Complaint',  opened:'1 day ago',   due:6,  status:'New' }
];


const AUDIT_LOG = [
  { who:'a1', act:'Exported contacts CSV', det:'214 rows | filter: stage=all', at:'22 minutes ago', flag:true },
  { who:'a2', act:'Viewed contact record', det:'Michael O\'Brien', at:'1 hour ago' },
  { who:'a1', act:'Recorded opt-out',      det:'David Thompson | inbound STOP', at:'2 days ago' },
  { who:'a4', act:'Corrected field',       det:'Sophie Laurent | phone: +61 466 190 844 to +61 466 190 845', at:'2 days ago' },
  { who:'a2', act:'Blocked marketing send',det:'Raj Patel | opted out | rejected by API', at:'3 days ago', flag:true },
  { who:'a1', act:'Soft deleted contact',  det:'Test Record | hard delete in 27 days', at:'3 days ago' }
];


const BREACH_LOG = [
  { id:'b1', what:'Unusual export volume flagged', found:'14 June 2026', data:'Contact list, 214 rows',
    people:'214', status:'Assessed, not eligible', outcome:'Internal, authorised agent. No notification required.' }
];


const EXTRA_CONTACTS = [
  { id:'x1', name:'Laura Bennett',  phone:'+61 415 902 331', persona:'First-Home Buyer',  score:52, stage:'lost',      agent:'a3', suburb:'Frankston, VIC',  budget:'$500K to $750K', channel:'web',       source:'Website widget', last:'6d' },
  { id:'x2', name:'Daniel Okafor',  phone:'+61 429 118 640', persona:'Investor',          score:68, stage:'searching',  agent:'a2', suburb:'Cairns, QLD',     budget:'$500K to $750K', channel:'whatsapp',  source:'Lead Ad',        last:'2d' },
  { id:'x3', name:'Mei Tanaka',     phone:'+61 481 227 505', persona:'Expat / Interstate',score:44, stage:'qualified',  agent:'a4', suburb:'Hobart, TAS',     budget:'$750K to $1M',   channel:'instagram', source:'Instagram DM',   last:'1d' },
  { id:'x4', name:'Scott Reilly',   phone:'+61 407 663 218', persona:'Upsizer / Downsizer',score:33,stage:'lost',       agent:'a1', suburb:'Ballarat, VIC',   budget:'$750K to $1M',   channel:'whatsapp',  source:'Website widget', last:'11d' },
  { id:'x5', name:'Priyanka Das',   phone:'+61 466 341 887', persona:'SMSF Investor',     score:58, stage:'booked',     agent:'a3', suburb:'Darwin, NT',      budget:'$500K to $750K', channel:'whatsapp',  source:'Lead Ad',        last:'4h' },
  { id:'x6', name:'Callum Wright',  phone:'+61 402 775 190', persona:'Busy Professional', score:77, stage:'negotiating',agent:'a2', suburb:'Manly, NSW',      budget:'$1.5M+',         channel:'messenger', source:'Facebook',       last:'3h' }
];

/* Helpers */


/* Helpers */
const scoreBand = s => s === null ? null : s >= 65 ? 'hot' : s >= 35 ? 'warm' : 'cold';

const bandLabel = { hot:'HOT', warm:'WARM', cold:'COLD' };

const bandStyle = { hot:'bg-orange-50 text-st-hot border-orange-200',
                    warm:'bg-amber-50 text-st-warm border-amber-200',
                    cold:'bg-gray-100 text-st-cold border-gray-200' };

const I = {
  inbox:'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  board:'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  users:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  chart:'M3 3v18h18M18 17V9M13 17V5M8 17v-3',
  bot:'M12 8V4H8M4 8h16v12H4zM2 14h2M20 14h2M9 13v2M15 13v2',
  file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  home:'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  send:'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  alert:'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  check:'M20 6 9 17l-5-5',
  paperclip:'M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48',
  lock:'M19 11H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2zM7 11V7a5 5 0 0 1 10 0v4',
  arrowUp:'M12 19V5M5 12l7-7 7 7',
  arrowDown:'M12 5v14M19 12l-7 7-7-7',
  plus:'M12 5v14M5 12h14',
  note:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15h6M9 11h3'
};

const RANGE_MULT = { '7':0.22, '30':1, '90':2.87, 'q':1.94 };


/* Audit trail */
const AUDIT_FULL = [
  { who:'a1', act:'Exported contacts CSV',   type:'Export', det:'214 rows | filter: all stages', at:'22 minutes ago', flag:true },
  { who:'a2', act:'Viewed contact record',   type:'Read',   det:"Michael O'Brien", at:'1 hour ago' },
  { who:'a1', act:'Changed stage',           type:'Write',  det:'Rebecca Nguyen | New enquiry to Qualified', at:'22 hours ago' },
  { who:'a1', act:'Changed budget',          type:'Write',  det:'Rebecca Nguyen | $500K-$750K to $600K-$750K', at:'3 hours ago' },
  { who:'a3', act:'Signed in',               type:'Auth',   det:'Microsoft 365 | MFA passed', at:'4 hours ago' },
  { who:'a1', act:'Recorded opt-out',        type:'Write',  det:'David Thompson | inbound STOP', at:'2 days ago' },
  { who:'a4', act:'Corrected field',         type:'Write',  det:'Sophie Laurent | phone corrected on request', at:'2 days ago' },
  { who:'a2', act:'Blocked marketing send',  type:'Deny',   det:'Raj Patel | opted out | rejected by API', at:'3 days ago', flag:true },
  { who:'a1', act:'Changed group permission',type:'Admin',  det:'Marketing group | Reports: View to Edit', at:'3 days ago', flag:true },
  { who:'a1', act:'Soft deleted contact',    type:'Write',  det:'Test Record | hard delete in 27 days', at:'3 days ago' },
  { who:'a3', act:'Failed sign-in',          type:'Auth',   det:'Wrong password | 2 attempts', at:'5 days ago', flag:true },
  { who:'a4', act:'Published form version 4',type:'Admin',  det:'Qualification form | 6 fields', at:'6 days ago' }
];

const BP = { mobile:767, tablet:1023 };

const ViewCtx = React.createContext({ w:1440, dev:'desktop', preview:null });

const useView = () => React.useContext(ViewCtx);


/* Toast, so nothing fails silently */
const NOT_WIRED = 'Needs the Phase 1 backend. Design and copy are final, the API call is not built yet.';

const ToastCtx = React.createContext(()=>{});

const useToast = () => React.useContext(ToastCtx);

export { NOW, mins, hrs, AGENTS, ME, STAGES, CH, CONVOS, EXTRA_LEADS, TEMPLATES, AD_ROWS, AGENT_ROWS, SOURCE_ROWS, PERSONA_ROWS, TOTALS, FUNNEL_RATIO, scaleRows, derive, CONSENT, CONSENT_FALLBACK, CONSENT_OVERRIDE, setConsentOverride, consentOf, TASKS, FILES, CALLS, DUPES, SAMPLE_CSV_ROWS, SNIPPETS, NOTIFS, SAVED_VIEWS, BACKUP_DEST, BACKUP_RUNS, BACKUP_RETENTION, ENGAGEMENTS, DATA_SPAN_DAYS, REFERRALS, NPS_RESPONSES, NPS_SENT, DATASETS, SAVED_REPORTS, CHANGE_LOG, DSR_QUEUE, AUDIT_LOG, BREACH_LOG, EXTRA_CONTACTS, scoreBand, bandLabel, bandStyle, I, RANGE_MULT, AUDIT_FULL, BP, ViewCtx, useView, NOT_WIRED, ToastCtx, useToast };
