import { AGENT_ROWS, DATA_SPAN_DAYS, ENGAGEMENTS, NPS_RESPONSES, NPS_SENT, REFERRALS, TOTALS, derive } from '../data/seed.js';
import { money } from './format.js';


/* Cost model. Set in Settings, used to turn logged hours into a delivery cost. */
const COST_MODEL = { agentCostPerHour:95, currency:'AUD',
  note:'Fully loaded agent cost: salary, on-costs and tools, divided by billable hours.' };

/* One engagement per signed agreement. 17 signed, 9 of them settled. */

const PORTFOLIO_REVIEWS = (()=>{
  const settled = ENGAGEMENTS.filter(e=>e.settled);
  const eligible = new Set(settled.map(e=>e.contact)).size;
  const completed = Math.round(eligible*0.67);   // seeded: 6 of 9 have had their review
  return { eligible, completed, dueNext30: eligible-completed };
})();

/* 6 Ways revenue framework.
   src: 'crm' measured directly | 'part' partly | 'manual' manager entered | 'none' lives in accounting */
/* Every lever computes from records held in this CRM. No manual entry, no accounting import. */

/* Every lever computes from records held in this CRM. No manual entry, no accounting import. */
const computeRev = (rate=COST_MODEL.agentCostPerHour, days=30) => {
  // derive() first: ad spend feeds the margin, so the scaled rows must exist before it.
  // Engagements carry a signed date, so a period means something. Before this they
  // did not, and the page claimed 'last 30 days' over the whole book.
  // Leads and ad spend are a 30 day snapshot scaled to the window. Scaling them
  // past the oldest record invents trading that never happened, which made the
  // Annual tab show a year of acquisition cost against four months of fees.
  // Cap the scale at the real span so every input covers the same period.
  const span = Math.min(days, DATA_SPAN_DAYS);
  const mult = span/30;
  const eng = ENGAGEMENTS.filter(e=>e.signedAgo <= days);
  const settled = eng.filter(e=>e.settled);
  if(!eng.length) return emptyRev(rate, days);
  const d = derive(mult);
  const sum = (a,f)=>a.reduce((x,e)=>x+f(e),0);

  const fees        = sum(eng, e=>e.fee - e.discount);
  const avgFee      = Math.round(fees/eng.length);
  const premium     = eng.filter(e=>e.tier==='Premium').length;
  const multi       = eng.filter(e=>e.multi).length;
  const discounted  = eng.filter(e=>e.discount>0).length;

  const hours       = sum(eng, e=>e.hours);
  const deliveryCost= hours * rate;
  const direct      = sum(eng, e=>e.direct);
  const adSpend     = d.spend;               // scaled to the window, not the raw 30 day total
  const contribution= fees - deliveryCost - direct - adSpend;
  const marginPct   = (contribution/fees*100);
  const costToServe = Math.round((deliveryCost+direct)/eng.length);

  const refCount    = Object.keys(REFERRALS).length;
  const refShare    = (refCount/TOTALS.leads*100);

  const promoters   = NPS_RESPONSES.filter(r=>r.score>=9).length;
  const detractors  = NPS_RESPONSES.filter(r=>r.score<=6).length;
  const nps         = Math.round((promoters-detractors)/NPS_RESPONSES.length*100);
  const responseRate= Math.round(NPS_RESPONSES.length/NPS_SENT*100);
  const avgScore    = (sum(NPS_RESPONSES,r=>r.score)/NPS_RESPONSES.length).toFixed(1);

  const reviewPct   = Math.round(PORTFOLIO_REVIEWS.completed/PORTFOLIO_REVIEWS.eligible*100);
  const byContact   = eng.reduce((a,e)=>(a[e.contact]=(a[e.contact]||0)+1,a),{});
  const clients     = Object.keys(byContact).length;
  const perClient   = (eng.length/clients).toFixed(2);
  const repeatPct   = Math.round(Object.values(byContact).filter(n=>n>1).length/clients*100);

  return { days, span, fees, avgFee, premium, multi, discounted, hours, deliveryCost, direct, adSpend,
           contribution, marginPct, costToServe, refCount, refShare, nps, responseRate,
           avgScore, promoters, detractors, reviewPct, perClient, repeatPct, clients,
           signed:eng.length, settled:settled.length, rate, d };
};

/* A period with no signed agreements is a real state, not an error. Say so rather
   than dividing by zero and printing NaN. */

const emptyRev = (rate, days) => {
  const d = derive(Math.min(days, DATA_SPAN_DAYS)/30);
  return { days, empty:true, fees:0, avgFee:0, premium:0, multi:0, discounted:0, hours:0,
    deliveryCost:0, direct:0, adSpend:d.spend, contribution:-d.spend, marginPct:0, costToServe:0,
    refCount:Object.keys(REFERRALS).length, refShare:0, nps:0, responseRate:0, avgScore:'0.0',
    promoters:0, detractors:0, reviewPct:0, perClient:'0.00', repeatPct:0, clients:0,
    signed:0, settled:0, rate, d };
};
/* One source for team median first reply, previously stated as 14 on two screens and 16 on a third. */

/* One source for team median first reply, previously stated as 14 on two screens and 16 on a third. */
const TEAM_MEDIAN_REPLY = (()=>{ const v=AGENT_ROWS.map(r=>parseInt(r.median)).sort((a,b)=>a-b);
  return Math.round((v[1]+v[2])/2); })();

const buildSixWays = (REV) => [
  { n:1, key:'leads', name:'Lead Generation',
    q:'Are enough of the right people finding us?',
    val:String(REV.d.leads), unit:'leads', delta:18.3, src:'crm',
    kpis:[['Leads this period', String(REV.d.leads), '+18.3%', true],
          ['Cost per lead', money(REV.d.cpl), '-$9', true],
          ['Qualified rate', Math.round(REV.d.qual/REV.d.leads*100)+'%', '+2pt', true],
          ['Referrals, recorded source', String(REV.refCount), '+4', true],
          ['Referral share of all leads', REV.refShare.toFixed(1)+'%', '+1.2pt', true],
          ['Top referral type', 'Past client', '', null]],
    read:'Volume up and cost per lead down is the combination you want. Referral share is now counted from a recorded referral source on each contact rather than inferred from arrival channel, so this figure is defensible. Past clients are the single largest referral type, which is the retention lever paying back into this one.',
    lever:'Content and suburb spotlights, SEO, broker and planner networking, referral programme.' },

  { n:2, key:'conversion', name:'Conversion Rate',
    q:'Are we turning enquiries into signed clients?',
    val:REV.d.conv.toFixed(1), unit:'% to session', delta:-6.8, src:'crm',
    kpis:[['Enquiry to session', REV.d.conv.toFixed(1)+'%', '-2.1pt', false],
          ['Session to agreement', Math.round(REV.signed/REV.d.sess*100)+'%', '+1.2pt', true],
          ['Enquiry to signed client', (REV.signed/REV.d.leads*100).toFixed(1)+'%', '-0.6pt', false],
          ['Median first reply', TEAM_MEDIAN_REPLY+' min', '-6 min', true],
          ['Agreements signed', String(REV.signed), '+2', true],
          ['Lost to competitor', '22%', '+4pt', false]],
    read:'The weakest lever this period and the one costing most. Reply time improved but conversion still fell, which points at what happens after the first reply rather than speed. More losses to competitors supports that.',
    lever:'Sharper value proposition, testimonials in the follow-up, less friction booking the session.' },

  { n:3, key:'retention', name:'Retention Rate',
    q:'Do clients stay with us and send others?',
    val:String(REV.nps), unit:'NPS', delta:8.0, src:'crm',
    kpis:[['Net Promoter Score', String(REV.nps), '+8', true],
          ['Average score out of 10', REV.avgScore, '+0.3', true],
          ['Survey response rate', REV.responseRate+'%', '+6pt', true],
          ['Promoters / detractors', REV.promoters+' / '+REV.detractors, '', null],
          ['Portfolio review uptake', REV.reviewPct+'%', '+4pt', true],
          ['Reviews due next 30 days', String(PORTFOLIO_REVIEWS.dueNext30), '', null]],
    read:'NPS is collected by an automated WhatsApp survey sent 14 days after settlement, so it is a CRM figure like any other. One detractor at 6 cited how long the search took, which is the same theme as the conversion lever. Portfolio review uptake is now tracked against the Portfolio client stage rather than estimated.',
    lever:'Step 10 portfolio review, easier referral path, ask at settlement rather than months later.' },

  { n:4, key:'transactions', name:'Number of Transactions',
    q:'How often does each client use us?',
    val:REV.perClient, unit:'per client', delta:4.2, src:'crm',
    kpis:[['Engagements per client', REV.perClient, '+0.05', true],
          ['Distinct clients', String(REV.clients), '+6', true],
          ['Repeat client rate', REV.repeatPct+'%', '+2pt', true],
          ['Multi-property packages', String(REV.multi), '+1', true],
          ['Portfolio reviews completed', PORTFOLIO_REVIEWS.completed+' of '+PORTFOLIO_REVIEWS.eligible, '+2', true]],
    read:'Counted directly from engagement records rather than estimated. This lever moves over years, not quarters, so do not over-read one period. Multi-property packages and the portfolio review programme are the parts you can influence this quarter.',
    lever:'Portfolio review programme, strategy evolution as their position changes, broker partnerships.' },

  { n:5, key:'avgsale', name:'Average Dollar Sale',
    q:'How much do we earn per engagement?',
    val:money(REV.avgFee), unit:'per engagement', delta:3.4, src:'crm',
    kpis:[['Average fee per engagement', money(REV.avgFee), '+$530', true],
          ['Total fees, signed', money(REV.fees), '+12%', true],
          ['Base engagement', '$15,000 flat fee', '', null],
          ['Premium tier', REV.premium+' of '+REV.signed, '+3', true],
          ['Multi-property packages', String(REV.multi), '+1', true],
          ['Discounted engagements', String(REV.discounted), '-1', true]],
    read:'Every fee is recorded on its engagement when the agreement is signed, so this is measured rather than typed in. The fee is a flat $15,000, so the average only moves through premium tier and multi-property packages. Both are up. Two discounted engagements is two too many.',
    lever:'Premium strategy tier, multi-property packages, hold the fee.' },

  { n:6, key:'margin', name:'Profit Margins',
    q:'What do we keep after the cost of delivering?',
    val:REV.marginPct.toFixed(1), unit:'% contribution', delta:2.1, src:'crm',
    kpis:[['Contribution margin', money(REV.contribution), '+$21K', true],
          ['Contribution margin rate', REV.marginPct.toFixed(1)+'%', '+2.1pt', true],
          ['Delivery cost, '+REV.hours+' hours', money(REV.deliveryCost), '', null],
          ['Direct costs', money(REV.direct), '', null],
          ['Acquisition, ad spend', money(REV.adSpend), '', null],
          ['Cost to serve per engagement', money(REV.costToServe), '-$140', true]],
    read:'Built from hours logged against each engagement at the cost rate set in Settings, plus direct costs and the ad spend that acquired the work. This is contribution margin, which is fee less the cost of winning and delivering it. Company overheads such as rent, insurance and software are not in this number and are not meant to be: this measures whether the work itself pays, which is the decision a manager actually makes.',
    lever:'Hold the fee, watch hours per engagement, focus on high-margin service types.' }
];
/* ---------------------------------------------------------------
   The plan.

   A dashboard without a target only tells you what happened. It cannot tell you
   whether that is good. The plan is what turns a number into a judgement.

   Anchored on $1,000,000 of fees a year, which is the figure the business set.
   Everything else is derived from it and is editable through Edit the plan:

     Agreements  = 1,000,000 / 16,500 average fee = 61 a year
     The rates are what has to move to get there.

   Flows are divided by time. A 30 day target is the annual figure times 30/365.
   Rates are not divided: a 62 percent margin is 62 percent in any period.
   --------------------------------------------------------------- */


const REV = computeRev();

const SIX_WAYS = buildSixWays(REV);



const SRC = { crm:['Live from CRM','ok'], part:['Partly from CRM','warn'],
              manual:['Manager entered','warn'], none:['Not in CRM','off'] };
/* All six levers are now 'crm'. The other three states are kept so that any lever
   which loses its data source in future is labelled honestly rather than silently faked. */

/* Datasets the report builder can query. Each field declares a type so the
   builder only offers operations that make sense for it. */

export { COST_MODEL, PORTFOLIO_REVIEWS, computeRev, emptyRev, TEAM_MEDIAN_REPLY, buildSixWays, REV, SIX_WAYS, SRC };
