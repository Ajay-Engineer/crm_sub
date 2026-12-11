/**
 * The revenue plan: targets, pro-rating and variance.
 *
 * One rule decides everything here. A flow target is divided by time; a rate
 * target is not. Revenue and agreements accumulate, so a 30 day target is the
 * annual figure times 30/365. Conversion, retention, average fee, engagements
 * per client and margin are rates, so the target is the same in any window.
 * Dividing a rate by time is the most common way a plan dashboard lies.
 */
const KEYS = ['revenue','agreements','avgFee','conversion','retention','perClient','margin'];

/** The target for one lever over a window of `days`. Null means no target set. */
function targetFor(plan, key, days) {
  const t = plan?.[key];
  if (!t || t.annual == null) return null;
  return t.kind === 'flow' ? t.annual * (days / 365) : t.annual;
}

/**
 * Actual against target.
 *
 * The sign comes from the difference divided by the absolute target. Using the
 * raw target would flip the sign whenever a target is negative, which reads
 * backwards exactly when someone is in trouble and looking at the page.
 */
function variance(actual, target) {
  if (target == null || target === 0) return null;
  return ((actual - target) / Math.abs(target)) * 100;
}

/** Build the card for every lever from measured actuals. */
function buildPlanCards(plan, actuals, days) {
  return KEYS.map(key => {
    const target = targetFor(plan, key, days);
    const actual = actuals[key] ?? 0;
    const against = variance(actual, target);
    return {
      key,
      label: plan?.[key]?.label || key,
      kind: plan?.[key]?.kind || 'rate',
      actual,
      target,
      against: against == null ? null : Math.round(against * 10) / 10,
      status: against == null ? 'none' : against >= 0 ? 'ahead' : 'behind'
    };
  });
}

/**
 * The lever furthest behind that has both a target and a measurement.
 *
 * Revenue and agreements are excluded because they are the outcome, not a lever
 * you can pull. Telling a manager "revenue is behind" is not advice.
 */
function worstLever(cards) {
  return cards
    .filter(c => c.against != null && c.key !== 'revenue' && c.key !== 'agreements')
    .sort((a, b) => a.against - b.against)[0] || null;
}

/**
 * Does the plan add up?
 *
 * Revenue, average fee and agreements are linked: revenue divided by the fee is
 * the number of agreements needed. If the three disagree the page still works,
 * but the plan is not a plan. Say so rather than letting it pass.
 */
function checkPlan(plan) {
  const rev = plan?.revenue?.annual, fee = plan?.avgFee?.annual, agr = plan?.agreements?.annual;
  if (!rev || !fee || !agr) return { coherent: true, note: null };
  const implied = Math.round(rev / fee);
  const drift = Math.abs(implied - agr) / agr * 100;
  return drift <= 5
    ? { coherent: true, implied, note: null }
    : { coherent: false, implied,
        note: `Revenue of ${rev} at ${fee} an engagement needs ${implied} agreements a year, but the plan says ${agr}. Those are ${Math.round(drift)} percent apart.` };
}

module.exports = { KEYS, targetFor, variance, buildPlanCards, worstLever, checkPlan };
