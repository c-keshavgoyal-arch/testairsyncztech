import { isSalesInquiry, SalesInquiryAgent } from '../src/agents/sales-inquiry-agent';

describe('SalesInquiryAgent', () => {
  it('classifies clear sales intent as a sales inquiry', () => {
    const agent = new SalesInquiryAgent();

    const result = agent.classifyConversation(
      'Hi team, we want enterprise pricing for 150 seats and would like to schedule a demo this week.',
    );

    expect(result.isSalesInquiry).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(0.6);
    expect(result.matchedSalesSignals).toEqual(expect.arrayContaining(['pricing', 'demo request', 'plan comparison']));
  });

  it('classifies troubleshooting conversations as non-sales', () => {
    const agent = new SalesInquiryAgent();

    const result = agent.classifyConversation(
      'Our app throws an exception on login and keeps crashing. Please help us debug this issue.',
    );

    expect(result.isSalesInquiry).toBe(false);
    expect(result.matchedNonSalesSignals).toEqual(
      expect.arrayContaining(['bug report', 'debugging request', 'authentication support']),
    );
  });

  it('handles mixed intent and returns non-sales when support outweighs sales', () => {
    const agent = new SalesInquiryAgent();

    const result = agent.classifyConversation(
      'Can I get a quote? Also production is down, we have an outage and this stack trace needs troubleshooting immediately.',
    );

    expect(result.matchedSalesSignals).toContain('quote request');
    expect(result.matchedNonSalesSignals).toEqual(expect.arrayContaining(['incident response', 'debugging request']));
    expect(result.isSalesInquiry).toBe(false);
  });

  it('supports role-based multi-turn conversation input', () => {
    const agent = new SalesInquiryAgent();

    const result = agent.classifyConversation([
      { role: 'user', text: 'We are evaluating tools for our company.' },
      { role: 'user', text: 'Could your sales team share annual pricing and discount options?' },
    ]);

    expect(result.isSalesInquiry).toBe(true);
    expect(result.matchedSalesSignals).toEqual(expect.arrayContaining(['pricing', 'discount negotiation']));
  });

  it('returns empty-conversation classification for blank input', () => {
    const agent = new SalesInquiryAgent();

    const result = agent.classifyConversation('   ');

    expect(result.isSalesInquiry).toBe(false);
    expect(result.confidence).toBe(0);
    expect(result.reason).toBe('Conversation is empty.');
  });

  it('exposes a helper for quick boolean classification', () => {
    const result = isSalesInquiry('Can we buy 50 licenses and book a demo?');
    expect(result).toBe(true);
  });
});
