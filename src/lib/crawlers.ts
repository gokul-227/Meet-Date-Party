/**
 * Crawlers that collect text for AI training or sell SEO data. They bring no visitors and slow the site for members,
 * so they skip the single event pages. Search engines and AI search crawlers (OAI-SearchBot, ChatGPT-User,
 * Claude-SearchBot, PerplexityBot) are not listed: they send people here.
 */
export const BULK_CRAWLERS = ["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "meta-externalagent", "Amazonbot", "SemrushBot", "AhrefsBot", "MJ12bot", "DotBot", "DataForSeoBot"];
