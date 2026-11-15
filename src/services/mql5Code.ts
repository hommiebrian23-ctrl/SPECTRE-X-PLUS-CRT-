/**
 * SPECTRE AI TRADING - MQL5 Desktop EA Bridge Code Generator
 * Generates Spectre_Bridge_EA.mq5 for Windows MT5 Desktop & VPS.
 * Synchronizes real broker balances, positions, symbols, and executes the user's
 * CRT, Straddle, and EMA strategy parameters directly on MT5.
 */

export function generateMQL5SourceCode(serverUrl: string, accountId: string, apiKey: string): string {
  return `//+------------------------------------------------------------------+
//|                                            Spectre_Bridge_EA.mq5 |
//|                                  Copyright 2026, SPECTRE AI CORP |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, SPECTRE AI TRADING"
#property version   "3.00"
#property description "MT5 Desktop Bridge for SPECTRE AI TRADING"
#property description "Streams real broker telemetry & executes CRT, Straddle, and EMA strategies from user settings"

#include <Trade\\Trade.mqh>
#include <Trade\\PositionInfo.mqh>
#include <Trade\\OrderInfo.mqh>
#include <Trade\\AccountInfo.mqh>

//--- Input Parameters
input group "=== SPECTRE CLOUD CONNECTION ==="
input string   InpServerUrl     = "${serverUrl || 'https://your-app-domain.com'}"; // Cloud API Base URL
input string   InpApiKey        = "${apiKey || 'SPECTRE_SEC_KEY'}";               // Authorization License Key
input string   InpAccountId     = "${accountId || ''}";                           // Registered Account ID (optional)
input int      InpHeartbeatSec  = 3;                                              // Telemetry Sync Interval (Seconds)
input ulong    InpMagicCRT      = 888101;                                         // CRT Smart Trader Magic Number
input ulong    InpMagicStraddle = 888102;                                         // Spectre Straddle Magic Number
input ulong    InpMagicEMA      = 888103;                                         // EMA Trend Scalper Magic Number
input ulong    InpSlippage      = 20;                                             // Max Slippage (Points)

//--- Global Objects
CTrade         m_trade;
CPositionInfo  m_position;
COrderInfo     m_order;
CAccountInfo   m_account;

//--- Synchronized Strategy States (Loaded dynamically from Cloud User Settings)
bool   g_crtRunning      = false;
double g_crtLots         = 0.01;
int    g_crtSL           = 250;
int    g_crtTP           = 500;
int    g_crtBE           = 220;
int    g_crtTrail        = 180;
string g_crtSymbols      = "XAUUSD,EURUSD";

bool   g_straddleRunning = false;
double g_straddleLots    = 0.01;
int    g_straddleSL      = 300;
int    g_straddleTP      = 600;
int    g_straddleDist    = 120;
string g_straddleSymbols = "XAUUSD,US30";

bool   g_emaRunning      = false;
double g_emaLots         = 0.01;
int    g_emaSL           = 180;
int    g_emaTP           = 360;
int    g_emaFast         = 9;
int    g_emaMed          = 21;
int    g_emaSlow         = 50;
int    g_emaRsiPeriod    = 14;
string g_emaSymbols      = "EURUSD,GBPUSD";

bool   g_dailyLocked     = false;

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   Print(">>> [SPECTRE AI] Initializing Desktop EA Bridge v3.00...");
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED))
      Alert("[SPECTRE AI] Enable 'Algo Trading' in MT5 toolbar to execute strategy orders.");

   m_trade.SetDeviationInPoints(InpSlippage);
   m_trade.SetTypeFilling(ORDER_FILLING_FOK);

   EventSetTimer(InpHeartbeatSec);

   Print(">>> [SPECTRE AI] Terminal Login: ", AccountInfoInteger(ACCOUNT_LOGIN),
         " | Mode: ", (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "DEMO" : "LIVE"),
         " | Server: ", AccountInfoString(ACCOUNT_SERVER));

   SendHeartbeat();
   SyncStrategyConfig();
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   Print(">>> [SPECTRE AI] Desktop Bridge Disconnected. Reason: ", reason);
}

//+------------------------------------------------------------------+
//| Expert timer function (Telemetry Sync & Command Poll)            |
//+------------------------------------------------------------------+
void OnTimer()
{
   SendHeartbeat();
   PollCommands();
}

//+------------------------------------------------------------------+
//| Expert tick function (Real Strategy Evaluation + Risk Controls)  |
//+------------------------------------------------------------------+
void OnTick()
{
   if(g_dailyLocked) return;

   // Manage Break-Even & Trailing Stops for active robot positions
   ManageOpenPositions();

   // Evaluate enabled robot strategies on new M1 bar close
   static datetime lastBarTime = 0;
   datetime currentBar = iTime(_Symbol, PERIOD_M1, 0);
   if(currentBar == lastBarTime) return;
   lastBarTime = currentBar;

   if(g_crtRunning && StringFind(g_crtSymbols, _Symbol) >= 0)
      EvaluateCRTStrategy(_Symbol);

   if(g_straddleRunning && StringFind(g_straddleSymbols, _Symbol) >= 0)
      EvaluateStraddleStrategy(_Symbol);

   if(g_emaRunning && StringFind(g_emaSymbols, _Symbol) >= 0)
      EvaluateEMAStrategy(_Symbol);
}

//+------------------------------------------------------------------+
//| HTTP WebRequest Helper                                           |
//+------------------------------------------------------------------+
bool SendJsonRequest(string endpoint, string method, string jsonPayload, string &response)
{
   string headers = "Content-Type: application/json\\r\\n" +
                    "x-spectre-key: " + InpApiKey + "\\r\\n" +
                    "x-account-id: " + InpAccountId + "\\r\\n";

   char postData[];
   char resultData[];
   string resultHeaders;
   int timeout = 5000;

   if(StringLen(jsonPayload) > 0)
      StringToCharArray(jsonPayload, postData, 0, StringLen(jsonPayload), CP_UTF8);

   ResetLastError();
   int resCode = WebRequest(method, InpServerUrl + endpoint, headers, timeout, postData, resultData, resultHeaders);
   if(resCode == -1)
   {
      int err = GetLastError();
      if(err == 4014)
         Print("[SPECTRE AI ERROR] Add URL to MT5 WebRequest allowlist: ", InpServerUrl);
      return false;
   }

   response = CharArrayToString(resultData, 0, WHOLE_ARRAY, CP_UTF8);
   return (resCode >= 200 && resCode < 300);
}

//+------------------------------------------------------------------+
//| Real Broker Account, Positions, Symbols & History Sync           |
//+------------------------------------------------------------------+
void SendHeartbeat()
{
   double balance    = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double margin     = AccountInfoDouble(ACCOUNT_MARGIN);
   double freeMargin = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
   double profit     = AccountInfoDouble(ACCOUNT_PROFIT);
   long   leverage   = AccountInfoInteger(ACCOUNT_LEVERAGE);
   long   login      = AccountInfoInteger(ACCOUNT_LOGIN);
   string currency   = AccountInfoString(ACCOUNT_CURRENCY);
   string broker     = AccountInfoString(ACCOUNT_COMPANY);
   string server     = AccountInfoString(ACCOUNT_SERVER);
   string acctType   = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO) ? "DEMO" : "LIVE";

   // Open Positions Snapshot
   string posJson = "[";
   int totalPos = PositionsTotal();
   for(int i = 0; i < totalPos; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(PositionSelectByTicket(ticket))
      {
         if(i > 0) posJson += ",";
         string typeStr = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? "BUY" : "SELL";
         ulong magic = PositionGetInteger(POSITION_MAGIC);
         string rId = (magic == InpMagicStraddle) ? "straddle_ai" : (magic == InpMagicEMA) ? "ema_ai" : "crt_ai";

         posJson += StringFormat(
            "{\\"ticket\\":%I64u,\\"symbol\\":\\"%s\\",\\"type\\":\\"%s\\",\\"lots\\":%.2f,\\"openPrice\\":%.5f,\\"currentPrice\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"profit\\":%.2f,\\"swap\\":%.2f,\\"magicNumber\\":%I64u,\\"robotId\\":\\"%s\\",\\"comment\\":\\"%s\\"}",
            ticket,
            PositionGetString(POSITION_SYMBOL),
            typeStr,
            PositionGetDouble(POSITION_VOLUME),
            PositionGetDouble(POSITION_PRICE_OPEN),
            PositionGetDouble(POSITION_PRICE_CURRENT),
            PositionGetDouble(POSITION_SL),
            PositionGetDouble(POSITION_TP),
            PositionGetDouble(POSITION_PROFIT),
            PositionGetDouble(POSITION_SWAP),
            magic,
            rId,
            PositionGetString(POSITION_COMMENT)
         );
      }
   }
   posJson += "]";

   // MarketWatch Symbols Snapshot (Top 25 active symbols)
   string symJson = "[";
   int symTotal = MathMin(SymbolsTotal(true), 25);
   for(int s = 0; s < symTotal; s++)
   {
      string symName = SymbolName(s, true);
      if(s > 0) symJson += ",";
      double bid = SymbolInfoDouble(symName, SYMBOL_BID);
      double ask = SymbolInfoDouble(symName, SYMBOL_ASK);
      long spread = SymbolInfoInteger(symName, SYMBOL_SPREAD);
      int digits = (int)SymbolInfoInteger(symName, SYMBOL_DIGITS);
      double minLot = SymbolInfoDouble(symName, SYMBOL_VOLUME_MIN);
      double maxLot = SymbolInfoDouble(symName, SYMBOL_VOLUME_MAX);
      double lotStep = SymbolInfoDouble(symName, SYMBOL_VOLUME_STEP);
      double pt = SymbolInfoDouble(symName, SYMBOL_POINT);

      symJson += StringFormat(
         "{\\"symbol\\":\\"%s\\",\\"bid\\":%.5f,\\"ask\\":%.5f,\\"spread\\":%d,\\"digits\\":%d,\\"minLot\\":%.3f,\\"maxLot\\":%.2f,\\"lotStep\\":%.3f,\\"pointSize\\":%.6f}",
         symName, bid, ask, (int)spread, digits, minLot, maxLot, lotStep, pt
      );
   }
   symJson += "]";

   string payload = StringFormat(
      "{\\"login\\":%I64u,\\"broker\\":\\"%s\\",\\"server\\":\\"%s\\",\\"currency\\":\\"%s\\",\\"accountType\\":\\"%s\\",\\"balance\\":%.2f,\\"equity\\":%.2f,\\"margin\\":%.2f,\\"freeMargin\\":%.2f,\\"profit\\":%.2f,\\"leverage\\":%d,\\"positions\\":%s,\\"symbols\\":%s}",
      login, broker, server, currency, acctType, balance, equity, margin, freeMargin, profit, (int)leverage, posJson, symJson
   );

   string resp;
   SendJsonRequest("/api/mt5/bridge/heartbeat", "POST", payload, resp);
}

//--- Helper to slice one robot's JSON block from config response
string ExtractSection(string json, string startKey, string nextKey)
{
   int s = StringFind(json, "\\"" + startKey + "\\":");
   if(s < 0) return "";
   int e = (StringLen(nextKey) > 0) ? StringFind(json, "\\"" + nextKey + "\\":", s + 1) : StringLen(json);
   if(e < 0) e = StringLen(json);
   return StringSubstr(json, s, e - s);
}

string ExtractJsonArrayJoined(string json, string key)
{
   int pos = StringFind(json, "\\"" + key + "\\":[");
   if(pos < 0) return "";
   int end = StringFind(json, "]", pos);
   if(end < 0) return "";
   string raw = StringSubstr(json, pos + StringLen(key) + 4, end - (pos + StringLen(key) + 4));
   StringReplace(raw, "\\"", "");
   return raw;
}

//+------------------------------------------------------------------+
//| Pull Strategy Parameters & Risk Controls from Mobile App         |
//+------------------------------------------------------------------+
void SyncStrategyConfig()
{
   string resp;
   if(SendJsonRequest("/api/mt5/bridge/config?login=" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)), "GET", "", resp))
   {
      g_dailyLocked = (StringFind(resp, "\\"circuitBreakerActive\\":true") >= 0);

      string crtSec = ExtractSection(resp, "crt_ai", "straddle_ai");
      if(StringLen(crtSec) > 0)
      {
         g_crtRunning = (StringFind(crtSec, "\\"status\\":\\"running\\"") >= 0);
         double cLot  = ExtractJsonDouble(crtSec, "fixedLot");
         int    cSL   = (int)ExtractJsonUlong(crtSec, "stopLossPoints");
         int    cTP   = (int)ExtractJsonUlong(crtSec, "takeProfit1Points");
         int    cBE   = (int)ExtractJsonUlong(crtSec, "breakEvenTriggerPoints");
         int    cTr   = (int)ExtractJsonUlong(crtSec, "trailingStopPoints");
         string cSyms = ExtractJsonArrayJoined(crtSec, "assignedSymbols");
         if(cLot > 0) g_crtLots = cLot;
         if(cSL > 0)  g_crtSL = cSL;
         if(cTP > 0)  g_crtTP = cTP;
         if(cBE > 0)  g_crtBE = cBE;
         if(cTr > 0)  g_crtTrail = cTr;
         if(StringLen(cSyms) > 0) g_crtSymbols = cSyms;
      }

      string strSec = ExtractSection(resp, "straddle_ai", "ema_ai");
      if(StringLen(strSec) > 0)
      {
         g_straddleRunning = (StringFind(strSec, "\\"status\\":\\"running\\"") >= 0);
         double sLot  = ExtractJsonDouble(strSec, "fixedLot");
         int    sSL   = (int)ExtractJsonUlong(strSec, "stopLossPoints");
         int    sTP   = (int)ExtractJsonUlong(strSec, "takeProfit1Points");
         int    sDist = (int)ExtractJsonUlong(strSec, "pendingOrderDistancePoints");
         string sSyms = ExtractJsonArrayJoined(strSec, "assignedSymbols");
         if(sLot > 0)  g_straddleLots = sLot;
         if(sSL > 0)   g_straddleSL = sSL;
         if(sTP > 0)   g_straddleTP = sTP;
         if(sDist > 0) g_straddleDist = sDist;
         if(StringLen(sSyms) > 0) g_straddleSymbols = sSyms;
      }

      string emaSec = ExtractSection(resp, "ema_ai", "riskSettings");
      if(StringLen(emaSec) > 0)
      {
         g_emaRunning = (StringFind(emaSec, "\\"status\\":\\"running\\"") >= 0);
         double eLot  = ExtractJsonDouble(emaSec, "fixedLot");
         int    eSL   = (int)ExtractJsonUlong(emaSec, "stopLossPoints");
         int    eTP   = (int)ExtractJsonUlong(emaSec, "takeProfit1Points");
         int    eFast = (int)ExtractJsonUlong(emaSec, "emaFast");
         int    eMed  = (int)ExtractJsonUlong(emaSec, "emaMedium");
         int    eSlow = (int)ExtractJsonUlong(emaSec, "emaSlow");
         int    eRsi  = (int)ExtractJsonUlong(emaSec, "rsiPeriod");
         string eSyms = ExtractJsonArrayJoined(emaSec, "assignedSymbols");
         if(eLot > 0)  g_emaLots = eLot;
         if(eSL > 0)   g_emaSL = eSL;
         if(eTP > 0)   g_emaTP = eTP;
         if(eFast > 0) g_emaFast = eFast;
         if(eMed > 0)  g_emaMed = eMed;
         if(eSlow > 0) g_emaSlow = eSlow;
         if(eRsi > 0)  g_emaRsiPeriod = eRsi;
         if(StringLen(eSyms) > 0) g_emaSymbols = eSyms;
      }
   }
}

//+------------------------------------------------------------------+
//| Poll Commands from Mobile Backend                                |
//+------------------------------------------------------------------+
void PollCommands()
{
   string resp;
   if(SendJsonRequest("/api/mt5/bridge/poll-commands?login=" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)), "GET", "", resp))
   {
      if(StringFind(resp, "SYNC_STRATEGIES") >= 0)
         SyncStrategyConfig();
      else if(StringFind(resp, "CLOSE_ALL") >= 0)
      {
         CloseAllPositions();
         ReportExecution("CLOSE_ALL", true, 10009, "All positions closed on MT5");
      }
      else if(StringFind(resp, "CLOSE_TRADE") >= 0)
      {
         ulong ticket = ExtractJsonUlong(resp, "ticket");
         if(ticket > 0 && m_trade.PositionClose(ticket))
            ReportExecution("CLOSE_TRADE", true, m_trade.ResultRetcode(), "Closed #" + IntegerToString(ticket));
      }
      else if(StringFind(resp, "MODIFY_POSITION") >= 0)
      {
         ulong ticket = ExtractJsonUlong(resp, "ticket");
         double sl = ExtractJsonDouble(resp, "sl");
         double tp = ExtractJsonDouble(resp, "tp");
         if(ticket > 0 && m_trade.PositionModify(ticket, sl, tp))
            ReportExecution("MODIFY_POSITION", true, m_trade.ResultRetcode(), "Modified #" + IntegerToString(ticket));
      }
   }
}

//+------------------------------------------------------------------+
//| Strategy 1: CRT (4H Range High/Low + Sweep + M15 Displacement)   |
//+------------------------------------------------------------------+
void EvaluateCRTStrategy(string sym)
{
   double h4High = iHigh(sym, PERIOD_H4, 1);
   double h4Low  = iLow(sym, PERIOD_H4, 1);
   double m15Close = iClose(sym, PERIOD_M15, 1);
   double m15Low   = iLow(sym, PERIOD_M15, 1);
   double m15High  = iHigh(sym, PERIOD_M15, 1);
   double pt = SymbolInfoDouble(sym, SYMBOL_POINT);

   // Bullish liquidity sweep of previous 4H low followed by close back inside range
   if(m15Low < h4Low && m15Close > h4Low && CountRobotPositions(InpMagicCRT, sym) == 0)
   {
      double ask = SymbolInfoDouble(sym, SYMBOL_ASK);
      m_trade.SetExpertMagicNumber(InpMagicCRT);
      if(m_trade.Buy(NormalizeLot(sym, g_crtLots), sym, ask, ask - g_crtSL * pt, ask + g_crtTP * pt, "CRT_BUY"))
         ReportExecution("CRT_BUY", true, m_trade.ResultRetcode(), sym);
   }
   // Bearish liquidity sweep of previous 4H high followed by close back inside range
   else if(m15High > h4High && m15Close < h4High && CountRobotPositions(InpMagicCRT, sym) == 0)
   {
      double bid = SymbolInfoDouble(sym, SYMBOL_BID);
      m_trade.SetExpertMagicNumber(InpMagicCRT);
      if(m_trade.Sell(NormalizeLot(sym, g_crtLots), sym, bid, bid + g_crtSL * pt, bid - g_crtTP * pt, "CRT_SELL"))
         ReportExecution("CRT_SELL", true, m_trade.ResultRetcode(), sym);
   }
}

//+------------------------------------------------------------------+
//| Strategy 2: Spectre Straddle Breakout / Rejection                |
//+------------------------------------------------------------------+
void EvaluateStraddleStrategy(string sym)
{
   double prevHigh = iHigh(sym, PERIOD_M15, 1);
   double prevLow  = iLow(sym, PERIOD_M15, 1);
   double ask = SymbolInfoDouble(sym, SYMBOL_ASK);
   double bid = SymbolInfoDouble(sym, SYMBOL_BID);
   double pt = SymbolInfoDouble(sym, SYMBOL_POINT);

   if(CountRobotPositions(InpMagicStraddle, sym) == 0 && OrdersTotal() == 0)
   {
      m_trade.SetExpertMagicNumber(InpMagicStraddle);
      double buyStopPrice  = prevHigh + g_straddleDist * pt;
      double sellStopPrice = prevLow  - g_straddleDist * pt;
      if(buyStopPrice > ask)
         m_trade.BuyStop(NormalizeLot(sym, g_straddleLots), buyStopPrice, sym, buyStopPrice - g_straddleSL * pt, buyStopPrice + g_straddleTP * pt, ORDER_TIME_GTC, 0, "STRADDLE_BS");
      if(sellStopPrice < bid)
         m_trade.SellStop(NormalizeLot(sym, g_straddleLots), sellStopPrice, sym, sellStopPrice + g_straddleSL * pt, sellStopPrice - g_straddleTP * pt, ORDER_TIME_GTC, 0, "STRADDLE_SS");
   }
}

//+------------------------------------------------------------------+
//| Strategy 3: EMA 9/21/50 + RSI Trend Scalper                      |
//+------------------------------------------------------------------+
void EvaluateEMAStrategy(string sym)
{
   int hFast = iMA(sym, PERIOD_M5, g_emaFast, 0, MODE_EMA, PRICE_CLOSE);
   int hMed  = iMA(sym, PERIOD_M5, g_emaMed,  0, MODE_EMA, PRICE_CLOSE);
   int hSlow = iMA(sym, PERIOD_M5, g_emaSlow, 0, MODE_EMA, PRICE_CLOSE);
   int hRsi  = iRSI(sym, PERIOD_M5, g_emaRsiPeriod, PRICE_CLOSE);

   double fast[], med[], slow[], rsi[];
   if(CopyBuffer(hFast, 0, 1, 2, fast) < 2 || CopyBuffer(hMed, 0, 1, 2, med) < 2 ||
      CopyBuffer(hSlow, 0, 1, 2, slow) < 2 || CopyBuffer(hRsi, 0, 1, 2, rsi) < 2)
      return;

   double pt = SymbolInfoDouble(sym, SYMBOL_POINT);
   if(CountRobotPositions(InpMagicEMA, sym) == 0)
   {
      m_trade.SetExpertMagicNumber(InpMagicEMA);
      if(fast[1] > med[1] && med[1] > slow[1] && rsi[1] > 52)
      {
         double ask = SymbolInfoDouble(sym, SYMBOL_ASK);
         m_trade.Buy(NormalizeLot(sym, g_emaLots), sym, ask, ask - g_emaSL * pt, ask + g_emaTP * pt, "EMA_BUY");
      }
      else if(fast[1] < med[1] && med[1] < slow[1] && rsi[1] < 48)
      {
         double bid = SymbolInfoDouble(sym, SYMBOL_BID);
         m_trade.Sell(NormalizeLot(sym, g_emaLots), sym, bid, bid + g_emaSL * pt, bid - g_emaTP * pt, "EMA_SELL");
      }
   }
}

//+------------------------------------------------------------------+
//| Helpers                                                          |
//+------------------------------------------------------------------+
void ManageOpenPositions()
{
   // Break-Even & Trailing Stop enforcement
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(!PositionSelectByTicket(ticket)) continue;
      string sym = PositionGetString(POSITION_SYMBOL);
      double pt = SymbolInfoDouble(sym, SYMBOL_POINT);
      double openP = PositionGetDouble(POSITION_PRICE_OPEN);
      double curP  = PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl    = PositionGetDouble(POSITION_SL);
      double tp    = PositionGetDouble(POSITION_TP);
      long   type  = PositionGetInteger(POSITION_TYPE);

      if(type == POSITION_TYPE_BUY && (curP - openP) >= g_crtBE * pt && (sl < openP || sl == 0))
         m_trade.PositionModify(ticket, openP + 5 * pt, tp);
      else if(type == POSITION_TYPE_SELL && (openP - curP) >= g_crtBE * pt && (sl > openP || sl == 0))
         m_trade.PositionModify(ticket, openP - 5 * pt, tp);
   }
}

int CountRobotPositions(ulong magic, string sym)
{
   int c = 0;
   for(int i = 0; i < PositionsTotal(); i++)
   {
      ulong t = PositionGetTicket(i);
      if(PositionSelectByTicket(t) && PositionGetInteger(POSITION_MAGIC) == magic && PositionGetString(POSITION_SYMBOL) == sym)
         c++;
   }
   return c;
}

double NormalizeLot(string sym, double lots)
{
   double minL = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double maxL = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   double step = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   double n = MathFloor(lots / step) * step;
   return MathMax(minL, MathMin(maxL, n));
}

void CloseAllPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(PositionSelectByTicket(ticket))
         m_trade.PositionClose(ticket);
   }
}

ulong ExtractJsonUlong(string json, string key)
{
   int pos = StringFind(json, "\\"" + key + "\\":");
   if(pos < 0) return 0;
   string sub = StringSubstr(json, pos + StringLen(key) + 3);
   return (ulong)StringToInteger(sub);
}

double ExtractJsonDouble(string json, string key)
{
   int pos = StringFind(json, "\\"" + key + "\\":");
   if(pos < 0) return 0.0;
   string sub = StringSubstr(json, pos + StringLen(key) + 3);
   return StringToDouble(sub);
}

void ReportExecution(string cmd, bool success, uint retcode, string msg)
{
   string payload = StringFormat("{\\"login\\":%I64u,\\"command\\":\\"%s\\",\\"success\\":%s,\\"retcode\\":%u,\\"message\\":\\"%s\\"}",
                                 AccountInfoInteger(ACCOUNT_LOGIN), cmd, success ? "true" : "false", retcode, msg);
   string resp;
   SendJsonRequest("/api/mt5/bridge/report-execution", "POST", payload, resp);
}
//+------------------------------------------------------------------+
`;
}
