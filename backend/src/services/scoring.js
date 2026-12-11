/**
 * Lead scoring. Weights sum to 100.
 *
 * Deliberately a plain function, not an LLM. Five fixed answers is a lookup, and an
 * LLM here would add cost, latency and the risk of improvising financial advice.
 *
 * This is automated decision-making that affects the service a person receives, so
 * the breakdown is stored against the lead and the privacy policy discloses it.
 */
const TIMELINE = {
  'Next 4 to 8 weeks': 40,
  'Next 3 months': 40,
  '3 to 6 months': 25,
  '6 to 12 months': 10,
  'Just researching': 0,
  'Just looking for now': 0
};

const FINANCE = {
  'Pre-approved': 30,
  'Cash buyer': 30,
  'In progress': 15,
  'Talking to a broker': 15,
  'Not started yet': 0
};

const TRIAGE_Q1_POINTS = {
  'Next 3 months': 3,
  'Next 4 to 8 weeks': 3,
  '3 to 6 months': 2,
  '6 to 12 months': 1,
  'Just looking for now': 0,
  'Just researching': 0
};

const TRIAGE_Q3_POINTS = {
  'Pre-approved': 3,
  'Cash buyer': 3,
  'Talking to a broker': 2,
  'In progress': 2,
  'Not started yet': 0
};

const PERSONA = {
  'Buying my first home': 'First-Home Buyer',
  'Buying an investment property': 'Investor',
  'Upsizing or downsizing': 'Upsizer / Downsizer',
  'Buying from overseas or interstate': 'Expat / Interstate',
  'Buying through my SMSF': 'SMSF Investor',
  'Just researching for now': 'Nurture'
};

function normalizeTimeline(t) {
  if (!t) return { label: 'Not set', pts: 0, triage: 0 };
  const raw = String(t).toLowerCase().replace(/[_\-]+/g, ' ').trim();
  if (raw.includes('4 to 8') || raw.includes('next 4') || raw.includes('next 8')) return { label: 'Next 4 to 8 weeks', pts: 40, triage: 3 };
  if (raw.includes('next 3') || raw.includes('next_3')) return { label: 'Next 3 months', pts: 40, triage: 3 };
  if (raw.includes('3 to 6') || raw.includes('3_to_6')) return { label: '3 to 6 months', pts: 25, triage: 2 };
  if (raw.includes('6 to 12') || raw.includes('6_to_12')) return { label: '6 to 12 months', pts: 10, triage: 1 };
  if (raw.includes('looking') || raw.includes('research')) return { label: 'Just looking for now', pts: 0, triage: 0 };
  return { label: String(t), pts: TIMELINE[t] ?? 0, triage: TRIAGE_Q1_POINTS[t] ?? 0 };
}

function normalizeFinance(f) {
  if (!f) return { label: 'Not set', pts: 0, triage: 0 };
  const raw = String(f).toLowerCase().replace(/[_\-]+/g, ' ').trim();
  if (raw.includes('pre approved')) return { label: 'Pre-approved', pts: 30, triage: 3 };
  if (raw.includes('cash')) return { label: 'Cash buyer', pts: 30, triage: 3 };
  if (raw.includes('broker') || raw.includes('talking')) return { label: 'Talking to a broker', pts: 15, triage: 2 };
  if (raw.includes('progress')) return { label: 'In progress', pts: 15, triage: 2 };
  if (raw.includes('not started')) return { label: 'Not started yet', pts: 0, triage: 0 };
  return { label: String(f), pts: FINANCE[f] ?? 0, triage: TRIAGE_Q3_POINTS[f] ?? 0 };
}

function normalizeBudget(b) {
  if (!b || b === 'Not set') return 'Not set';
  const raw = String(b).replace(/_/g, ' ').trim();
  if (raw.toLowerCase().includes('under') && raw.includes('800')) return 'Under $800k';
  if (raw.includes('800') && raw.includes('1.2')) return '$800k to $1.2m';
  if (raw.includes('1.2') && raw.includes('2')) return '$1.2m to $2m';
  if (raw.toLowerCase().includes('over') && raw.includes('2')) return 'Over $2m';
  return raw;
}

function scoreLead(a = {}) {
  const normTime = normalizeTimeline(a.timeline);
  const normFin = normalizeFinance(a.finance);
  const normBud = normalizeBudget(a.budget);

  const breakdown = {
    timeline: normTime.pts,
    finance:  normFin.pts,
    budget:   normBud && normBud !== 'Not set' && normBud !== 'Not sure yet' ? 20 : 5,
    location: a.area && a.area.trim().length > 3 && a.area !== 'Not set' ? 10 : 0
  };
  const score = Object.values(breakdown).reduce((x, y) => x + y, 0);

  // Suburb Experts 0-6 points triage rule
  const triagePoints = normTime.triage + normFin.triage;

  let triageTier = '4 Just looking';
  if (triagePoints >= 5) triageTier = '1 Hot';
  else if (triagePoints >= 3) triageTier = '2 Warm';
  else if (triagePoints >= 1) triageTier = '3 Nurture';

  return {
    score,
    breakdown,
    band: score >= 65 ? 'hot' : score >= 35 ? 'warm' : 'cold',
    triagePoints,
    triageTier,
    normalizedTimeline: normTime.label,
    normalizedFinance: normFin.label,
    normalizedBudget: normBud,
    persona: PERSONA[a.intent] || 'Not yet known'
  };
}

module.exports = { scoreLead, normalizeTimeline, normalizeFinance, normalizeBudget, TIMELINE, FINANCE, PERSONA, TRIAGE_Q1_POINTS, TRIAGE_Q3_POINTS };
