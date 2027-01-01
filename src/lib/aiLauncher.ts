export type AiProviderId = "chatgpt" | "claude" | "perplexity";

interface AiProviderConfig {
  id: AiProviderId;
  label: string;
  baseUrl: string;
  queryParam: string;
}

export interface AiLaunchLink {
  id: AiProviderId;
  label: string;
  href: string;
  withinBudget: boolean;
}

export const MAX_AI_URL_LENGTH = 2048;

const AI_PROVIDERS: readonly AiProviderConfig[] = [
  {
    id: "chatgpt",
    label: "ChatGPT",
    baseUrl: "https://chatgpt.com/",
    queryParam: "q",
  },
  {
    id: "claude",
    label: "Claude",
    baseUrl: "https://claude.ai/new",
    queryParam: "q",
  },
  {
    id: "perplexity",
    label: "Perplexity",
    baseUrl: "https://www.perplexity.ai/search",
    queryParam: "q",
  },
];

export function buildAiLaunchLinks(payload: string): AiLaunchLink[] {
  return AI_PROVIDERS.map((provider) => {
    const url = new URL(provider.baseUrl);
    url.searchParams.set(provider.queryParam, payload);
    const fullHref = url.href;
    const withinBudget = fullHref.length <= MAX_AI_URL_LENGTH;
    return {
      id: provider.id,
      label: provider.label,
      href: withinBudget ? fullHref : provider.baseUrl,
      withinBudget,
    };
  });
}
