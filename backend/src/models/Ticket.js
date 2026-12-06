const mongoose = require('mongoose');
const Counter = require('./Counter');
const { computeSlaDueAt } = require('../utils/sla');
const {
  SOURCES,
  PRIORITIES,
  SENTIMENTS,
  TICKET_STATUSES,
  CATEGORIES,
  CLOSED_STATUSES,
} = require('../utils/constants');

const { Schema } = mongoose;

const messageSchema = new Schema(
  {
    from: { type: String, required: true }, // 'customer', 'agent', 'ai', 'system' (assignment history) or an email address
    body: { type: String, required: true },
    sentAt: { type: Date, default: Date.now },
    messageId: { type: String }, // email Message-ID, used for reply threading
  },
  { _id: false }
);

const correctionSchema = new Schema(
  {
    originalCategory: { type: String },
    correctedCategory: { type: String, enum: CATEGORIES },
    correctedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    correctedAt: { type: Date },
  },
  { _id: false }
);

// What the automation pipeline did with the ticket (services/pipeline.js)
const automationSchema = new Schema(
  {
    // queued -> running -> done. Only tickets created by intake get 'queued'.
    state: { type: String, enum: ['queued', 'running', 'done'] },
    startedAt: { type: Date },
    finishedAt: { type: Date },
    mlCategory: { type: String }, // raw label from the ML model, before mapping to CATEGORIES
    route: { type: String, enum: ['auto_reply', 'review', 'escalate'] },
    reason: { type: String }, // human-readable routing reason
    draftSource: { type: String, enum: ['kb', 'llm'] },
    kbEntryId: { type: String },
    issues: { type: [String], default: undefined }, // steps that failed (ML down, LLM error, send failed...)
    // Agent decision on the draft
    reviewAction: { type: String, enum: ['approved', 'edited', 'rejected', 'escalated', 'manual_reply'] },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { _id: false }
);

const ticketSchema = new Schema(
  {
    ticketNumber: { type: String, unique: true },
    source: { type: String, enum: SOURCES, required: true },
    customerName: { type: String, trim: true, maxlength: 120 },
    customerEmail: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true, trim: true, maxlength: 300 },
    body: { type: String, required: true, maxlength: 20000 },
    messageId: { type: String }, // email Message-ID, unique index below
    language: { type: String, default: 'en' },

    // ML classification
    category: { type: String, enum: CATEGORIES },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    sentiment: { type: String, enum: SENTIMENTS },
    confidence: { type: Number, min: 0, max: 1 },
    keywordsHighlighted: { type: [String], default: [] },

    status: { type: String, enum: TICKET_STATUSES, default: 'new' },
    replyDraft: { type: String },
    replySent: { type: String }, // final reply text actually sent
    team: { type: Schema.Types.ObjectId, ref: 'Team' }, // handles the category (set by the pipeline)
    assignedTo: { type: Schema.Types.ObjectId, ref: 'User' },
    agentCorrection: { type: correctionSchema },
    similarTicketIds: [{ type: Schema.Types.ObjectId, ref: 'Ticket' }],
    automation: { type: automationSchema },

    slaDueAt: { type: Date },
    firstResponseAt: { type: Date },
    escalatedAt: { type: Date }, // first time the ticket was escalated; kept after it's resolved
    resolvedAt: { type: Date },
    conversation: { type: [messageSchema], default: [] },
  },
  { timestamps: true }
);

// Dedupe emails; feedback tickets have no messageId so they're skipped
ticketSchema.index(
  { messageId: 1 },
  { unique: true, partialFilterExpression: { messageId: { $type: 'string' } } }
);
ticketSchema.index({ 'conversation.messageId': 1 });
ticketSchema.index({ status: 1, createdAt: -1 });
ticketSchema.index({ createdAt: -1 }); // analytics date ranges
ticketSchema.index({ category: 1, createdAt: -1 });
ticketSchema.index({ team: 1, status: 1, createdAt: -1 });
ticketSchema.index({ assignedTo: 1, status: 1 });
ticketSchema.index({ slaDueAt: 1, status: 1 });
ticketSchema.index({ 'automation.state': 1 }, { sparse: true });
ticketSchema.index({ status: 1, resolvedAt: -1 }); // similar-ticket candidates

// Assign TKT-#### on first save
ticketSchema.pre('validate', async function assignNumber() {
  if (this.isNew && !this.ticketNumber) {
    const seq = await Counter.next('ticketNumber', 1000);
    this.ticketNumber = `TKT-${seq}`;
  }
});

// Keep SLA and lifecycle timestamps consistent
ticketSchema.pre('save', function lifecycle() {
  const start = this.createdAt || new Date();

  if (this.isNew || this.isModified('priority')) {
    this.slaDueAt = computeSlaDueAt(this.priority, start);
  }
  if (this.isModified('replySent') && this.replySent && !this.firstResponseAt) {
    this.firstResponseAt = new Date();
  }
  if (this.isModified('status')) {
    if (this.status === 'escalated' && !this.escalatedAt) this.escalatedAt = this.isNew ? start : new Date();
    if (CLOSED_STATUSES.includes(this.status) && !this.resolvedAt) this.resolvedAt = new Date();
    if (!CLOSED_STATUSES.includes(this.status)) this.resolvedAt = undefined;
  }
});

ticketSchema.set('toJSON', { versionKey: false });

module.exports = mongoose.model('Ticket', ticketSchema);
