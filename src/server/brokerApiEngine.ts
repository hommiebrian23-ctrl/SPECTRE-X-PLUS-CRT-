import dns from 'dns/promises';
import net from 'net';
import type { BrokerApiConfig, BrokerApiProvider, MT5Account, Position, RobotId } from '../types/index.ts';

export const PROVIDER_PRESETS: Record<
  BrokerApiProvider,
  Omit<BrokerApiConfig, 'hasApiKey' | 'maskedApiKey' | 'lastSyncAt' | 'lastSyncStatus' | 'lastSyncMessage'>
> = {
  tickerall: {
    provider: 'tickerall',
    providerLabel: 'TickerAll Cloud API',
    dashboardUrl: 'https://tickerall.com/dashboard/accounts',
    baseUrl: 'https://api.tickerall.com',
    clientApiUrl: '',
    accountsEndpoint: '/v1/accounts',
    sessionsEndpoint: '/v1/sessions',
    positionsEndpoint: '/v1/accounts/{accountId}/positions',
    ordersEndpoint: '/v1/accounts/{accountId}/orders',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    demoOnlyTesting: true,
  },
  metaapi: {
    provider: 'metaapi',
    providerLabel: 'MetaApi Cloud',
    dashboardUrl: 'https://app.metaapi.cloud/accounts',
    baseUrl: 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai',
    clientApiUrl: 'https://mt-client-api-v1.london.agiliumtrade.ai',
    accountsEndpoint: '/users/current/accounts',
    sessionsEndpoint: '/users/current/accounts',
    positionsEndpoint: '/users/current/accounts/{accountId}/positions',
    ordersEndpoint: '/users/current/accounts/{accountId}/trade',
    authHeaderName: 'auth-token',
    authPrefix: '',
    demoOnlyTesting: false,
  },
  custom: {
    provider: 'custom',
    providerLabel: 'Custom Broker API',
    dashboardUrl: 'https://tickerall.com/dashboard/accounts',
    baseUrl: 'https://api.tickerall.com',
    clientApiUrl: '',
    accountsEndpoint: '/v1/accounts',
    sessionsEndpoint: '/v1/sessions',
    positionsEndpoint: '/v1/accounts/{accountId}/positions',
    ordersEndpoint: '/v1/accounts/{accountId}/orders',
    authHeaderName: 'Authorization',
    authPrefix: 'Bearer ',
    demoOnlyTesting: false,
  },
};

function isPrivateOrBlockedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(p => !Number.isInteger(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function isPrivateOrBlockedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // Unique local fc00::/7
  if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (normalized.startsWith('::ffff:')) {
    const mappedV4 = normalized.slice(7);
    if (net.isIPv4(mappedV4)) return isPrivateOrBlockedIPv4(mappedV4);
  }
  return false;
}

export function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateOrBlockedIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateOrBlockedIPv6(ip);
  return true;
}

/**
 * Validates that an outbound API URL is strictly HTTPS and resolves only to public internet IPs.
 */
export async function assertSafeOutboundHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid API URL format. Provide a full https:// URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS endpoints are permitted for external broker API calls.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded URL credentials are not allowed; use the API Key field instead.');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    throw new Error('Private, loopback, and internal hostnames are blocked.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Private or link-local IP addresses are blocked.');
    }
    return parsed;
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve broker API host "${host}". Check the URL or network connectivity.`);
  }

  if (!addresses || addresses.length === 0) {
    throw new Error(`No DNS records found for "${host}".`);
  }

  for (const record of addresses) {
    if (isBlockedIp(record.address)) {
      throw new Error(`Resolved address for "${host}" points to a blocked internal/private range.`);
    }
  }

  return parsed;
}

/**
 * Validates user-facing links (APK download URL, GitHub URL, Dashboard URL) to block unsafe URI schemes.
 */
export function validateSafeExternalOrRelativeUrl(rawUrl: string, allowRelative = false): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL must be a valid https:// address.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL must use the https:// protocol.');
  }
  return parsed.toString();
}

function sanitizeHeaderName(name: string): string {
  const cleaned = String(name || 'Authorization').trim();
  if (!/^[A-Za-z0-9-]+$/.test(cleaned)) {
    throw new Error('Invalid HTTP authentication header name.');
  }
  return cleaned;
}

function buildEndpointUrl(baseUrl: string, endpointTemplate: string, replacements?: Record<string, string>): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  let pathPart = (endpointTemplate || '').trim();
  if (replacements) {
    for (const [k, v] of Object.entries(replacements)) {
      pathPart = pathPart.replaceAll(`{${k}}`, encodeURIComponent(v));
    }
  }
  if (pathPart.startsWith('https://')) {
    return pathPart;
  }
  if (!pathPart.startsWith('/')) {
    pathPart = '/' + pathPart;
  }
  return `${cleanBase}${pathPart}`;
}

export async function secureProviderFetch(
  targetUrl: string,
  config: BrokerApiConfig,
  apiKey: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<{ ok: boolean; status: number; data: any; rawText: string; latencyMs: number }> {
  const parsedUrl = await assertSafeOutboundHttpsUrl(targetUrl);
  const headerName = sanitizeHeaderName(config.authHeaderName);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  if (apiKey) {
    headers[headerName] = `${config.authPrefix || ''}${apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10000);
  const startedAt = Date.now();

  try {
    const res = await fetch(parsedUrl.toString(), {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      redirect: 'error',
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;
    const rawText = await res.text();
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = { raw: rawText.slice(0, 400) };
    }
    return { ok: res.ok, status: res.status, data, rawText, latencyMs };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`Broker API request timed out after ${(options.timeoutMs ?? 10000) / 1000}s.`);
    }
    throw new Error(err?.message || 'Failed to connect to broker API endpoint.');
  } finally {
    clearTimeout(timer);
  }
}

function extractArrayFromPayload(payload: any, keys: string[]): any[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(payload[k])) return payload[k];
  }
  if (payload.data && typeof payload.data === 'object') {
    if (Array.isArray(payload.data)) return payload.data;
    for (const k of keys) {
      if (Array.isArray(payload.data[k])) return payload.data[k];
    }
  }
  return [];
}

function inferAccountType(raw: any): 'DEMO' | 'LIVE' {
  const modeStr = String(
    raw.accountType ?? raw.account_type ?? raw.type ?? raw.environment ?? raw.tradeMode ?? ''
  ).toUpperCase();
  if (modeStr.includes('LIVE') || modeStr.includes('REAL')) return 'LIVE';
  if (modeStr.includes('DEMO') || modeStr.includes('PAPER') || modeStr.includes('PRACTICE')) return 'DEMO';
  if (raw.isDemo === true || raw.demo === true) return 'DEMO';
  if (raw.isDemo === false || raw.demo === false) return 'LIVE';
  const serverStr = String(raw.server || raw.brokerServer || '').toLowerCase();
  if (serverStr.includes('demo') || serverStr.includes('trial') || serverStr.includes('practice')) return 'DEMO';
  return 'DEMO';
}

function normalizeProviderAccount(
  raw: any,
  provider: BrokerApiProvider,
  latencyMs: number
): MT5Account | null {
  if (!raw || typeof raw !== 'object') return null;
  const externalId = String(raw.accountId ?? raw.account_id ?? raw._id ?? raw.id ?? '').trim();
  const login = String(raw.login ?? raw.accountNumber ?? raw.account_number ?? externalId).trim();
  if (!login) return null;

  const broker = String(raw.broker ?? raw.company ?? raw.brokerName ?? raw.platform ?? provider.toUpperCase()).trim();
  const server = String(raw.server ?? raw.brokerServer ?? raw.serverName ?? `${provider}-cloud`).trim();
  const accountType = inferAccountType(raw);
  const balance = Number(raw.balance ?? raw.accountBalance ?? raw.summary?.balance ?? 0);
  const equity = Number(raw.equity ?? raw.accountEquity ?? raw.summary?.equity ?? balance);
  const margin = Number(raw.margin ?? raw.summary?.margin ?? 0);
  const freeMargin = Number(raw.freeMargin ?? raw.free_margin ?? raw.summary?.freeMargin ?? Math.max(0, equity - margin));
  const profit = Number(raw.profit ?? raw.floatingProfit ?? raw.unrealizedPnl ?? Number((equity - balance).toFixed(2)));
  const leverage = Number(raw.leverage ?? 100);
  const currency = String(raw.currency ?? 'USD').toUpperCase();

  const rawState = String(raw.connectionStatus ?? raw.connection_status ?? raw.state ?? raw.status ?? '').toLowerCase();
  const explicitlyOffline = rawState.includes('disconnect') || rawState.includes('offline') || rawState.includes('error') || rawState.includes('undeploy');
  const hasValidNumbers = Number.isFinite(balance) && balance >= 0 && Number.isFinite(equity) && equity >= 0;
  const isVerifiedOnline = hasValidNumbers && !explicitlyOffline;

  return {
    id: `cloud-${provider}-${externalId || login}`,
    externalAccountId: externalId || login,
    provider,
    name: String(raw.name || raw.label || `${broker} #${login}`),
    broker,
    login,
    server,
    accountType,
    currency,
    status: isVerifiedOnline ? 'connected' : 'disconnected',
    balance: Number.isFinite(balance) ? Number(balance.toFixed(2)) : 0,
    equity: Number.isFinite(equity) ? Number(equity.toFixed(2)) : 0,
    margin: Number.isFinite(margin) ? Number(margin.toFixed(2)) : 0,
    freeMargin: Number.isFinite(freeMargin) ? Number(freeMargin.toFixed(2)) : 0,
    marginLevel: margin > 0 ? Number(((equity / margin) * 100).toFixed(2)) : 0,
    leverage: Number.isFinite(leverage) && leverage > 0 ? leverage : 100,
    profit: Number.isFinite(profit) ? Number(profit.toFixed(2)) : 0,
    lastHeartbeat: new Date().toISOString(),
    pingMs: Math.max(1, latencyMs),
    terminalOnline: isVerifiedOnline,
    brokerVerified: isVerifiedOnline,
    verificationStatus: isVerifiedOnline ? 'verified' : 'unverified',
    verificationError: isVerifiedOnline ? undefined : `Cloud account state reported as "${rawState || 'offline'}".`,
  };
}

function normalizeProviderPosition(raw: any, account: MT5Account): Position | null {
  if (!raw || typeof raw !== 'object') return null;
  const externalPositionId = String(raw.id ?? raw.positionId ?? raw.position_id ?? raw.ticket ?? '').trim();
  const numericTicket = Number(raw.ticket ?? raw.id ?? externalPositionId.replace(/\D/g, '')) || Math.floor(Math.random() * 900000 + 100000);
  const symbol = String(raw.symbol ?? '').trim();
  if (!symbol) return null;

  const sideRaw = String(raw.type ?? raw.side ?? 'BUY').toUpperCase();
  const type: 'BUY' | 'SELL' = sideRaw.includes('SELL') ? 'SELL' : 'BUY';
  const lots = Number(raw.volume ?? raw.lots ?? raw.size ?? 0.01);
  const openPrice = Number(raw.openPrice ?? raw.open_price ?? raw.priceOpen ?? raw.entryPrice ?? 0);
  const currentPrice = Number(raw.currentPrice ?? raw.current_price ?? raw.priceCurrent ?? openPrice);
  const sl = Number(raw.stopLoss ?? raw.stop_loss ?? raw.sl ?? 0);
  const tp = Number(raw.takeProfit ?? raw.take_profit ?? raw.tp ?? 0);
  const profit = Number(raw.profit ?? raw.unrealizedProfit ?? raw.pnl ?? 0);
  const swap = Number(raw.swap ?? 0);
  const magic = Number(raw.magic ?? raw.magicNumber ?? 888101);
  const robotId: RobotId = magic === 888102 ? 'straddle_ai' : magic === 888103 ? 'ema_ai' : 'crt_ai';

  return {
    ticket: numericTicket,
    externalPositionId: externalPositionId || String(numericTicket),
    accountId: account.id,
    accountType: account.accountType,
    symbol,
    type,
    lots: Number.isFinite(lots) ? lots : 0.01,
    openPrice: Number.isFinite(openPrice) ? openPrice : 0,
    currentPrice: Number.isFinite(currentPrice) ? currentPrice : 0,
    sl: Number.isFinite(sl) ? sl : 0,
    tp: Number.isFinite(tp) ? tp : 0,
    profit: Number.isFinite(profit) ? Number(profit.toFixed(2)) : 0,
    swap: Number.isFinite(swap) ? Number(swap.toFixed(2)) : 0,
    openTime: String(raw.time ?? raw.openTime ?? raw.open_time ?? new Date().toISOString()),
    robotId,
    magicNumber: magic,
    comment: String(raw.comment ?? ''),
    pips: Number(raw.pips ?? 0),
  };
}

export async function fetchAccountsFromProvider(
  config: BrokerApiConfig,
  apiKey: string
): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  accounts: MT5Account[];
  message: string;
}> {
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      latencyMs: 0,
      accounts: [],
      message: `No API key configured for ${config.providerLabel}. Add your API key in the Admin Console (or BROKER_API_KEY secret).`,
    };
  }

  const url = buildEndpointUrl(config.baseUrl, config.accountsEndpoint);
  const res = await secureProviderFetch(url, config, apiKey, { method: 'GET' });

  if (!res.ok) {
    const errDetail = res.data?.message || res.data?.error || `HTTP ${res.status}`;
    return {
      ok: false,
      status: res.status,
      latencyMs: res.latencyMs,
      accounts: [],
      message: `${config.providerLabel} returned HTTP ${res.status}: ${errDetail}`,
    };
  }

  const rawList = extractArrayFromPayload(res.data, ['accounts', 'items', 'results', 'sessions']);
  const normalized: MT5Account[] = [];

  for (const item of rawList) {
    let enriched = item;
    // For MetaApi, fetch live balance/equity from client API when deployed
    if (config.provider === 'metaapi' && config.clientApiUrl && item?._id) {
      try {
        const infoUrl = buildEndpointUrl(
          config.clientApiUrl,
          '/users/current/accounts/{accountId}/account-information',
          { accountId: String(item._id) }
        );
        const infoRes = await secureProviderFetch(infoUrl, config, apiKey, { method: 'GET', timeoutMs: 6000 });
        if (infoRes.ok && infoRes.data && typeof infoRes.data === 'object') {
          enriched = { ...item, ...infoRes.data };
        }
      } catch {
        // Keep provisioning record if client-api region differs or account is deploying
      }
    }

    const acc = normalizeProviderAccount(enriched, config.provider, res.latencyMs);
    if (acc) {
      if (config.demoOnlyTesting && acc.accountType !== 'DEMO') {
        continue;
      }
      normalized.push(acc);
    }
  }

  return {
    ok: true,
    status: res.status,
    latencyMs: res.latencyMs,
    accounts: normalized,
    message:
      normalized.length > 0
        ? `Synced ${normalized.length} real ${config.demoOnlyTesting ? 'DEMO ' : ''}account(s) from ${config.providerLabel} (${res.latencyMs}ms).`
        : `Connected to ${config.providerLabel} (${res.latencyMs}ms), but 0 matching accounts were returned. Add an account in ${config.dashboardUrl} or connect one below.`,
  };
}

export async function fetchPositionsFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account
): Promise<Position[]> {
  if (!apiKey || !account.externalAccountId) return [];
  const baseForPositions =
    config.provider === 'metaapi' && config.clientApiUrl ? config.clientApiUrl : config.baseUrl;
  const url = buildEndpointUrl(baseForPositions, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });

  const res = await secureProviderFetch(url, config, apiKey, { method: 'GET', timeoutMs: 8000 });
  if (!res.ok) return [];
  const rawList = extractArrayFromPayload(res.data, ['positions', 'openPositions', 'items']);
  return rawList
    .map(item => normalizeProviderPosition(item, account))
    .filter((p): p is Position => p !== null);
}

export async function connectBrokerAccountViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  input: {
    name: string;
    broker: string;
    login: string;
    password: string;
    server: string;
    accountType: 'DEMO' | 'LIVE';
    currency: string;
    leverage: number;
    externalAccountId?: string;
  }
): Promise<{ ok: boolean; account?: MT5Account; error?: string }> {
  if (!apiKey) {
    return {
      ok: false,
      error: `Configure your ${config.providerLabel} API key in the Admin Console before connecting broker accounts.`,
    };
  }

  // If the user supplied an existing cloud accountId from TickerAll / MetaApi dashboard, verify it directly
  if (input.externalAccountId) {
    const directUrl = buildEndpointUrl(
      config.provider === 'metaapi' && config.clientApiUrl ? config.clientApiUrl : config.baseUrl,
      config.provider === 'metaapi'
        ? '/users/current/accounts/{accountId}/account-information'
        : `${config.accountsEndpoint.replace(/\/+$/, '')}/{accountId}`,
      { accountId: input.externalAccountId }
    );
    const res = await secureProviderFetch(directUrl, config, apiKey, { method: 'GET' });
    if (!res.ok) {
      const detail = res.data?.message || res.data?.error || `HTTP ${res.status}`;
      return {
        ok: false,
        error: `${config.providerLabel} could not verify account ID "${input.externalAccountId}": ${detail}`,
      };
    }
    const payload = res.data?.account || res.data?.data || res.data;
    const normalized = normalizeProviderAccount(
      {
        ...payload,
        accountId: input.externalAccountId,
        name: input.name || payload?.name,
        broker: payload?.broker || input.broker,
        login: payload?.login || input.login,
        server: payload?.server || input.server,
        accountType: payload?.accountType || input.accountType,
      },
      config.provider,
      res.latencyMs
    );
    if (!normalized) {
      return { ok: false, error: `${config.providerLabel} returned an unrecognized account payload.` };
    }
    return { ok: true, account: normalized };
  }

  // Otherwise start a new cloud session on TickerAll / MetaApi / Custom API using broker login credentials
  const sessionUrl = buildEndpointUrl(config.baseUrl, config.sessionsEndpoint);
  const body =
    config.provider === 'metaapi'
      ? {
          name: input.name,
          type: 'cloud',
          login: input.login,
          password: input.password,
          server: input.server,
          platform: 'mt5',
          magic: 888101,
        }
      : {
          name: input.name,
          broker: input.broker,
          login: input.login,
          password: input.password,
          server: input.server,
          platform: 'mt5',
          accountType: input.accountType,
        };

  const res = await secureProviderFetch(sessionUrl, config, apiKey, { method: 'POST', body });
  if (!res.ok) {
    const detail = res.data?.message || res.data?.error || `HTTP ${res.status}`;
    return {
      ok: false,
      error: `${config.providerLabel} rejected broker session (${res.status}): ${detail}`,
    };
  }

  const created = res.data?.account || res.data?.session || res.data?.data || res.data;
  const normalized = normalizeProviderAccount(
    {
      ...created,
      name: input.name,
      broker: created?.broker || input.broker,
      login: created?.login || input.login,
      server: created?.server || input.server,
      accountType: created?.accountType || input.accountType,
      currency: created?.currency || input.currency,
      leverage: created?.leverage || input.leverage,
    },
    config.provider,
    res.latencyMs
  );

  if (!normalized) {
    return { ok: false, error: `${config.providerLabel} session response did not include account details.` };
  }

  return { ok: true, account: normalized };
}

export async function closePositionViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  position: Position
): Promise<{ ok: boolean; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, error: 'Missing cloud API key or external account ID.' };
  }
  const posId = position.externalPositionId || String(position.ticket);

  if (config.provider === 'metaapi') {
    const base = config.clientApiUrl || config.baseUrl;
    const url = buildEndpointUrl(base, config.ordersEndpoint, { accountId: account.externalAccountId });
    const res = await secureProviderFetch(url, config, apiKey, {
      method: 'POST',
      body: { actionType: 'POSITION_CLOSE_ID', positionId: posId },
    });
    return res.ok
      ? { ok: true }
      : { ok: false, error: res.data?.message || `MetaApi close failed (HTTP ${res.status})` };
  }

  const basePosUrl = buildEndpointUrl(config.baseUrl, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });
  const closeUrl = `${basePosUrl.replace(/\/+$/, '')}/${encodeURIComponent(posId)}`;
  const res = await secureProviderFetch(closeUrl, config, apiKey, { method: 'DELETE' });
  return res.ok
    ? { ok: true }
    : { ok: false, error: res.data?.message || `${config.providerLabel} close failed (HTTP ${res.status})` };
}

export async function modifyPositionViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  position: Position,
  sl: number,
  tp: number
): Promise<{ ok: boolean; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, error: 'Missing cloud API key or external account ID.' };
  }
  const posId = position.externalPositionId || String(position.ticket);

  if (config.provider === 'metaapi') {
    const base = config.clientApiUrl || config.baseUrl;
    const url = buildEndpointUrl(base, config.ordersEndpoint, { accountId: account.externalAccountId });
    const res = await secureProviderFetch(url, config, apiKey, {
      method: 'POST',
      body: { actionType: 'POSITION_MODIFY', positionId: posId, stopLoss: sl, takeProfit: tp },
    });
    return res.ok
      ? { ok: true }
      : { ok: false, error: res.data?.message || `MetaApi modify failed (HTTP ${res.status})` };
  }

  const basePosUrl = buildEndpointUrl(config.baseUrl, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });
  const modUrl = `${basePosUrl.replace(/\/+$/, '')}/${encodeURIComponent(posId)}`;
  const res = await secureProviderFetch(modUrl, config, apiKey, {
    method: 'PATCH',
    body: { stopLoss: sl, takeProfit: tp },
  });
  return res.ok
    ? { ok: true }
    : { ok: false, error: res.data?.message || `${config.providerLabel} modify failed (HTTP ${res.status})` };
}
