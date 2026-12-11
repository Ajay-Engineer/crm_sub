const { Schema, model, Types } = require('mongoose');

const oid = { type: Types.ObjectId };
const stamps = { timestamps: true };

/* ---------- People who use the system ---------- */
const UserSchema = new Schema({
  name:        { type: String, required: true, trim: true },
  email:       { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash:{ type: String, required: true, select: false },
  groups:      [{ type: String }],            // group ids: g1 admins, g2 agents, ...
  away:        { type: Boolean, default: false },
  lastLoginAt: Date,
  failedLogins:{ type: Number, default: 0 },
  lockedUntil: Date
}, stamps);
UserSchema.methods.toSafe = function () {
  return { id: this._id, name: this.name, email: this.email, groups: this.groups, away: this.away };
};

/* Groups and page permissions. Seeded, editable by admins. */
const GroupSchema = new Schema({
  key:    { type: String, required: true, unique: true },   // g1..g5
  name:   { type: String, required: true },
  system: { type: Boolean, default: false },                // Administrators, cannot be restricted
  desc:   String,
  perms:  { type: Map, of: String, default: {} }            // page -> 'view' | 'edit'
}, stamps);

/* Refresh tokens, so logout and revocation actually work */
const RefreshTokenSchema = new Schema({
  user:      { ...oid, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  userAgent: String,
  ip:        String
}, stamps);
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/* ---------- Clients and their lifecycle ---------- */
const ConsentSchema = new Schema({
  marketing:   { type: String, enum: ['on','off','out'], default: 'off' },
  service:     { type: Boolean, default: true },
  source:      String,          // 'Qualification form', 'Replied STOP', ...
  wording:     String,          // the exact text shown, evidence
  policyVersion: String,
  ip:          String,
  givenAt:     Date,
  optedOutAt:  Date,
  optOutMessage: String
}, { _id: false });

const ContactSchema = new Schema({
  name:    { type: String, required: true, trim: true },
  phone:   { type: String, trim: true, index: true },
  email:   { type: String, lowercase: true, trim: true, index: true },
  channel: { type: String, enum: ['whatsapp','messenger','instagram','web','email'], default: 'whatsapp' },
  persona: String,
  score:   { type: Number, default: null },
  scoreBreakdown: { type: Map, of: Number, default: {} },
  stage:   { type: String, default: 'new', index: true },
  agent:   { ...oid, ref: 'User', index: true },
  suburb:  String,
  budget:  String,
  timeline:String,
  finance: String,
  source:  String,
  campaign:String,
  referral:{ source: String, referredBy: String },
  consent: { type: ConsentSchema, default: () => ({}) },
  qualification: { type: Map, of: String, default: {} },
  deletedAt: { type: Date, default: null, index: true }   // soft delete for privacy requests
}, stamps);
ContactSchema.index({ name: 'text', suburb: 'text', persona: 'text' });

const ConversationSchema = new Schema({
  contact:  { ...oid, ref: 'Contact', required: true, index: true },
  channel:  { type: String, required: true },
  status:   { type: String, enum: ['open','pending','closed'], default: 'open' },
  lastInboundAt: Date,
  windowExpiresAt: { type: Date, index: true },   // lastInboundAt + 24h, WhatsApp only
  unread:   { type: Number, default: 0 },
  formPending: { type: Boolean, default: false },
  formOpened:  { type: Boolean, default: false }
}, stamps);

const MessageSchema = new Schema({
  conversation: { ...oid, ref: 'Conversation', required: true, index: true },
  contact:      { ...oid, ref: 'Contact', index: true },
  wamid:     { type: String, index: true, sparse: true, unique: true },  // dedupe Meta retries
  direction: { type: String, enum: ['in','out','system'], required: true },
  type:      { type: String, default: 'text' },
  body:      String,
  mediaUrl:  String,
  templateName: String,
  category:  String,                       // utility | marketing | authentication
  status:    { type: String, enum: ['queued','sent','delivered','read','failed'], default: 'queued' },
  error:     String,
  formAnswers: [{ k: String, v: String }],
  flowCta:     String,
  bot:         { type: Boolean, default: false },
  sentBy:    { ...oid, ref: 'User' }
}, stamps);
MessageSchema.index({ conversation: 1, createdAt: -1 });

/* ---------- Money. Feeds two of the six revenue levers. ---------- */
const EngagementSchema = new Schema({
  contact:  { ...oid, ref: 'Contact', required: true, index: true },
  fee:      { type: Number, default: 15000 },
  discount: { type: Number, default: 0 },
  tier:     { type: String, enum: ['Standard','Premium'], default: 'Standard' },
  multiProperty: { type: Boolean, default: false },
  hoursLogged:   { type: Number, default: 0 },
  directCosts:   { type: Number, default: 0 },
  signedAt:  Date,
  settledAt: Date
}, stamps);

/* ---------- Work ---------- */
const TaskSchema = new Schema({
  contact: { ...oid, ref: 'Contact', index: true },
  title:   { type: String, required: true },
  dueAt:   { type: Date, index: true },
  done:    { type: Boolean, default: false },
  assignee:{ ...oid, ref: 'User', index: true }
}, stamps);

const NoteSchema = new Schema({
  contact: { ...oid, ref: 'Contact', required: true, index: true },
  body:    { type: String, required: true },
  author:  { ...oid, ref: 'User', required: true }
}, stamps);

const CallSchema = new Schema({
  contact:  { ...oid, ref: 'Contact', required: true, index: true },
  direction:{ type: String, enum: ['Inbound','Outbound'], required: true },
  minutes:  { type: Number, required: true, min: 1 },
  note:     String,
  loggedBy: { ...oid, ref: 'User', required: true }
}, stamps);

const FileSchema = new Schema({
  contact: { ...oid, ref: 'Contact', required: true, index: true },
  name:    { type: String, required: true },
  kind:    String,
  size:    Number,
  url:     String,
  uploadedBy: { ...oid, ref: 'User' }
}, stamps);

const NpsResponseSchema = new Schema({
  contact:     { ...oid, ref: 'Contact', required: true, index: true },
  score:       { type: Number, min: 0, max: 10, required: true },
  comment:     String,
  sentAt:      Date,
  respondedAt: { type: Date, default: Date.now }
}, stamps);

/* ---------- Field level history. Never overwrite silently. ---------- */
const ChangeLogSchema = new Schema({
  contact: { ...oid, ref: 'Contact', required: true, index: true },
  field:   { type: String, required: true },
  from:    String,
  to:      String,
  source:  String,                 // 'Manual', 'Scoring engine, automatic', ...
  actor:   { ...oid, ref: 'User' }
}, stamps);

/* ---------- Audit trail. Append only. ---------- */
const AuditSchema = new Schema({
  actor:  { ...oid, ref: 'User', index: true },
  type:   { type: String, enum: ['Read','Write','Export','Deny','Auth','Admin'], required: true, index: true },
  action: { type: String, required: true },
  detail: String,
  ip:     String,
  at:     { type: Date, default: Date.now }
}, { timestamps: false });
// 12 month retention, required by the compliance specification
AuditSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });

/* ---------- Privacy ---------- */
const PrivacyRequestSchema = new Schema({
  contact: { ...oid, ref: 'Contact', index: true },
  type:    { type: String, enum: ['Access','Correction','Deletion','Opt-out','Complaint'], required: true },
  status:  { type: String, enum: ['New','In progress','Completed','Overdue'], default: 'New' },
  openedAt:{ type: Date, default: Date.now },
  dueAt:   Date,
  closedAt:Date,
  notes:   String
}, stamps);

const BreachSchema = new Schema({
  what:       { type: String, required: true },
  discoveredAt:{ type: Date, default: Date.now },
  dataInvolved: String,
  peopleAffected: Number,
  status:     { type: String, default: 'Assessing' },
  assessmentDueAt: Date,           // discoveredAt + 30 days, the NDB clock
  outcome:    String
}, stamps);

/* ---------- Templates, cached from the WABA ---------- */
const TemplateSchema = new Schema({
  name:     { type: String, required: true, unique: true },
  category: { type: String, enum: ['Utility','Marketing','Authentication'], required: true },
  status:   { type: String, enum: ['Approved','Pending','Rejected'], default: 'Pending' },
  language: { type: String, default: 'en' },
  body:     String,
  hasFlow:  { type: Boolean, default: false },
  rejectionReason: String,
  timesUsed:{ type: Number, default: 0 },
  lastUsedAt: Date
}, stamps);

/* ---------- Settings, one document ---------- */
/**
 * The revenue plan.
 *
 * A dashboard without a target reports what happened. It cannot say whether that
 * is good. Anchored on $1,000,000 of fees a year; the rest is derived from it.
 *
 * kind matters. A flow target is divided by time, so a 30 day target is the
 * annual figure times 30/365. A rate is not divided: 62 percent margin is 62
 * percent in any window. Getting this backwards is the classic dashboard bug.
 *
 * null means no target. That is a real state and reads as "Not set" rather than
 * as zero, which would make every actual look infinitely ahead.
 */
const PlanTargetSchema = new Schema({
  annual: { type: Number, default: null },
  kind:   { type: String, enum: ['flow','rate'], required: true },
  label:  String
}, { _id: false });

const SettingsSchema = new Schema({
  key: { type: String, default: 'default', unique: true },
  costPerHour: { type: Number, default: 95 },
  plan: {
    year:       { type: String, default: 'FY2026-27' },
    setBy:      { ...oid, ref: 'User' },
    setAt:      Date,
    revenue:    { type: PlanTargetSchema, default: () => ({ annual: 1000000, kind:'flow', label:'Revenue' }) },
    agreements: { type: PlanTargetSchema, default: () => ({ annual: 61,      kind:'flow', label:'Agreements signed' }) },
    avgFee:     { type: PlanTargetSchema, default: () => ({ annual: 16500,   kind:'rate', label:'Average dollar sale' }) },
    conversion: { type: PlanTargetSchema, default: () => ({ annual: 3.5,     kind:'rate', label:'Conversion' }) },
    retention:  { type: PlanTargetSchema, default: () => ({ annual: 60,      kind:'rate', label:'Retention' }) },
    perClient:  { type: PlanTargetSchema, default: () => ({ annual: 1.15,    kind:'rate', label:'Engagements per client' }) },
    margin:     { type: PlanTargetSchema, default: () => ({ annual: 62,      kind:'rate', label:'Profit margin' }) }
  },
  nps: { enabled: { type: Boolean, default: true }, daysAfterSettlement: { type: Number, default: 14 }, question: String },
  assignment: { roundRobin: { type: Boolean, default: true }, skipAway: { type: Boolean, default: true }, fallbackAgent: { ...oid, ref: 'User' } },
  businessHours: { type: Map, of: String, default: {} },
  afterHoursMessage: String,
  policyVersion: { type: String, default: 'v3' },
  sampleFlushed: { type: Boolean, default: false }
}, stamps);

/* ---------- Raw webhook payloads. Debug only, 90 day TTL. ---------- */
const WebhookEventSchema = new Schema({
  object:    String,
  payload:   Schema.Types.Mixed,
  signature: String,
  dedupeKey: { type: String, index: true, sparse: true },
  processed: { type: Boolean, default: false },
  error:     String,
  at:        { type: Date, default: Date.now }
}, { timestamps: false });
WebhookEventSchema.index({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

/**
 * A record of every backup run.
 *
 * Kept in the database on purpose. A backup log that lives only in the same
 * directory as the backups tells you nothing once that directory is gone, and the
 * first question after an incident is "when did the last one work".
 */
const BackupSchema = new Schema({
  startedAt:  { type: Date, required: true, index: true },
  finishedAt: Date,
  file:       String,
  bytes:      Number,
  documents:  Number,
  counts:     { type: Map, of: Number, default: {} },
  status:     { type: String, enum: ['running','ok','unverified','failed'], default: 'running', index: true },
  verified:   { type: Boolean, default: false },
  verifyNote: String,
  reason:     String,
  actor:      { ...oid, ref: 'User' },
  destinationPersistent: Boolean,
  warnings:   [String],
  error:      String
}, stamps);

/**
 * Job queue, in MongoDB.
 *
 * The earlier design used Redis and BullMQ. On a free Atlas tier with four agents
 * that is a second service to pay for and operate for no benefit. A collection with
 * a status field and an atomic findOneAndUpdate is a correct queue at this volume,
 * and it keeps the whole backend on one database.
 */
const JobSchema = new Schema({
  kind:      { type: String, required: true, index: true },
  payload:   Schema.Types.Mixed,
  status:    { type: String, enum: ['pending','running','done','failed'], default: 'pending', index: true },
  attempts:  { type: Number, default: 0 },
  lastError: String,
  runAfter:  { type: Date, default: Date.now, index: true },
  completedAt: Date
}, stamps);

module.exports = {
  User:           model('User', UserSchema),
  Group:          model('Group', GroupSchema),
  RefreshToken:   model('RefreshToken', RefreshTokenSchema),
  Contact:        model('Contact', ContactSchema),
  Conversation:   model('Conversation', ConversationSchema),
  Message:        model('Message', MessageSchema),
  Engagement:     model('Engagement', EngagementSchema),
  Task:           model('Task', TaskSchema),
  Note:           model('Note', NoteSchema),
  Call:           model('Call', CallSchema),
  File:           model('File', FileSchema),
  NpsResponse:    model('NpsResponse', NpsResponseSchema),
  ChangeLog:      model('ChangeLog', ChangeLogSchema),
  Audit:          model('Audit', AuditSchema),
  PrivacyRequest: model('PrivacyRequest', PrivacyRequestSchema),
  Breach:         model('Breach', BreachSchema),
  Template:       model('Template', TemplateSchema),
  Settings:       model('Settings', SettingsSchema),
  WebhookEvent:   model('WebhookEvent', WebhookEventSchema),
  Backup:         model('Backup', BackupSchema),
  Job:            model('Job', JobSchema),
  Form:           model('Form', new Schema({
    formId:       { type: String, required: true, unique: true, index: true },
    title:        { type: String, required: true, trim: true },
    description:  String,
    status:       { type: String, enum: ['draft','published','archived'], default: 'draft', index: true },
    version:      { type: Number, default: 1 },
    submissions:  { type: Number, default: 0 },
    medianTimeSecs:{ type: Number, default: 38 },
    metaFlowId:   String,
    fields: [{
      key:      { type: String, required: true },
      label:    { type: String, required: true },
      type:     { type: String, enum: ['radio','dropdown','text','textarea'], default: 'text' },
      required: { type: Boolean, default: true },
      hint:     String,
      opts:     [{ type: String }]
    }],
    createdBy:  { type: Schema.Types.ObjectId, ref: 'User' }
  }, { timestamps: true }))
};
