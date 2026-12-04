import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import type {
  BrokerApiConfig,
  BrokerApiProvider,
  MT5Account,
  MTPlatform,
  OHLCCandle,
  Position,
  RobotId,
  TerminalType,
} from '../types/index.ts';

export const TICKERALL_BASE_URL = 'https://api.tickerall.com';
export const TICKERALL_DASHBOARD_URL = 'https://tickerall.com/dashboard/accounts';

export const PROVIDER_PRESETS: Record<
  BrokerApiProvider,
  Omit<BrokerApiConfig, 'hasApiKey' | 'hasEnvApiKey' | 'maskedApiKey' | 'lastSyncAt' | 'lastSyncStatus' | 'lastSyncMessage'>
> = {
  tickerall: {
    provider: 'tickerall',
    providerLabel: 'TickerAll Cloud API',
    dashboardUrl: TICKERALL_DASHBOARD_URL,
    baseUrl: TICKERALL_BASE_URL,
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
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrBlockedIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::1' || normalized === '::') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true;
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
    throw new Error('Embedded URL credentials are not allowed; use TICKERALL_API_KEY instead.');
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
    throw new Error(`Could not resolve TickerAll API host "${host}". Check network connectivity.`);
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

function buildEndpointUrl(baseUrl: string, endpointTemplate: string, replacements?: Record<string, string>): string {
  const cleanBase = (baseUrl || TICKERALL_BASE_URL).replace(/\/+$/, '');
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

export interface TickerAllErrorInfo {
  status: number;
  code: string;
  message: string;
  formatted: string;
}

/**
 * Parses actual TickerAll HTTP status, error code, message, and field validation issues.
 * Never swallows useful upstream details or echoes secrets.
 */
export function parseTickerAllError(status: number, data: any, rawText: string): TickerAllErrorInfo {
  let code = '';
  let message = '';
  const extraDetails: string[] = [];

  if (data && typeof data === 'object') {
    if (typeof data.code === 'string' && data.code.trim()) {
      code = data.code.trim();
    } else if (typeof data.error === 'string' && data.error.trim()) {
      code = data.error.trim();
    } else if (data.error && typeof data.error === 'object' && typeof data.error.code === 'string') {
      code = data.error.code.trim();
    }

    if (typeof data.message === 'string' && data.message.trim()) {
      message = data.message.trim();
    } else if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string') {
      message = data.error.message.trim();
    } else if (typeof data.detail === 'string' && data.detail.trim()) {
      message = data.detail.trim();
    } else if (typeof data.reason === 'string' && data.reason.trim()) {
      message = data.reason.trim();
    }

    const detailArrays = [data.details, data.errors, data.issues, data.validationErrors];
    for (const arr of detailArrays) {
      if (Array.isArray(arr)) {
        for (const item of arr.slice(0, 4)) {
          if (typeof item === 'string') {
            extraDetails.push(item);
          } else if (item && typeof item === 'object') {
            const pathStr = Array.isArray(item.path)
              ? item.path.join('.')
              : typeof item.field === 'string'
                ? item.field
                : typeof item.path === 'string'
                  ? item.path
                  : '';
            const msgStr = String(item.message || item.msg || item.error || '').trim();
            if (pathStr && msgStr) extraDetails.push(`${pathStr}: ${msgStr}`);
            else if (msgStr) extraDetails.push(msgStr);
          }
        }
      }
    }
  }

  if (!message) {
    const cleanRaw = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, 260);
    message = cleanRaw || `HTTP ${status}`;
  }

  if (extraDetails.length > 0) {
    const suffix = extraDetails.join('; ');
    if (!message.includes(suffix)) {
      message = `${message} (${suffix})`;
    }
  }

  const codeTag = code ? ` · ${code}` : '';
  return {
    status,
    code,
    message,
    formatted: `TickerAll API Error (HTTP ${status}${codeTag}): ${message}`,
  };
}

export async function tickerAllFetch(
  targetUrl: string,
  apiKey: string,
  options: { method?: string; body?: unknown; timeoutMs?: number; extraHeaders?: Record<string, string> } = {}
): Promise<{ ok: boolean; status: number; data: any; rawText: string; latencyMs: number }> {
  const parsedUrl = await assertSafeOutboundHttpsUrl(targetUrl);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.extraHeaders || {}),
  };

  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 25000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
      data = rawText ? { raw: rawText.slice(0, 400) } : null;
    }
    return { ok: res.ok, status: res.status, data, rawText, latencyMs };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`TickerAll API request timed out after ${Math.round(timeoutMs / 1000)}s.`);
    }
    throw new Error(err?.message || 'Failed to reach https://api.tickerall.com.');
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

function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function inferPlatform(rawBroker: unknown, fallback: MTPlatform = 'mt5'): MTPlatform {
  const s = String(rawBroker || '').trim().toLowerCase();
  if (s === 'mt4' || s.includes('mt4') || s.includes('metatrader 4')) return 'mt4';
  if (s === 'mt5' || s.includes('mt5') || s.includes('metatrader 5')) return 'mt5';
  return fallback;
}

function deriveBrokerDisplayName(server: string, platform: MTPlatform, explicitLabel?: string, company?: string): string {
  if (company && company.trim() && company.trim().toLowerCase() !== 'mt5' && company.trim().toLowerCase() !== 'mt4') {
    return company.trim();
  }
  if (
    explicitLabel &&
    explicitLabel.trim() &&
    explicitLabel.trim().toLowerCase() !== 'mt5' &&
    explicitLabel.trim().toLowerCase() !== 'mt4'
  ) {
    return explicitLabel.trim();
  }
  const cleanServer = String(server || '').trim();
  if (cleanServer) {
    const prefix = cleanServer.split(/[-_.\s]/)[0];
    if (prefix && prefix.length >= 2) {
      return `${prefix} (${platform.toUpperCase()})`;
    }
  }
  return `MetaTrader ${platform === 'mt4' ? '4' : '5'}`;
}

export interface AccountNormalizationHints {
  accountId?: string;
  login?: string;
  server?: string;
  platform?: MTPlatform;
  brokerLabel?: string;
  name?: string;
  isDemo?: boolean;
  sessionStatus?: string;
}

/**
 * Normalizes a real TickerAll account response (from GET /v1/accounts or GET /v1/accounts/{accountId}
 * or POST /v1/sessions) into our dashboard MT5Account model without simulating any financial fields.
 */
export function normalizeTickerAllAccount(
  rawInput: any,
  latencyMs: number,
  hints: AccountNormalizationHints = {}
): { account: MT5Account; embeddedPositions: Position[] } | null {
  const raw =
    rawInput && typeof rawInput === 'object'
      ? rawInput.data && typeof rawInput.data === 'object' && !Array.isArray(rawInput.data)
        ? rawInput.data
        : rawInput
      : null;

  if (!raw || typeof raw !== 'object') return null;

  const accountObj = raw.account && typeof raw.account === 'object' ? raw.account : null;
  const marginObj = raw.margin && typeof raw.margin === 'object' ? raw.margin : null;
  const summaryObj = raw.summary && typeof raw.summary === 'object' ? raw.summary : null;

  const accountId = String(
    raw.accountId ?? raw.account_id ?? raw.id ?? accountObj?.accountId ?? accountObj?.id ?? hints.accountId ?? ''
  ).trim();

  // TickerAll uses integer `account` for the MT5 login number (never confuse accountId with login)
  const rawLoginCandidate =
    (typeof raw.account === 'number' || typeof raw.account === 'string' ? raw.account : undefined) ??
    raw.login ??
    accountObj?.account ??
    accountObj?.login ??
    hints.login;

  const login = rawLoginCandidate !== undefined && rawLoginCandidate !== null ? String(rawLoginCandidate).trim() : '';

  if (!accountId && !login) return null;

  const platform = inferPlatform(raw.broker ?? accountObj?.broker ?? hints.platform, hints.platform || 'mt5');
  const server = String(raw.server ?? accountObj?.server ?? hints.server ?? '').trim();
  const brokerCompany = String(raw.company ?? accountObj?.company ?? '').trim();
  const brokerDisplay = deriveBrokerDisplayName(server, platform, hints.brokerLabel, brokerCompany);

  let isDemo: boolean;
  if (typeof raw.isDemo === 'boolean') {
    isDemo = raw.isDemo;
  } else if (typeof raw.is_demo === 'boolean') {
    isDemo = raw.is_demo;
  } else if (typeof accountObj?.isDemo === 'boolean') {
    isDemo = accountObj.isDemo;
  } else if (typeof hints.isDemo === 'boolean') {
    isDemo = hints.isDemo;
  } else {
    const typeHint = String(raw.accountType ?? raw.type ?? '').toUpperCase();
    if (typeHint.includes('LIVE') || typeHint.includes('REAL')) {
      isDemo = false;
    } else if (typeHint.includes('DEMO') || typeHint.includes('TRIAL')) {
      isDemo = true;
    } else {
      isDemo = /demo|trial|practice/i.test(server);
    }
  }

  const accountType: 'DEMO' | 'LIVE' = isDemo ? 'DEMO' : 'LIVE';

  // Read real financials strictly from TickerAll response (flat or nested margin/account objects)
  const balanceVal =
    toFiniteNumber(raw.balance) ??
    toFiniteNumber(marginObj?.balance) ??
    toFiniteNumber(accountObj?.balance) ??
    toFiniteNumber(summaryObj?.balance);

  const equityVal =
    toFiniteNumber(raw.equity) ??
    toFiniteNumber(marginObj?.equity) ??
    toFiniteNumber(accountObj?.equity) ??
    toFiniteNumber(summaryObj?.equity);

  const marginVal =
    (typeof raw.margin === 'number' || typeof raw.margin === 'string' ? toFiniteNumber(raw.margin) : null) ??
    toFiniteNumber(marginObj?.margin) ??
    toFiniteNumber(marginObj?.usedMargin) ??
    toFiniteNumber(accountObj?.margin) ??
    toFiniteNumber(summaryObj?.margin);

  const freeMarginVal =
    toFiniteNumber(raw.freeMargin) ??
    toFiniteNumber(raw.free_margin) ??
    toFiniteNumber(marginObj?.freeMargin) ??
    toFiniteNumber(marginObj?.free_margin) ??
    toFiniteNumber(accountObj?.freeMargin) ??
    toFiniteNumber(summaryObj?.freeMargin) ??
    (equityVal !== null && marginVal !== null ? Number((equityVal - marginVal).toFixed(2)) : null);

  const marginLevelVal =
    toFiniteNumber(raw.marginLevel) ??
    toFiniteNumber(raw.margin_level) ??
    toFiniteNumber(marginObj?.marginLevel) ??
    toFiniteNumber(accountObj?.marginLevel) ??
    (equityVal !== null && marginVal !== null && marginVal > 0
      ? Number(((equityVal / marginVal) * 100).toFixed(2))
      : 0);

  const profitVal =
    toFiniteNumber(raw.profit) ??
    toFiniteNumber(raw.floatingProfit) ??
    toFiniteNumber(marginObj?.profit) ??
    toFiniteNumber(accountObj?.profit) ??
    (equityVal !== null && balanceVal !== null ? Number((equityVal - balanceVal).toFixed(2)) : 0);

  const leverageVal =
    toFiniteNumber(raw.leverage) ??
    toFiniteNumber(marginObj?.leverage) ??
    toFiniteNumber(accountObj?.leverage) ??
    0;

  const currency = String(
    raw.currency ?? marginObj?.currency ?? accountObj?.currency ?? 'USD'
  )
    .trim()
    .toUpperCase();

  // Live session status & hot state from TickerAll
  const rawStatusStr = String(
    raw.sessionStatus ?? raw.status ?? accountObj?.status ?? hints.sessionStatus ?? ''
  ).trim();
  const statusLower = rawStatusStr.toLowerCase();
  const hotFlag = typeof raw.hot === 'boolean' ? raw.hot : undefined;

  const isExplicitlyOffline =
    hotFlag === false ||
    statusLower === 'offline' ||
    statusLower === 'disconnected' ||
    statusLower === 'error' ||
    statusLower === 'failed' ||
    statusLower === 'closed';

  const isConnecting = statusLower === 'connecting' || statusLower === 'starting' || statusLower === 'initializing';

  const isOnlineStatus =
    !isExplicitlyOffline &&
    !isConnecting &&
    (statusLower === 'online' ||
      statusLower === 'connected' ||
      statusLower === 'active' ||
      hotFlag === true ||
      balanceVal !== null);

  const hasLiveFinancials = balanceVal !== null || equityVal !== null;
  const isVerifiedOnline = isOnlineStatus && (hasLiveFinancials || statusLower === 'online' || statusLower === 'connected');

  const normalizedStatus: MT5Account['status'] = isVerifiedOnline
    ? 'connected'
    : isConnecting
      ? 'connecting'
      : statusLower === 'error' || statusLower === 'failed'
        ? 'error'
        : 'disconnected';

  const displayName = String(
    hints.name ||
      raw.name ||
      raw.label ||
      `${brokerDisplay}${login ? ` #${login}` : ''}`
  ).trim();

  const account: MT5Account = {
    id: `tickerall-${accountId || login}`,
    externalAccountId: accountId || undefined,
    provider: 'tickerall',
    platform,
    isDemo,
    rawStatus: rawStatusStr || (isVerifiedOnline ? 'online' : 'offline'),
    hot: hotFlag,
    name: displayName,
    broker: brokerDisplay,
    login: login || accountId,
    server: server || 'Unknown Server',
    accountType,
    currency: currency || 'USD',
    status: normalizedStatus,
    balance: balanceVal !== null ? Number(balanceVal.toFixed(2)) : 0,
    equity: equityVal !== null ? Number(equityVal.toFixed(2)) : balanceVal !== null ? Number(balanceVal.toFixed(2)) : 0,
    margin: marginVal !== null ? Number(marginVal.toFixed(2)) : 0,
    freeMargin: freeMarginVal !== null ? Number(freeMarginVal.toFixed(2)) : 0,
    marginLevel: marginLevelVal !== null ? Number(marginLevelVal.toFixed(2)) : 0,
    leverage: leverageVal !== null && leverageVal > 0 ? Math.round(leverageVal) : 0,
    profit: profitVal !== null ? Number(profitVal.toFixed(2)) : 0,
    lastHeartbeat: new Date().toISOString(),
    pingMs: Math.max(1, latencyMs),
    terminalOnline: isVerifiedOnline,
    brokerVerified: isVerifiedOnline,
    verificationStatus: isVerifiedOnline ? 'verified' : 'unverified',
    verificationError: isVerifiedOnline
      ? undefined
      : isConnecting
        ? 'TickerAll session is still connecting to broker...'
        : `TickerAll session status: "${rawStatusStr || 'offline'}".`,
  };

  const rawPositions = extractArrayFromPayload(raw, ['positions', 'openPositions']);
  const embeddedPositions = rawPositions
    .map(p => normalizeTickerAllPosition(p, account))
    .filter((p): p is Position => p !== null);

  return { account, embeddedPositions };
}

export function normalizeTickerAllPosition(raw: any, account: MT5Account): Position | null {
  if (!raw || typeof raw !== 'object') return null;
  const externalPositionId = String(raw.ticket ?? raw.id ?? raw.positionId ?? '').trim();
  const numericTicket = Number(raw.ticket ?? raw.id ?? externalPositionId.replace(/\D/g, ''));
  const symbol = String(raw.symbol ?? '').trim();
  if (!symbol || !Number.isFinite(numericTicket) || numericTicket <= 0) return null;

  const sideRaw = String(raw.side ?? raw.type ?? 'BUY').toUpperCase();
  const type: 'BUY' | 'SELL' = sideRaw.includes('SELL') ? 'SELL' : 'BUY';
  const lots = toFiniteNumber(raw.volume ?? raw.lots ?? raw.size) ?? 0.01;
  const openPrice = toFiniteNumber(raw.entryPrice ?? raw.openPrice ?? raw.open_price ?? raw.priceOpen) ?? 0;
  const currentPrice = toFiniteNumber(raw.currentPrice ?? raw.current_price ?? raw.priceCurrent) ?? openPrice;
  const sl = toFiniteNumber(raw.stopLoss ?? raw.stop_loss ?? raw.sl) ?? 0;
  const tp = toFiniteNumber(raw.takeProfit ?? raw.take_profit ?? raw.tp) ?? 0;
  const profit = toFiniteNumber(raw.profit ?? raw.unrealizedProfit ?? raw.pnl) ?? 0;
  const swap = toFiniteNumber(raw.swap) ?? 0;
  const magic = toFiniteNumber(raw.magic ?? raw.magicNumber) ?? 888101;
  const robotId: RobotId = magic === 888102 ? 'straddle_ai' : magic === 888103 ? 'ema_ai' : 'crt_ai';

  return {
    ticket: Math.trunc(numericTicket),
    externalPositionId: externalPositionId || String(Math.trunc(numericTicket)),
    accountId: account.id,
    accountType: account.accountType,
    symbol,
    type,
    lots,
    openPrice,
    currentPrice,
    sl,
    tp,
    profit: Number(profit.toFixed(2)),
    swap: Number(swap.toFixed(2)),
    openTime: String(raw.openTime ?? raw.open_time ?? raw.time ?? new Date().toISOString()),
    robotId,
    magicNumber: Math.trunc(magic),
    comment: String(raw.comment ?? ''),
    pips: toFiniteNumber(raw.pips) ?? 0,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Fetches live account details (balance, equity, margin, freeMargin, leverage, status, positions)
 * from official GET /v1/accounts/{accountId}.
 */
export async function fetchTickerAllAccountDetail(
  config: BrokerApiConfig,
  apiKey: string,
  accountId: string,
  hints: AccountNormalizationHints = {}
): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  account?: MT5Account;
  positions: Position[];
  errorCode?: string;
  error?: string;
}> {
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      latencyMs: 0,
      positions: [],
      errorCode: 'MISSING_API_KEY',
      error: 'TICKERALL_API_KEY is not configured on the backend server.',
    };
  }

  const basePath = config.accountsEndpoint.replace(/\/+$/, '');
  const detailUrl = buildEndpointUrl(config.baseUrl, `${basePath}/{accountId}`, { accountId });
  const res = await tickerAllFetch(detailUrl, apiKey, { method: 'GET', timeoutMs: 15000 });

  if (!res.ok) {
    const err = parseTickerAllError(res.status, res.data, res.rawText);
    return {
      ok: false,
      status: res.status,
      latencyMs: res.latencyMs,
      positions: [],
      errorCode: err.code,
      error: err.formatted,
    };
  }

  const normalized = normalizeTickerAllAccount(res.data, res.latencyMs, {
    ...hints,
    accountId,
  });

  if (!normalized) {
    return {
      ok: false,
      status: res.status,
      latencyMs: res.latencyMs,
      positions: [],
      errorCode: 'UNRECOGNIZED_ACCOUNT_PAYLOAD',
      error: `TickerAll GET /v1/accounts/${accountId} returned an unexpected response structure.`,
    };
  }

  let positions = normalized.embeddedPositions;
  const hasEmbeddedPositionsArray =
    Array.isArray(res.data?.positions) || Array.isArray(res.data?.data?.positions);

  // Fallback to dedicated positions endpoint only when not already included in GET /v1/accounts/{id}
  if (!hasEmbeddedPositionsArray && normalized.account.terminalOnline) {
    try {
      positions = await fetchPositionsFromProvider(config, apiKey, normalized.account);
    } catch {
      // Keep empty positions if separate endpoint is unavailable
    }
  }

  return {
    ok: true,
    status: res.status,
    latencyMs: res.latencyMs,
    account: normalized.account,
    positions,
  };
}

/**
 * Fetches all accounts from TickerAll GET /v1/accounts and enriches each with live GET /v1/accounts/{accountId} data.
 */
export async function fetchAccountsFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  existingAccounts: MT5Account[] = []
): Promise<{
  ok: boolean;
  status: number;
  latencyMs: number;
  accounts: MT5Account[];
  positions: Position[];
  errorCode?: string;
  message: string;
}> {
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      latencyMs: 0,
      accounts: [],
      positions: [],
      errorCode: 'MISSING_API_KEY',
      message: 'TICKERALL_API_KEY is not configured on the backend server. Set TICKERALL_API_KEY in Secrets or Admin Console.',
    };
  }

  const url = buildEndpointUrl(config.baseUrl, config.accountsEndpoint);
  const res = await tickerAllFetch(url, apiKey, { method: 'GET', timeoutMs: 15000 });

  if (!res.ok) {
    const err = parseTickerAllError(res.status, res.data, res.rawText);
    return {
      ok: false,
      status: res.status,
      latencyMs: res.latencyMs,
      accounts: [],
      positions: [],
      errorCode: err.code,
      message: err.formatted,
    };
  }

  const rawList = extractArrayFromPayload(res.data, ['accounts', 'items', 'results', 'sessions']);
  const normalizedAccounts: MT5Account[] = [];
  const allPositions: Position[] = [];

  for (const item of rawList) {
    const itemId = String(item?.accountId ?? item?.account_id ?? item?.id ?? '').trim();
    const existing = existingAccounts.find(
      a => (itemId && a.externalAccountId === itemId) || (item?.account && a.login === String(item.account))
    );

    const hints: AccountNormalizationHints = {
      accountId: itemId || existing?.externalAccountId,
      login: item?.account !== undefined ? String(item.account) : existing?.login,
      server: item?.server || existing?.server,
      platform: inferPlatform(item?.broker ?? existing?.platform, existing?.platform || 'mt5'),
      brokerLabel: existing?.broker,
      name: existing?.name,
      isDemo: typeof item?.isDemo === 'boolean' ? item.isDemo : existing?.isDemo,
      sessionStatus: item?.status,
    };

    let finalAccount: MT5Account | null = null;
    let accPositions: Position[] = [];

    // Query GET /v1/accounts/{accountId} for live balance, equity, margin, positions, and runtime status
    if (itemId) {
      try {
        const detail = await fetchTickerAllAccountDetail(config, apiKey, itemId, hints);
        if (detail.ok && detail.account) {
          finalAccount = detail.account;
          accPositions = detail.positions;
        } else {
          // If 409 BROKER_ACCOUNT_NOT_HOT or offline, preserve account record marked disconnected with exact reason
          const fallback = normalizeTickerAllAccount(item, res.latencyMs, hints);
          if (fallback) {
            finalAccount = {
              ...fallback.account,
              status: 'disconnected',
              terminalOnline: false,
              brokerVerified: false,
              verificationStatus: 'unverified',
              verificationError: detail.error || fallback.account.verificationError,
            };
          }
        }
      } catch {
        const fallback = normalizeTickerAllAccount(item, res.latencyMs, hints);
        if (fallback) {
          finalAccount = fallback.account;
          accPositions = fallback.embeddedPositions;
        }
      }
    } else {
      const fallback = normalizeTickerAllAccount(item, res.latencyMs, hints);
      if (fallback) {
        finalAccount = fallback.account;
        accPositions = fallback.embeddedPositions;
      }
    }

    if (finalAccount) {
      if (config.demoOnlyTesting && finalAccount.accountType !== 'DEMO') {
        continue;
      }
      normalizedAccounts.push(finalAccount);
      allPositions.push(...accPositions);
    }
  }

  return {
    ok: true,
    status: res.status,
    latencyMs: res.latencyMs,
    accounts: normalizedAccounts,
    positions: allPositions,
    message:
      normalizedAccounts.length > 0
        ? `Synced ${normalizedAccounts.length} real ${config.demoOnlyTesting ? 'DEMO ' : ''}account(s) from TickerAll Cloud API (${res.latencyMs}ms).`
        : `Authenticated with TickerAll Cloud API (${res.latencyMs}ms), 0 connected MT4/MT5 sessions found. Connect an account with your MT5 credentials below.`,
  };
}

export async function fetchPositionsFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account
): Promise<Position[]> {
  if (!apiKey || !account.externalAccountId) return [];
  const url = buildEndpointUrl(config.baseUrl, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });

  const res = await tickerAllFetch(url, apiKey, { method: 'GET', timeoutMs: 10000 });
  if (!res.ok) return [];
  const rawList = extractArrayFromPayload(res.data, ['positions', 'openPositions', 'items']);
  return rawList
    .map(item => normalizeTickerAllPosition(item, account))
    .filter((p): p is Position => p !== null);
}

/**
 * Connects an MT4/MT5 account via official TickerAll POST /v1/sessions, extracts
 * accountId, isDemo, and status, then queries GET /v1/accounts/{accountId} for real financials.
 */
export async function connectBrokerAccountViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  input: {
    name?: string;
    brokerLabel?: string;
    platform: MTPlatform;
    login: string;
    password: string;
    server: string;
    terminalType?: TerminalType;
  }
): Promise<{
  ok: boolean;
  status?: number;
  errorCode?: string;
  account?: MT5Account;
  positions?: Position[];
  session?: { accountId: string; isDemo?: boolean; status?: string };
  error?: string;
}> {
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      errorCode: 'MISSING_API_KEY',
      error: 'TICKERALL_API_KEY is not configured on the backend server. Set TICKERALL_API_KEY in Secrets or Admin Console.',
    };
  }

  const exactServer = String(input.server || '').trim();
  if (!exactServer) {
    return {
      ok: false,
      status: 400,
      errorCode: 'MISSING_SERVER',
      error: 'Exact MT5/MT4 broker server name is required.',
    };
  }

  const cleanLogin = String(input.login || '').trim();
  if (!/^\d{4,15}$/.test(cleanLogin)) {
    return {
      ok: false,
      status: 400,
      errorCode: 'INVALID_ACCOUNT_NUMBER',
      error: 'MT5/MT4 login must be a valid numeric account number (4-15 digits). Do not enter a Cloud Account ID or API key.',
    };
  }

  const accountNumber = Number(cleanLogin);
  if (!Number.isSafeInteger(accountNumber) || accountNumber <= 0) {
    return {
      ok: false,
      status: 400,
      errorCode: 'INVALID_ACCOUNT_NUMBER',
      error: 'MT5/MT4 login must be a valid positive integer.',
    };
  }

  if (!input.password || typeof input.password !== 'string') {
    return {
      ok: false,
      status: 400,
      errorCode: 'MISSING_PASSWORD',
      error: 'MT5/MT4 trading password is required.',
    };
  }

  const platform: MTPlatform = input.platform === 'mt4' ? 'mt4' : 'mt5';
  const terminalType: TerminalType =
    input.terminalType === 'WEB' || input.terminalType === 'CLIENT' ? input.terminalType : 'MOBILE';

  // Official TickerAll POST /v1/sessions payload — exact field names and types
  const sessionUrl = buildEndpointUrl(config.baseUrl, config.sessionsEndpoint);
  const sessionBody = {
    broker: platform,
    server: exactServer,
    account: accountNumber,
    password: input.password,
    terminalType,
  };

  let res: { ok: boolean; status: number; data: any; rawText: string; latencyMs: number };
  try {
    res = await tickerAllFetch(sessionUrl, apiKey, {
      method: 'POST',
      body: sessionBody,
      timeoutMs: 30000,
    });
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      errorCode: 'NETWORK_ERROR',
      error: err?.message || 'Failed to connect to https://api.tickerall.com/v1/sessions.',
    };
  }

  if (!res.ok) {
    const err = parseTickerAllError(res.status, res.data, res.rawText);
    return {
      ok: false,
      status: res.status,
      errorCode: err.code,
      error: err.formatted,
    };
  }

  // Extract official session response fields: accountId, isDemo, status
  const sessionPayload =
    res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data;

  const accountId = String(
    sessionPayload?.accountId ?? sessionPayload?.account_id ?? sessionPayload?.id ?? ''
  ).trim();

  if (!accountId) {
    return {
      ok: false,
      status: res.status,
      errorCode: 'MISSING_ACCOUNT_ID',
      error: `TickerAll POST /v1/sessions succeeded (HTTP ${res.status}) but did not return an accountId.`,
    };
  }

  const isDemo: boolean | undefined =
    typeof sessionPayload?.isDemo === 'boolean'
      ? sessionPayload.isDemo
      : typeof sessionPayload?.is_demo === 'boolean'
        ? sessionPayload.is_demo
        : undefined;

  const sessionStatus: string = String(sessionPayload?.status ?? 'online').trim();

  // Enforce Admin Demo-Only mode strictly against the verified TickerAll `isDemo` flag when enabled
  if (config.demoOnlyTesting && isDemo === false) {
    return {
      ok: false,
      status: 403,
      errorCode: 'DEMO_ONLY_MODE',
      error: 'Admin Demo-Only Testing mode is enabled, and TickerAll verified this account as LIVE (isDemo: false). Disable Demo-Only mode in Admin Console to use LIVE accounts.',
    };
  }

  const hints: AccountNormalizationHints = {
    accountId,
    login: String(accountNumber),
    server: exactServer,
    platform,
    brokerLabel: input.brokerLabel,
    name: input.name,
    isDemo,
    sessionStatus,
  };

  // Query GET /v1/accounts/{accountId} immediately to retrieve real balance, equity, margin, and positions
  let detailRes = await fetchTickerAllAccountDetail(config, apiKey, accountId, hints);

  // If TickerAll session is still warming up ("connecting"), briefly poll up to 2 times
  for (let attempt = 0; attempt < 2; attempt++) {
    const needsRetry =
      !detailRes.ok ||
      (detailRes.account &&
        detailRes.account.status === 'connecting' &&
        detailRes.account.balance === 0 &&
        detailRes.account.equity === 0);
    if (!needsRetry) break;
    await sleep(1200);
    detailRes = await fetchTickerAllAccountDetail(config, apiKey, accountId, hints);
  }

  if (detailRes.ok && detailRes.account) {
    return {
      ok: true,
      status: res.status,
      account: detailRes.account,
      positions: detailRes.positions,
      session: { accountId, isDemo, status: sessionStatus },
    };
  }

  // Fallback: session succeeded on TickerAll and returned accountId/isDemo/status,
  // even if GET /v1/accounts/{accountId} returned an error or is still warming up.
  const fallback = normalizeTickerAllAccount(
    {
      ...sessionPayload,
      accountId,
      broker: platform,
      server: exactServer,
      account: accountNumber,
      isDemo,
      status: sessionStatus,
    },
    res.latencyMs,
    hints
  );

  if (!fallback) {
    return {
      ok: false,
      status: detailRes.status || res.status,
      errorCode: detailRes.errorCode || 'ACCOUNT_FETCH_FAILED',
      error:
        detailRes.error ||
        `TickerAll created session ${accountId}, but failed to load account financials.`,
    };
  }

  return {
    ok: true,
    status: res.status,
    account: fallback.account,
    positions: fallback.embeddedPositions,
    session: { accountId, isDemo, status: sessionStatus },
  };
}

/**
 * Disconnects an active TickerAll session via DELETE /v1/sessions/{accountId}.
 */
export async function disconnectTickerAllSession(
  config: BrokerApiConfig,
  apiKey: string,
  accountId: string
): Promise<{ ok: boolean; status: number; error?: string }> {
  if (!apiKey || !accountId) {
    return { ok: false, status: 400, error: 'Missing API key or TickerAll accountId.' };
  }
  const baseSessions = config.sessionsEndpoint.replace(/\/+$/, '');
  const url = buildEndpointUrl(config.baseUrl, `${baseSessions}/{accountId}`, { accountId });
  try {
    const res = await tickerAllFetch(url, apiKey, { method: 'DELETE', timeoutMs: 12000 });
    if (res.ok || res.status === 204 || res.status === 404) {
      return { ok: true, status: res.status };
    }
    const err = parseTickerAllError(res.status, res.data, res.rawText);
    return { ok: false, status: res.status, error: err.formatted };
  } catch (err: any) {
    return { ok: false, status: 502, error: err?.message || 'Failed to disconnect TickerAll session.' };
  }
}

export async function closePositionViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  position: Position
): Promise<{ ok: boolean; status?: number; errorCode?: string; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, status: 400, error: 'Missing TICKERALL_API_KEY or TickerAll accountId.' };
  }
  const posId = position.externalPositionId || String(position.ticket);
  const basePosUrl = buildEndpointUrl(config.baseUrl, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });
  const closeUrl = `${basePosUrl.replace(/\/+$/, '')}/${encodeURIComponent(posId)}`;
  const res = await tickerAllFetch(closeUrl, apiKey, {
    method: 'DELETE',
    timeoutMs: 15000,
    extraHeaders: { 'Idempotency-Key': crypto.randomUUID() },
  });
  if (res.ok) return { ok: true, status: res.status };
  const err = parseTickerAllError(res.status, res.data, res.rawText);
  return { ok: false, status: res.status, errorCode: err.code, error: err.formatted };
}

export async function modifyPositionViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  position: Position,
  sl: number,
  tp: number
): Promise<{ ok: boolean; status?: number; errorCode?: string; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, status: 400, error: 'Missing TICKERALL_API_KEY or TickerAll accountId.' };
  }
  const posId = position.externalPositionId || String(position.ticket);
  const basePosUrl = buildEndpointUrl(config.baseUrl, config.positionsEndpoint, {
    accountId: account.externalAccountId,
  });
  const modUrl = `${basePosUrl.replace(/\/+$/, '')}/${encodeURIComponent(posId)}`;
  const res = await tickerAllFetch(modUrl, apiKey, {
    method: 'PATCH',
    body: { stopLoss: sl, takeProfit: tp },
    timeoutMs: 15000,
    extraHeaders: { 'Idempotency-Key': crypto.randomUUID() },
  });
  if (res.ok) return { ok: true, status: res.status };
  const err = parseTickerAllError(res.status, res.data, res.rawText);
  return { ok: false, status: res.status, errorCode: err.code, error: err.formatted };
}

export interface BrokerSymbolSpec {
  symbol: string;
  description?: string;
  digits?: number;
  pointSize?: number;
  minLot?: number;
  maxLot?: number;
  lotStep?: number;
}

/**
 * Fetches native symbol catalog from TickerAll GET /v1/accounts/{accountId}/symbols.
 */
export async function fetchSymbolsFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account
): Promise<{ ok: boolean; status: number; symbols: BrokerSymbolSpec[]; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, status: 400, symbols: [], error: 'Missing TICKERALL_API_KEY or TickerAll accountId.' };
  }
  const url = buildEndpointUrl(config.baseUrl, '/v1/accounts/{accountId}/symbols', {
    accountId: account.externalAccountId,
  });
  try {
    const res = await tickerAllFetch(url, apiKey, { method: 'GET', timeoutMs: 15000 });
    if (!res.ok) {
      const err = parseTickerAllError(res.status, res.data, res.rawText);
      return { ok: false, status: res.status, symbols: [], error: err.formatted };
    }
    const rawList = extractArrayFromPayload(res.data, ['symbols', 'items', 'instruments']);
    const symbols: BrokerSymbolSpec[] = rawList
      .map((item): BrokerSymbolSpec | null => {
        if (typeof item === 'string') return { symbol: item.trim() };
        if (!item || typeof item !== 'object') return null;
        const sym = String(item.symbol ?? item.name ?? item.code ?? '').trim();
        if (!sym) return null;
        const digits = toFiniteNumber(item.digits) ?? undefined;
        const pointSize =
          toFiniteNumber(item.point ?? item.pointSize ?? item.tickSize) ??
          (digits !== undefined ? Number(Math.pow(10, -digits).toFixed(digits)) : undefined);
        return {
          symbol: sym,
          description: String(item.description ?? item.displayName ?? '').trim() || undefined,
          digits,
          pointSize,
          minLot: toFiniteNumber(item.minVolume ?? item.minLot ?? item.volumeMin) ?? undefined,
          maxLot: toFiniteNumber(item.maxVolume ?? item.maxLot ?? item.volumeMax) ?? undefined,
          lotStep: toFiniteNumber(item.volumeStep ?? item.lotStep) ?? undefined,
        };
      })
      .filter((s): s is BrokerSymbolSpec => s !== null && s.symbol.length > 0);
    return { ok: true, status: res.status, symbols };
  } catch (err: any) {
    return { ok: false, status: 502, symbols: [], error: err?.message || 'Failed to fetch broker symbols.' };
  }
}

export interface BrokerQuoteTick {
  symbol: string;
  bid: number;
  ask: number;
  spreadPoints?: number;
  time: string;
}

/**
 * Fetches live bid/ask quotes from TickerAll GET /v1/accounts/{accountId}/quotes?symbols=...
 * Falls back to individual GET /v1/accounts/{accountId}/symbols/{symbol}/quote if batch endpoint fails.
 */
export async function fetchQuotesFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  symbols: string[]
): Promise<{ ok: boolean; quotes: Map<string, BrokerQuoteTick>; error?: string }> {
  const quotes = new Map<string, BrokerQuoteTick>();
  if (!apiKey || !account.externalAccountId || symbols.length === 0) {
    return { ok: false, quotes, error: 'Missing API key, accountId, or symbols.' };
  }

  const parseQuoteObj = (item: any, fallbackSymbol?: string): BrokerQuoteTick | null => {
    if (!item || typeof item !== 'object') return null;
    const sym = String(item.symbol ?? fallbackSymbol ?? '').trim();
    const bid = toFiniteNumber(item.bid ?? item.bidPrice);
    const ask = toFiniteNumber(item.ask ?? item.askPrice);
    if (!sym || bid === null || ask === null || bid <= 0 || ask <= 0) return null;
    const tsRaw = item.time ?? item.timestamp ?? item.updatedAt;
    let timeIso = new Date().toISOString();
    if (typeof tsRaw === 'number') {
      timeIso = new Date(tsRaw > 1e12 ? tsRaw : tsRaw * 1000).toISOString();
    } else if (typeof tsRaw === 'string' && tsRaw.trim()) {
      const parsed = Date.parse(tsRaw);
      if (Number.isFinite(parsed)) timeIso = new Date(parsed).toISOString();
    }
    return {
      symbol: sym,
      bid,
      ask,
      spreadPoints: toFiniteNumber(item.spread) ?? undefined,
      time: timeIso,
    };
  };

  try {
    const batchBase = buildEndpointUrl(config.baseUrl, '/v1/accounts/{accountId}/quotes', {
      accountId: account.externalAccountId,
    });
    const batchUrl = `${batchBase}?symbols=${encodeURIComponent(symbols.join(','))}`;
    const res = await tickerAllFetch(batchUrl, apiKey, { method: 'GET', timeoutMs: 12000 });
    if (res.ok && res.data) {
      const list = extractArrayFromPayload(res.data, ['quotes', 'ticks', 'items']);
      if (list.length > 0) {
        for (const item of list) {
          const parsed = parseQuoteObj(item);
          if (parsed) quotes.set(parsed.symbol, parsed);
        }
      } else if (res.data && typeof res.data === 'object') {
        const mapObj = res.data.quotes && typeof res.data.quotes === 'object' ? res.data.quotes : res.data;
        for (const [k, v] of Object.entries(mapObj)) {
          const parsed = parseQuoteObj(v, k);
          if (parsed) quotes.set(parsed.symbol, parsed);
        }
      }
      if (quotes.size > 0) {
        return { ok: true, quotes };
      }
    }
  } catch {
    // Fall through to individual symbol quote endpoint
  }

  // Fallback: fetch per-symbol quotes in bounded parallel batch (max 8 at once)
  const slice = symbols.slice(0, 12);
  await Promise.all(
    slice.map(async sym => {
      try {
        const singleUrl = buildEndpointUrl(config.baseUrl, '/v1/accounts/{accountId}/symbols/{symbol}/quote', {
          accountId: account.externalAccountId!,
          symbol: sym,
        });
        const res = await tickerAllFetch(singleUrl, apiKey, { method: 'GET', timeoutMs: 8000 });
        if (res.ok && res.data) {
          const payload = res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data;
          const parsed = parseQuoteObj(payload, sym);
          if (parsed) quotes.set(parsed.symbol, parsed);
        }
      } catch {
        // Ignore individual symbol failure
      }
    })
  );

  return { ok: quotes.size > 0, quotes };
}

/**
 * Fetches historical OHLC candles from TickerAll GET /v1/accounts/{accountId}/candles.
 */
export async function fetchCandlesFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  symbol: string,
  timeframe: string,
  fromIso?: string,
  toIso?: string,
  limit = 200
): Promise<{ ok: boolean; candles: OHLCCandle[]; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, candles: [], error: 'Missing API key or TickerAll accountId.' };
  }
  const baseUrl = buildEndpointUrl(config.baseUrl, '/v1/accounts/{accountId}/candles', {
    accountId: account.externalAccountId,
  });
  const params = new URLSearchParams({
    symbol,
    timeframe: timeframe.toUpperCase(),
    limit: String(Math.min(Math.max(limit, 20), 2000)),
  });
  if (fromIso) params.set('from', fromIso);
  if (toIso) params.set('to', toIso);

  try {
    const res = await tickerAllFetch(`${baseUrl}?${params.toString()}`, apiKey, {
      method: 'GET',
      timeoutMs: 15000,
    });
    if (!res.ok) {
      const err = parseTickerAllError(res.status, res.data, res.rawText);
      return { ok: false, candles: [], error: err.formatted };
    }
    const rawList = extractArrayFromPayload(res.data, ['candles', 'bars', 'ohlc', 'items']);
    const candles: OHLCCandle[] = rawList
      .map((item): OHLCCandle | null => {
        if (!item || typeof item !== 'object') return null;
        const open = toFiniteNumber(item.open ?? item.o);
        const high = toFiniteNumber(item.high ?? item.h);
        const low = toFiniteNumber(item.low ?? item.l);
        const close = toFiniteNumber(item.close ?? item.c);
        if (open === null || high === null || low === null || close === null) return null;
        const rawTime = item.time ?? item.timestamp ?? item.t;
        let ts = Date.now();
        if (typeof rawTime === 'number') {
          ts = rawTime > 1e12 ? rawTime : rawTime * 1000;
        } else if (typeof rawTime === 'string') {
          const parsed = Date.parse(rawTime);
          if (Number.isFinite(parsed)) ts = parsed;
        }
        return {
          time: ts,
          open,
          high,
          low,
          close,
          volume: toFiniteNumber(item.volume ?? item.tickVolume ?? item.v) ?? 0,
        };
      })
      .filter((c): c is OHLCCandle => c !== null)
      .sort((a, b) => a.time - b.time);

    return { ok: candles.length > 0, candles };
  } catch (err: any) {
    return { ok: false, candles: [], error: err?.message || 'Failed to fetch broker candles.' };
  }
}

export interface PlaceOrderInput {
  type: 'market' | 'limit' | 'stop';
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  comment?: string;
  digits?: number;
  pointSize?: number;
  minLot?: number;
  maxLot?: number;
  lotStep?: number;
}

export function roundToTickSize(value: number, digits = 2, pointSize?: number): number {
  const num = parseFloat(String(value));
  if (!Number.isFinite(num) || num <= 0) return 0;
  const safeDigits = Math.min(8, Math.max(0, Math.round(digits)));
  if (pointSize && Number.isFinite(pointSize) && pointSize > 0) {
    const snapped = Math.round(num / pointSize) * pointSize;
    return parseFloat(snapped.toFixed(safeDigits));
  }
  return parseFloat(num.toFixed(safeDigits));
}

export function formatOrderVolume(
  rawVolume: number,
  minLot = 0.01,
  maxLot = 100,
  lotStep = 0.01
): number {
  const parsed = parseFloat(String(rawVolume));
  const safeMin = parseFloat(String(minLot)) || 0.01;
  const safeMax = parseFloat(String(maxLot)) || 100;
  const safeStep = parseFloat(String(lotStep)) || 0.01;
  if (!Number.isFinite(parsed) || parsed < safeMin) {
    return parseFloat(safeMin.toFixed(3));
  }
  const bounded = Math.min(safeMax, Math.max(safeMin, parsed));
  const stepped = Math.round(bounded / safeStep) * safeStep;
  const stepDecimals = safeStep < 0.01 ? 3 : safeStep < 0.1 ? 2 : 1;
  return parseFloat(Math.max(safeMin, stepped).toFixed(stepDecimals));
}

export interface PlaceOrderResult {
  ok: boolean;
  status?: number;
  errorCode?: string;
  orderId?: string;
  ticket?: number;
  filledPrice?: number;
  requestUrl?: string;
  requestPayload?: Record<string, unknown>;
  raw?: any;
  rawText?: string;
  error?: string;
}

/**
 * Places a live market, limit, or stop order via official TickerAll POST /v1/accounts/{accountId}/orders
 * with a mandatory Idempotency-Key header and strict float/tick-size/lot-step normalization.
 */
export async function placeOrderViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  order: PlaceOrderInput
): Promise<PlaceOrderResult> {
  if (!apiKey || !account.externalAccountId) {
    return {
      ok: false,
      status: 400,
      errorCode: 'MISSING_API_KEY',
      error: 'Missing TICKERALL_API_KEY or TickerAll accountId.',
    };
  }

  const normalizedVolume = formatOrderVolume(
    order.volume,
    order.minLot ?? 0.01,
    order.maxLot ?? 100,
    order.lotStep ?? 0.01
  );

  if (!Number.isFinite(normalizedVolume) || normalizedVolume < (order.minLot ?? 0.01)) {
    return {
      ok: false,
      status: 400,
      errorCode: 'INVALID_VOLUME',
      error: `Order volume must be at least ${order.minLot ?? 0.01} lots.`,
    };
  }

  const digits = order.digits ?? 2;
  const pointSize = order.pointSize;

  const orderUrl = buildEndpointUrl(config.baseUrl, config.ordersEndpoint, {
    accountId: account.externalAccountId,
  });

  const payload: Record<string, unknown> = {
    type: order.type,
    symbol: String(order.symbol).trim(),
    side: order.side === 'SELL' ? 'SELL' : 'BUY',
    volume: parseFloat(String(normalizedVolume)),
  };

  if (order.type !== 'market') {
    const roundedPrice = order.price !== undefined ? roundToTickSize(order.price, digits, pointSize) : 0;
    if (!Number.isFinite(roundedPrice) || roundedPrice <= 0) {
      return {
        ok: false,
        status: 400,
        errorCode: 'INVALID_PRICE',
        requestUrl: orderUrl,
        requestPayload: payload,
        error: `Pending ${order.type} order requires a valid trigger price (> 0).`,
      };
    }
    payload.price = roundedPrice;
  }

  if (order.stopLoss !== undefined && Number.isFinite(order.stopLoss) && order.stopLoss > 0) {
    payload.stopLoss = roundToTickSize(order.stopLoss, digits, pointSize);
  }
  if (order.takeProfit !== undefined && Number.isFinite(order.takeProfit) && order.takeProfit > 0) {
    payload.takeProfit = roundToTickSize(order.takeProfit, digits, pointSize);
  }

  try {
    const res = await tickerAllFetch(orderUrl, apiKey, {
      method: 'POST',
      body: payload,
      timeoutMs: 20000,
      extraHeaders: { 'Idempotency-Key': crypto.randomUUID() },
    });

    if (!res.ok) {
      const err = parseTickerAllError(res.status, res.data, res.rawText);
      return {
        ok: false,
        status: res.status,
        errorCode: err.code,
        requestUrl: orderUrl,
        requestPayload: payload,
        raw: res.data,
        rawText: res.rawText ? res.rawText.slice(0, 600) : undefined,
        error: err.formatted,
      };
    }

    const data = res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data;
    const orderId = String(
      data?.orderId ?? data?.order?.id ?? data?.positionId ?? data?.ticket ?? data?.id ?? ''
    ).trim();
    const numericTicket = Number(
      data?.ticket ?? data?.order?.ticket ?? data?.positionId ?? orderId.replace(/\D/g, '')
    );
    const filledPrice = toFiniteNumber(
      data?.price ?? data?.openPrice ?? data?.executionPrice ?? data?.fillPrice ?? payload.price
    );

    return {
      ok: true,
      status: res.status,
      orderId: orderId || undefined,
      ticket: Number.isFinite(numericTicket) && numericTicket > 0 ? Math.trunc(numericTicket) : undefined,
      filledPrice: filledPrice ?? undefined,
      requestUrl: orderUrl,
      requestPayload: payload,
      raw: data,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      errorCode: 'NETWORK_ERROR',
      requestUrl: orderUrl,
      requestPayload: payload,
      error: err?.message || 'Failed to submit order to TickerAll.',
    };
  }
}

/**
 * Fetches resting pending orders (limit / stop) from TickerAll GET /v1/accounts/{accountId}/orders.
 */
export async function fetchPendingOrdersFromProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account
): Promise<{ ok: boolean; status?: number; orders: import('../types/index.ts').PendingOrder[]; error?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, status: 400, orders: [], error: 'Missing API key or accountId.' };
  }
  const url = buildEndpointUrl(config.baseUrl, config.ordersEndpoint, {
    accountId: account.externalAccountId,
  });

  try {
    const res = await tickerAllFetch(url, apiKey, { method: 'GET', timeoutMs: 12000 });
    if (!res.ok) {
      const err = parseTickerAllError(res.status, res.data, res.rawText);
      return { ok: false, status: res.status, orders: [], error: err.formatted };
    }
    const rawList = extractArrayFromPayload(res.data, ['orders', 'pendingOrders', 'items']);
    const orders: import('../types/index.ts').PendingOrder[] = [];

    for (let idx = 0; idx < rawList.length; idx++) {
      const item = rawList[idx];
      if (!item || typeof item !== 'object') continue;

      const statusStr = String(item.status ?? 'pending').toLowerCase();
      const rawType = String(item.type ?? item.orderType ?? '').toLowerCase();
      // Keep pending/open limit & stop orders
      if (statusStr && !['pending', 'open', 'active', 'placed', 'working', 'new'].includes(statusStr)) {
        continue;
      }
      if (rawType === 'market' && statusStr !== 'pending') continue;

      const sideStr = String(item.side ?? item.direction ?? (rawType.includes('sell') ? 'SELL' : 'BUY')).toUpperCase();
      const isSell = sideStr === 'SELL' || rawType.includes('sell');
      const isStop = rawType.includes('stop');
      const mappedType: import('../types/index.ts').PendingOrder['type'] = isStop
        ? isSell
          ? 'SELL_STOP'
          : 'BUY_STOP'
        : isSell
          ? 'SELL_LIMIT'
          : 'BUY_LIMIT';

      const extId = String(item.ticket ?? item.orderId ?? item.id ?? '').trim();
      const ticketNum = Number(extId.replace(/\D/g, '')) || 800000 + idx;
      const symbol = String(item.symbol ?? '').trim();
      if (!symbol) continue;

      const lots = toFiniteNumber(item.volume ?? item.lots ?? item.size) ?? 0.01;
      const price = toFiniteNumber(item.price ?? item.openPrice ?? item.triggerPrice) ?? 0;
      const sl = toFiniteNumber(item.stopLoss ?? item.sl) ?? 0;
      const tp = toFiniteNumber(item.takeProfit ?? item.tp) ?? 0;
      const comment = String(item.comment ?? '').trim();
      const robotId: import('../types/index.ts').PendingOrder['robotId'] =
        comment.includes('STRADDLE')
          ? 'straddle_ai'
          : comment.includes('EMA')
            ? 'ema_ai'
            : comment.includes('CRT')
              ? 'crt_ai'
              : 'MANUAL';

      orders.push({
        ticket: ticketNum,
        externalOrderId: extId || String(ticketNum),
        accountId: account.id,
        accountType: account.accountType,
        symbol,
        type: mappedType,
        lots,
        price,
        sl,
        tp,
        expiration: String(item.expiration ?? 'GTC'),
        status: statusStr || 'pending',
        createdAt: String(item.createdAt ?? item.openTime ?? new Date().toISOString()),
        comment,
        robotId,
        magicNumber: 1001,
      });
    }

    return { ok: true, status: res.status, orders };
  } catch (err: any) {
    return { ok: false, status: 502, orders: [], error: err?.message || 'Failed to fetch pending orders.' };
  }
}

/**
 * Cancels a pending order via TickerAll DELETE /v1/accounts/{accountId}/orders/{ticket}.
 */
export async function cancelPendingOrderViaProvider(
  config: BrokerApiConfig,
  apiKey: string,
  account: MT5Account,
  orderTicketOrId: string | number
): Promise<{ ok: boolean; status?: number; raw?: any; error?: string; errorCode?: string }> {
  if (!apiKey || !account.externalAccountId) {
    return { ok: false, status: 400, errorCode: 'MISSING_API_KEY', error: 'Missing API key or accountId.' };
  }
  const url = buildEndpointUrl(config.baseUrl, '/v1/accounts/{accountId}/orders/{orderId}', {
    accountId: account.externalAccountId,
    orderId: String(orderTicketOrId),
  });

  try {
    const res = await tickerAllFetch(url, apiKey, {
      method: 'DELETE',
      timeoutMs: 15000,
      extraHeaders: { 'Idempotency-Key': crypto.randomUUID() },
    });
    if (!res.ok) {
      const err = parseTickerAllError(res.status, res.data, res.rawText);
      return { ok: false, status: res.status, errorCode: err.code, raw: res.data, error: err.formatted };
    }
    return { ok: true, status: res.status, raw: res.data };
  } catch (err: any) {
    return { ok: false, status: 502, errorCode: 'NETWORK_ERROR', error: err?.message || 'Failed to cancel pending order.' };
  }
}


