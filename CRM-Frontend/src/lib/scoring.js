/* Prequalification Form (WhatsApp Flow) */
const PREQUALIFICATION_FORM_FIELDS = [
  { key:'intent', label:'What are you looking to do?', type:'radio', required:true,
    opts:['Buying my first home','Buying an investment property','Upsizing or downsizing','Buying from overseas or interstate','Buying through my SMSF','Just researching for now'] },
  { key:'budget', label:'Roughly what budget?', type:'dropdown', required:true,
    opts:['Under $500K','$500K to $750K','$750K to $1M','$1M to $1.5M','$1.5M+','Not sure yet'] },
  { key:'area', label:'Where are you looking?', type:'text', required:true,
    hint:'Suburb, city or state is fine', opts:[] },
  { key:'timeline', label:'When are you hoping to buy?', type:'radio', required:true,
    opts:['Next 4 to 8 weeks','3 to 6 months','6 to 12 months','Just researching'] },
  { key:'finance', label:'Where are you at with finance?', type:'radio', required:true,
    opts:['Pre-approved','In progress','Not started yet'] },
  { key:'notes', label:'Anything else we should know?', type:'textarea', required:false,
    hint:'Optional', opts:[] }
];

/* Enquiry Form (Meta Lead Ad / Instant Form) */
const ENQUIRY_FORM_FIELDS = [
  { key:'full_name', label:'Full Name', type:'text', required:true,
    hint:'e.g. Rebecca Nguyen', opts:[] },
  { key:'phone_number', label:'Phone Number', type:'text', required:true,
    hint:'e.g. +61 412 345 678', opts:[] },
  { key:'email', label:'Email Address', type:'text', required:true,
    hint:'e.g. rebecca@example.com', opts:[] },
  { key:'suburb', label:'Target Suburb / Area', type:'text', required:true,
    hint:'e.g. Blacktown, Parramatta', opts:[] },
  { key:'budget', label:'Estimated Budget', type:'dropdown', required:false,
    opts:['Under $500K','$500K to $750K','$750K to $1M','$1M to $1.5M','$1.5M+','Not sure yet'] },
  { key:'timeline', label:'Purchase Timeline', type:'radio', required:false,
    opts:['Immediate (0 to 3 months)','3 to 6 months','6 to 12 months','Just browsing'] }
];

const FORM_FIELDS = PREQUALIFICATION_FORM_FIELDS;

function scoreLead(answers = {}) {
  let score = 50;
  const breakdown = [];

  if (answers.intent === 'Buying my first home' || answers.intent === 'Buying through my SMSF') {
    score += 15; breakdown.push('+15 High intent profile');
  } else if (answers.intent === 'Buying an investment property') {
    score += 10; breakdown.push('+10 Investor profile');
  }

  if (answers.finance === 'Pre-approved') {
    score += 20; breakdown.push('+20 Pre-approved finance');
  } else if (answers.finance === 'In progress') {
    score += 10; breakdown.push('+10 Finance in progress');
  }

  if (answers.timeline === 'Next 4 to 8 weeks' || answers.timeline === 'Immediate (0 to 3 months)') {
    score += 15; breakdown.push('+15 High urgency timeline');
  } else if (answers.timeline === '3 to 6 months') {
    score += 5; breakdown.push('+5 Medium urgency timeline');
  }

  score = Math.min(100, Math.max(0, score));

  let persona = 'General Buyer';
  if (answers.intent?.includes('first home')) persona = 'First Home Buyer';
  else if (answers.intent?.includes('investment')) persona = 'Property Investor';
  else if (answers.intent?.includes('SMSF')) persona = 'SMSF Buyer';
  else if (answers.intent?.includes('overseas')) persona = 'Interstate/Overseas Buyer';

  return { score, breakdown, persona };
}

export { FORM_FIELDS, PREQUALIFICATION_FORM_FIELDS, ENQUIRY_FORM_FIELDS, scoreLead };

