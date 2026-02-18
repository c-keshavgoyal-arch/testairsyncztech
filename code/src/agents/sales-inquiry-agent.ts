export interface ConversationTurn {
  role?: string;
  text: string;
}

export type ConversationInput = string | string[] | ConversationTurn[];

export interface SalesInquiryClassification {
  isSalesInquiry: boolean;
  confidence: number;
  score: number;
  matchedSalesSignals: string[];
  matchedNonSalesSignals: string[];
  reason: string;
}

export interface SalesInquiryAgentOptions {
  threshold?: number;
}

interface WeightedSignal {
  label: string;
  pattern: RegExp;
  weight: number;
}

const SALES_SIGNALS: WeightedSignal[] = [
  { label: 'pricing', pattern: /\b(price|pricing|cost|how much)\b/i, weight: 3 },
  { label: 'quote request', pattern: /\b(quote|quotation|proposal)\b/i, weight: 3 },
  { label: 'demo request', pattern: /\b(demo|book a demo|schedule a demo)\b/i, weight: 3 },
  { label: 'trial interest', pattern: /\b(trial|pilot)\b/i, weight: 2 },
  { label: 'plan comparison', pattern: /\b(plan|plans|tier|enterprise)\b/i, weight: 2 },
  { label: 'purchase intent', pattern: /\b(buy|purchase|order|procure)\b/i, weight: 3 },
  { label: 'licensing questions', pattern: /\b(seat|seats|license|licenses|licensing)\b/i, weight: 2 },
  { label: 'discount negotiation', pattern: /\b(discount|volume pricing|bulk pricing|negotiat(e|ion))\b/i, weight: 2 },
  { label: 'contacting sales', pattern: /\b(talk to sales|contact sales|sales team)\b/i, weight: 3 },
];

const NON_SALES_SIGNALS: WeightedSignal[] = [
  { label: 'bug report', pattern: /\b(error|bug|issue|broken|not working|fails?|failure|crash)\b/i, weight: 3 },
  { label: 'incident response', pattern: /\b(outage|incident|downtime|latency)\b/i, weight: 3 },
  { label: 'debugging request', pattern: /\b(stack trace|exception|traceback|debug|troubleshoot)\b/i, weight: 3 },
  { label: 'authentication support', pattern: /\b(login|log in|password reset|cannot access)\b/i, weight: 2 },
  { label: 'cancellation request', pattern: /\b(cancel|cancellation|unsubscribe|refund)\b/i, weight: 2 },
  { label: 'general support', pattern: /\b(help me fix|support ticket|technical support)\b/i, weight: 2 },
];

const DEFAULT_THRESHOLD = 0.6;

function normalizeConversation(input: ConversationInput): string {
  if (typeof input === 'string') {
    return input.trim().toLowerCase();
  }

  if (input.length === 0) {
    return '';
  }

  const lines: string[] = [];

  for (const item of input) {
    if (typeof item === 'string') {
      lines.push(item);
      continue;
    }

    const rolePrefix = item.role ? `${item.role}: ` : '';
    lines.push(`${rolePrefix}${item.text}`);
  }

  return lines.join('\n').trim().toLowerCase();
}

function scoreSignals(text: string, signals: WeightedSignal[]): { score: number; labels: string[] } {
  let score = 0;
  const labels: string[] = [];

  for (const signal of signals) {
    if (!signal.pattern.test(text)) {
      continue;
    }

    score += signal.weight;
    labels.push(signal.label);
  }

  return { score, labels };
}

function toConfidence(score: number): number {
  // Use a sigmoid to keep confidence between 0 and 1.
  const confidence = 1 / (1 + Math.exp(-(score / 2)));
  return Math.round(confidence * 100) / 100;
}

function buildReason(
  isSalesInquiry: boolean,
  salesSignals: string[],
  nonSalesSignals: string[],
): string {
  if (isSalesInquiry) {
    if (nonSalesSignals.length > 0) {
      return `Conversation includes mixed intent, but sales signals are stronger (${salesSignals.join(', ')}).`;
    }

    return `Conversation looks like a sales inquiry based on signals: ${salesSignals.join(', ')}.`;
  }

  if (nonSalesSignals.length > 0 && salesSignals.length === 0) {
    return `Conversation appears to be support-oriented (${nonSalesSignals.join(', ')}), not a sales inquiry.`;
  }

  if (nonSalesSignals.length > 0) {
    return `Conversation includes sales terms, but non-sales signals are stronger (${nonSalesSignals.join(', ')}).`;
  }

  return 'Conversation does not contain strong sales intent signals.';
}

export class SalesInquiryAgent {
  private readonly threshold: number;

  constructor(options: SalesInquiryAgentOptions = {}) {
    this.threshold = options.threshold ?? DEFAULT_THRESHOLD;
  }

  classifyConversation(input: ConversationInput): SalesInquiryClassification {
    const normalizedConversation = normalizeConversation(input);

    if (!normalizedConversation) {
      return {
        isSalesInquiry: false,
        confidence: 0,
        score: 0,
        matchedSalesSignals: [],
        matchedNonSalesSignals: [],
        reason: 'Conversation is empty.',
      };
    }

    const sales = scoreSignals(normalizedConversation, SALES_SIGNALS);
    const nonSales = scoreSignals(normalizedConversation, NON_SALES_SIGNALS);
    const score = sales.score - nonSales.score;
    const confidence = toConfidence(score);
    const isSalesInquiry = sales.score > 0 && confidence >= this.threshold;

    return {
      isSalesInquiry,
      confidence,
      score,
      matchedSalesSignals: sales.labels,
      matchedNonSalesSignals: nonSales.labels,
      reason: buildReason(isSalesInquiry, sales.labels, nonSales.labels),
    };
  }
}

export function isSalesInquiry(input: ConversationInput, options?: SalesInquiryAgentOptions): boolean {
  const agent = new SalesInquiryAgent(options);
  return agent.classifyConversation(input).isSalesInquiry;
}
