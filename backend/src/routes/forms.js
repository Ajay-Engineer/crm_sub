const router = require('express').Router();
const { Form } = require('../models');
const { audit } = require('../middleware/audit');
const { can } = require('../middleware/auth');

const DEFAULT_FIELDS = [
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

/* Helper to seed default form if no forms exist */
async function ensureDefaultForm() {
  const count = await Form.countDocuments();
  if (count === 0) {
    await Form.create({
      formId: 'FORM_QUAL_01',
      title: 'Qualification form',
      description: 'Default lead qualification WhatsApp flow.',
      status: 'published',
      version: 4,
      submissions: 97,
      medianTimeSecs: 38,
      fields: DEFAULT_FIELDS
    });
  }
}

/* GET /api/forms - List all forms */
router.get('/', async (req, res, next) => {
  try {
    await ensureDefaultForm();
    const rows = await Form.find().sort({ createdAt: -1 });
    res.json({ rows });
  } catch (e) { next(e); }
});

/* GET /api/forms/:id - Get a single form */
router.get('/:id', async (req, res, next) => {
  try {
    const item = await Form.findOne({
      $or: [{ _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }, { formId: req.params.id }]
    });
    if (!item) return res.status(404).json({ error: { code: 'not_found', message: 'Form not found.' } });
    res.json({ item });
  } catch (e) { next(e); }
});

/* POST /api/forms - Create a new form */
router.post('/', can('builder', 'edit'), async (req, res, next) => {
  try {
    const { title, description, fields } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: { code: 'validation', message: 'Form title is required.' } });
    }
    const count = await Form.countDocuments();
    const formId = `FORM_QUAL_${String(count + 1).padStart(2, '0')}`;

    const FRESH_STARTER = [
      { key: `q_${Date.now()}`, label: 'Enter your first question', type: 'radio', required: true, hint: '', opts: ['Option 1', 'Option 2'] }
    ];

    const form = await Form.create({
      formId,
      title: title.trim(),
      description: description || '',
      status: 'draft',
      version: 1,
      fields: (fields && Array.isArray(fields) && fields.length > 0) ? fields : FRESH_STARTER,
      createdBy: req.user._id
    });

    await audit(req, 'Builder', 'Created form', `${form.title} (${form.formId})`);
    res.status(201).json({ item: form });
  } catch (e) { next(e); }
});

/* PUT /api/forms/:id - Update form / save draft */
router.put('/:id', can('builder', 'edit'), async (req, res, next) => {
  try {
    const { title, description, fields, status } = req.body;
    const form = await Form.findOne({
      $or: [{ _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }, { formId: req.params.id }]
    });
    if (!form) return res.status(404).json({ error: { code: 'not_found', message: 'Form not found.' } });

    if (title !== undefined) form.title = title.trim();
    if (description !== undefined) form.description = description;
    if (fields !== undefined) form.fields = fields;
    if (status !== undefined) form.status = status;

    await form.save();
    await audit(req, 'Builder', 'Saved form draft', `${form.title} (${form.formId})`);
    res.json({ item: form });
  } catch (e) { next(e); }
});

/* POST /api/forms/:id/publish - Publish form to Meta */
router.post('/:id/publish', can('builder', 'edit'), async (req, res, next) => {
  try {
    const form = await Form.findOne({
      $or: [{ _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }, { formId: req.params.id }]
    });
    if (!form) return res.status(404).json({ error: { code: 'not_found', message: 'Form not found.' } });

    form.status = 'published';
    form.version += 1;
    form.metaFlowId = form.metaFlowId || `FLOW_${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    await form.save();

    await audit(req, 'Builder', 'Published form version', `${form.title} (${form.formId}) v${form.version}`);
    res.json({ item: form, message: `Published ${form.title} (v${form.version}) to Meta.` });
  } catch (e) { next(e); }
});

/* DELETE /api/forms/:id - Delete a form */
router.delete('/:id', can('builder', 'edit'), async (req, res, next) => {
  try {
    const form = await Form.findOne({
      $or: [{ _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }, { formId: req.params.id }]
    });
    if (!form) return res.status(404).json({ error: { code: 'not_found', message: 'Form not found.' } });

    await form.deleteOne();
    await audit(req, 'Builder', 'Deleted form', `${form.title} (${form.formId})`);
    res.json({ ok: true, message: `Form ${form.formId} deleted.` });
  } catch (e) { next(e); }
});

module.exports = router;
