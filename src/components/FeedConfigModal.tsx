import React, { useState, useEffect } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Pause,
  Play,
  PlugZap,
  Unplug,
  X,
} from 'lucide-react';
import { FeedConfig, FeedMode, LiveConnectionStatus } from '../types/options';
import {
  buildBackendHeaders,
  deriveOptionChainWsUrl,
  getDefaultBackendRestUrl,
  resolveActiveUpstoxSessionId,
  sanitizeWebSocketUrl,
} from '../utils/backendConfig';

interface FeedConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: FeedConfig;
  feedMode: FeedMode;
  isSimRunning: boolean;
  onToggleSimRunning: () => void;
  liveStatus: LiveConnectionStatus;
  liveError: string | null;
  onConnectLive: (nextConfig: FeedConfig) => void;
  onDisconnectLive: () => void;
  onApplyManualSnapshot: (rawPayload: unknown) => {
    ok: boolean;
    strikesCount: number;
    spot?: number;
    error?: string;
  };
}

interface EndpointCheckStatus {
  state: 'IDLE' | 'TESTING' | 'OK' | 'FAIL';
  message: string;
}

export const FeedConfigModal: React.FC<FeedConfigModalProps> = ({
  isOpen,
  onClose,
  config,
  feedMode,
  isSimRunning,
  onToggleSimRunning,
  liveStatus,
  liveError,
  onConnectLive,
  onDisconnectLive,
  onApplyManualSnapshot,
}) => {
  const [restUrl, setRestUrl] = useState(config.restUrl);
  const [wsUrl, setWsUrl] = useState(config.wsUrl);
  const [apiToken, setApiToken] = useState(config.apiToken);
  const [clientId, setClientId] = useState(config.clientId);

  const [restCheck, setRestCheck] = useState<EndpointCheckStatus>({
    state: 'IDLE',
    message: '',
  });
  const [wsCheck, setWsCheck] = useState<EndpointCheckStatus>({
    state: 'IDLE',
    message: '',
  });
  const [isTesting, setIsTesting] = useState(false);

  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [rawJsonText, setRawJsonText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRestUrl(config.restUrl);
      setWsUrl(config.wsUrl);
      setApiToken(config.apiToken);
      setClientId(config.clientId);
      setRestCheck({ state: 'IDLE', message: '' });
      setWsCheck({ state: 'IDLE', message: '' });
      setIsTesting(false);
      setPasteError(null);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const testRestEndpoint = async (rawBase: string, token: string): Promise<EndpointCheckStatus> => {
    const cleanBase = rawBase.trim().replace(/\/+$/, '');
    if (!cleanBase) {
      return {
        state: 'FAIL',
        message: `REST URL is empty. Enter e.g. ${getDefaultBackendRestUrl()}`,
      };
    }

    const candidates = [
      `${cleanBase}/health`,
      `${cleanBase}/api/option-chain`,
      `${cleanBase}/option-chain`,
      cleanBase,
    ];

    const headers = buildBackendHeaders(token);

    let lastHttpStatus: number | null = null;
    let lastUrl = candidates[0];

    for (const url of candidates) {
      lastUrl = url;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3500);
      const startedAt = performance.now();

      try {
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          headers,
          signal: controller.signal,
        });
        window.clearTimeout(timeoutId);
        const latency = Math.round(performance.now() - startedAt);

        if (res.ok) {
          return {
            state: 'OK',
            message: `HTTP ${res.status} OK at ${url} (${latency}ms)`,
          };
        }

        lastHttpStatus = res.status;
        if (res.status !== 404) {
          const bodySnippet = await res.text().catch(() => '');
          return {
            state: 'FAIL',
            message: `HTTP ${res.status} ${res.statusText} from ${url}${
              bodySnippet ? ` — ${bodySnippet.slice(0, 90)}` : ''
            }`,
          };
        }
      } catch (err) {
        window.clearTimeout(timeoutId);
        const errDetail =
          err instanceof DOMException && err.name === 'AbortError'
            ? 'Request timed out after 3.5s'
            : err instanceof Error
            ? `${err.name}: ${err.message} (server offline, unreachable, or CORS blocked)`
            : 'Network request failed';
        return {
          state: 'FAIL',
          message: `${errDetail} at ${url}`,
        };
      }
    }

    return {
      state: 'FAIL',
      message:
        lastHttpStatus !== null
          ? `Endpoint returned HTTP ${lastHttpStatus} at ${lastUrl}`
          : `No reachable REST endpoint found under ${cleanBase}`,
    };
  };

  const testWebSocketEndpoint = (rawWs: string, token: string, cid: string): Promise<EndpointCheckStatus> => {
    const cleanWs = sanitizeWebSocketUrl(rawWs.trim());
    if (!cleanWs) {
      return Promise.resolve({
        state: 'FAIL',
        message: `WebSocket URL is empty. Enter e.g. ${deriveOptionChainWsUrl(
          restUrl
        )}`,
      });
    }

    if (!cleanWs.startsWith('ws://') && !cleanWs.startsWith('wss://')) {
      return Promise.resolve({
        state: 'FAIL',
        message: `Invalid protocol in "${cleanWs}". Must start with ws:// or wss://`,
      });
    }

    return new Promise((resolve) => {
      let settled = false;
      const startedAt = performance.now();
      let socket: WebSocket | null = null;

      const finish = (result: EndpointCheckStatus) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
          try {
            socket.close(1000, 'Health test complete');
          } catch {
            // ignore
          }
        }
        resolve(result);
      };

      const timeoutId = window.setTimeout(() => {
        finish({
          state: 'FAIL',
          message: `WebSocket handshake timed out after 4s at ${cleanWs}`,
        });
      }, 4000);

      try {
        socket = new WebSocket(cleanWs);

        socket.onopen = () => {
          const latency = Math.round(performance.now() - startedAt);
          const sessionId = resolveActiveUpstoxSessionId();
          if (sessionId || token.trim() || cid.trim()) {
            try {
              socket?.send(
                JSON.stringify({
                  type: 'PING',
                  ...(sessionId ? { session_id: sessionId } : {}),
                  ...(token.trim() ? { token: token.trim() } : {}),
                  ...(cid.trim() ? { clientId: cid.trim() } : {}),
                })
              );
            } catch {
              // ignore send error on test
            }
          }
          finish({
            state: 'OK',
            message: `Handshake connected at ${cleanWs} (${latency}ms)`,
          });
        };

        socket.onerror = () => {
          // Wait briefly for onclose to capture close code if available
          window.setTimeout(() => {
            finish({
              state: 'FAIL',
              message: `WebSocket connection failed at ${cleanWs} (server offline, wrong path, or mixed-content ws:// blocked on HTTPS page)`,
            });
          }, 120);
        };

        socket.onclose = (ev) => {
          if (ev.code === 1000) return;
          const reasonPart = ev.reason ? ` — ${ev.reason}` : '';
          finish({
            state: 'FAIL',
            message: `WebSocket closed (code ${ev.code}${reasonPart}) at ${cleanWs}`,
          });
        };
      } catch (err) {
        finish({
          state: 'FAIL',
          message:
            err instanceof Error
              ? `${err.name}: ${err.message}`
              : `Failed to open WebSocket at ${cleanWs}`,
        });
      }
    });
  };

  const handleTestBothConnections = async () => {
    setIsTesting(true);
    setRestCheck({ state: 'TESTING', message: `Testing ${restUrl.trim() || '(empty)'}...` });
    setWsCheck({ state: 'TESTING', message: `Testing ${wsUrl.trim() || '(empty)'}...` });

    const [restResult, wsResult] = await Promise.all([
      testRestEndpoint(restUrl, apiToken),
      testWebSocketEndpoint(wsUrl, apiToken, clientId),
    ]);

    setRestCheck(restResult);
    setWsCheck(wsResult);
    setIsTesting(false);
  };

  const handleRenderPastedJson = () => {
    const trimmed = rawJsonText.trim();
    if (!trimmed) {
      setPasteError('Paste raw JSON from /api/option-chain before rendering.');
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch (err) {
      setPasteError(
        err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.'
      );
      return;
    }

    const result = onApplyManualSnapshot(parsedJson);
    if (!result.ok) {
      setPasteError(
        result.error ||
          'JSON parsed, but no recognizable option chain strikes or spot fields were found.'
      );
      return;
    }

    setPasteError(null);
    setIsPasteOpen(false);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConnectLive({
      restUrl: restUrl.trim().replace(/\/+$/, ''),
      wsUrl: wsUrl.trim(),
      apiToken: apiToken.trim(),
      clientId: clientId.trim(),
    });
  };

  const renderCheckBadge = (label: string, check: EndpointCheckStatus) => {
    if (check.state === 'IDLE') return null;
    return (
      <div
        className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs ${
          check.state === 'OK'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : check.state === 'FAIL'
            ? 'border-rose-200 bg-rose-50 text-rose-800'
            : 'border-slate-200 bg-white text-slate-600'
        }`}
      >
        {check.state === 'OK' && (
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
        )}
        {check.state === 'FAIL' && (
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
        )}
        <div className="min-w-0 break-words">
          <span className="font-semibold">{label}: </span>
          <span className="font-mono text-[11px]">{check.message}</span>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feed-config-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="feed-config-title"
              className="font-display text-base font-bold text-slate-900"
            >
              Feed Settings &amp; Backend Diagnostics
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure REST &amp; WebSocket endpoints. Falls back to REST polling if WS fails,
              and Mock Simulation if backend is offline.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-5">
          {/* Mock Simulation Fallback Ticks */}
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Mock Simulation Fallback Ticks
              </div>
              <div className="text-[11px] text-slate-500">
                {feedMode === 'MOCK' ||
                (liveStatus !== 'CONNECTED' && liveStatus !== 'REST_POLLING')
                  ? isSimRunning
                    ? 'Simulating live NIFTY ticks every 1.5s as fallback'
                    : 'Static realistic NIFTY option chain active'
                  : 'Paused while live backend feed is active'}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleSimRunning}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {isSimRunning ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-orange-600" />
                  <span>Pause Ticks</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Start Ticks</span>
                </>
              )}
            </button>
          </div>

          {/* Backend REST & WebSocket Inputs */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="rest-url-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Backend REST API URL
              </label>
              <input
                id="rest-url-input"
                type="text"
                value={restUrl}
                onChange={(e) => {
                  const nextRest = e.target.value;
                  const prevDerivedWs = deriveOptionChainWsUrl(restUrl);
                  setRestUrl(nextRest);
                  if (!wsUrl.trim() || wsUrl.trim() === prevDerivedWs) {
                    setWsUrl(deriveOptionChainWsUrl(nextRest));
                  }
                }}
                placeholder={getDefaultBackendRestUrl()}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ws-url-input"
                className="block text-xs font-semibold text-slate-700"
              >
                WebSocket Stream URL
              </label>
              <input
                id="ws-url-input"
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder={deriveOptionChainWsUrl(restUrl)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Test Both REST + WebSocket Connections & Paste JSON Snapshot */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Activity className="h-3.5 w-3.5 text-blue-600" />
                <span>Backend Connectivity &amp; Manual Snapshot</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPasteOpen((prev) => !prev);
                    setPasteError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-semibold transition-colors ${
                    isPasteOpen
                      ? 'border-orange-400 bg-orange-50 text-orange-700'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-orange-400 hover:text-orange-700'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste JSON Snapshot</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestBothConnections}
                  disabled={isTesting}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-500 hover:text-blue-700 disabled:opacity-50"
                >
                  {isTesting ? 'Testing...' : 'Test Connection'}
                </button>
              </div>
            </div>

            {(restCheck.state !== 'IDLE' || wsCheck.state !== 'IDLE') && (
              <div className="mt-2.5 space-y-2">
                {renderCheckBadge('REST API', restCheck)}
                {renderCheckBadge('WebSocket', wsCheck)}
              </div>
            )}

            {isPasteOpen && (
              <div className="mt-3 space-y-2.5 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="paste-json-snapshot"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Raw JSON from /api/option-chain
                  </label>
                  {rawJsonText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawJsonText('');
                        setPasteError(null);
                      }}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <textarea
                  id="paste-json-snapshot"
                  rows={6}
                  value={rawJsonText}
                  onChange={(e) => {
                    setRawJsonText(e.target.value);
                    if (pasteError) setPasteError(null);
                  }}
                  placeholder='Paste JSON response from /api/option-chain (supports Upstox { "data": [...] }, NSE { "records": ... }, or { "spot": 25349.65, "chain": [...] })'
                  className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-[11px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />

                {pasteError && (
                  <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span className="font-mono text-[11px] break-words">{pasteError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPasteOpen(false);
                      setPasteError(null);
                    }}
                    className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleRenderPastedJson}
                    className="rounded-md bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-600"
                  >
                    Render in Option Chain
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Broker Token & Client ID */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="broker-token-input"
                className="block text-xs font-semibold text-slate-700"
              >
                Broker API Token / Session (Optional)
              </label>
              <input
                id="broker-token-input"
                type="password"
                value={apiToken}
                onChange={(e) => setApiToken(e.target.value)}
                placeholder="access_token / session_id"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="broker-client-id"
                className="block text-xs font-semibold text-slate-700"
              >
                Client ID (Optional)
              </label>
              <input
                id="broker-client-id"
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="e.g. TG1024"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Active Live Connection Status + Exact Error Display */}
          {feedMode === 'LIVE' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-600">Active Live Stream State</span>
                <span
                  className={`font-mono font-semibold ${
                    liveStatus === 'CONNECTED'
                      ? 'text-emerald-600'
                      : liveStatus === 'REST_POLLING'
                      ? 'text-blue-700'
                      : liveStatus === 'RECONNECTING' || liveStatus === 'CONNECTING'
                      ? 'text-amber-700'
                      : 'text-rose-600'
                  }`}
                >
                  {liveStatus === 'CONNECTED'
                    ? 'Connected (WebSocket)'
                    : liveStatus === 'REST_POLLING'
                    ? 'REST Polling Fallback Active'
                    : liveStatus === 'RECONNECTING'
                    ? 'Reconnecting (Mock fallback active)'
                    : liveStatus}
                </span>
              </div>
              {liveError && (
                <p className="mt-1.5 font-mono text-[11px] text-rose-700 break-words">
                  {liveError}
                </p>
              )}
            </div>
          )}

          {/* Expected Payload Contract */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-[11px] font-semibold text-slate-700">
              Supported Payloads (Object, Nested Envelope, or Array)
            </div>
            <pre className="mt-1.5 overflow-x-auto font-mono text-[10.5px] leading-relaxed text-slate-600">
{`// Object or { data: { ... } } or [{ strike, call, put }]
{
  "spot": 25349.65, "pcr": 0.92, "maxPain": 25400, "indiaVix": 14.82,
  "chain": [{ "strike": 25350, "call": { "oi": 3850000, "ltp": 148.5, "iv": 14.1 }, "put": { ... } }]
}`}
            </pre>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                onDisconnectLive();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Unplug className="h-3.5 w-3.5 text-slate-500" />
              <span>Switch to Mock</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={!wsUrl.trim() && !restUrl.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
              >
                <PlugZap className="h-3.5 w-3.5" />
                <span>Connect Live Feed</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
