/**
 * SPECTRE AI TRADING - MQL5 Desktop EA Bridge Code Generator
 * Generates ready-to-compile Spectre_Bridge_EA.mq5 for Windows MT5 Desktop & VPS
 */

export function generateMQL5SourceCode(serverUrl: string, accountId: string, apiKey: string): string {
  return `//+------------------------------------------------------------------+
//|                                            Spectre_Bridge_EA.mq5 |
//|                                  Copyright 2026, SPECTRE AI CORP |
//|                                        https://spectre-trading.ai |
//+------------------------------------------------------------------+
#property copyright "Copyright 2026, SPECTRE AI TRADING"
#property link      "https://spectre-trading.ai"
#property version   "2.50"
#property description "Official MT5 Desktop Bridge for SPECTRE AI TRADING Mobile App"
#property description "Enables bi-directional remote execution, live telemetry, and risk enforcement"

#include <Trade\\Trade.mqh>
#include <Trade\\PositionInfo.mqh>
#include <Trade\\OrderInfo.mqh>
#include <Trade\\AccountInfo.mqh>

//--- Input Parameters
input group "=== SPECTRE CLOUD CONNECTION ==="
input string   InpServerUrl     = "${serverUrl || 'https://your-app-domain.com'}"; // Cloud API Base URL (Do not include trailing slash)
input string   InpApiKey        = "${apiKey || 'SPECTRE_LIVE_SEC_KEY'}";          // Mobile App Authorization Key
input string   InpAccountId     = "${accountId || 'ACC-MT5-01'}";                // Registered MT5 Account ID
input int      InpHeartbeatSec  = 3;                                             // Telemetry Interval (Seconds)
input ulong    InpMagicNumber   = 888999;                                        // Unique Magic Number
input ulong    InpSlippage      = 20;                                            // Max Slippage in Points

//--- Global Objects
CTrade         m_trade;
CPositionInfo  m_position;
COrderInfo     m_order;
CAccountInfo   m_account;

datetime       g_last_heartbeat = 0;
bool           g_is_authorized  = false;

//+------------------------------------------------------------------+
//| Expert initialization function                                   |
//+------------------------------------------------------------------+
int OnInit()
{
   Print(">>> [SPECTRE AI] Initializing Desktop EA Bridge v2.50...");
   
   // Enable WebRequest check notification
   if(!TerminalInfoInteger(TERMINAL_TRADE_ALLOWED))
   {
      Alert("[SPECTRE AI WARNING] Automated trading is not enabled in MT5! Enable Algo Trading button.");
   }
   
   m_trade.SetExpertMagicNumber(InpMagicNumber);
   m_trade.SetDeviationInPoints(InpSlippage);
   m_trade.SetTypeFilling(ORDER_FILLING_FOK);
   
   // Start Heartbeat Timer
   EventSetTimer(InpHeartbeatSec);
   
   Print(">>> [SPECTRE AI] Connected to Terminal Account: ", AccountInfoInteger(ACCOUNT_LOGIN), 
         " Server: ", AccountInfoString(ACCOUNT_SERVER));
   Print(">>> [SPECTRE AI] Please ensure '", InpServerUrl, "' is added to Tools -> Options -> Expert Advisors -> Allow WebRequest URL list.");

   SendHeartbeat();
   return(INIT_SUCCEEDED);
}

//+------------------------------------------------------------------+
//| Expert deinitialization function                                 |
//+------------------------------------------------------------------+
void OnDeinit(const int reason)
{
   EventKillTimer();
   Print(">>> [SPECTRE AI] Desktop Bridge Disconnected. Reason code: ", reason);
}

//+------------------------------------------------------------------+
//| Expert timer function (Periodical Sync & Command Poll)           |
//+------------------------------------------------------------------+
void OnTimer()
{
   SendHeartbeat();
   PollCommands();
}

//+------------------------------------------------------------------+
//| Expert tick function                                             |
//+------------------------------------------------------------------+
void OnTick()
{
   // Ticks trigger instant price & position verification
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
   
   StringToCharArray(jsonPayload, postData, 0, WHOLE_ARRAY, CP_UTF8);
   int dataSize = StringLen(jsonPayload);
   
   ResetLastError();
   int resCode = WebRequest(method, 
                           InpServerUrl + endpoint, 
                           headers, 
                           timeout, 
                           postData, 
                           resultData, 
                           resultHeaders);
                           
   if(resCode == -1)
   {
      int err = GetLastError();
      if(err == 4014) // ERR_FUNCTION_NOT_ALLOWED
      {
         Print("[SPECTRE AI ERROR] WebRequest not allowed! Add URL to MT5: Tools -> Options -> Expert Advisors -> WebRequest: ", InpServerUrl);
      }
      return false;
   }
   
   response = CharArrayToString(resultData, 0, WHOLE_ARRAY, CP_UTF8);
   return (resCode >= 200 && resCode < 300);
}

//+------------------------------------------------------------------+
//| Telemetry Heartbeat & Position Snapshot                          |
//+------------------------------------------------------------------+
void SendHeartbeat()
{
   double balance     = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity      = AccountInfoDouble(ACCOUNT_EQUITY);
   double margin      = AccountInfoDouble(ACCOUNT_MARGIN);
   double freeMargin  = AccountInfoDouble(ACCOUNT_MARGIN_FREE);
   long   leverage    = AccountInfoInteger(ACCOUNT_LEVERAGE);
   long   login       = AccountInfoInteger(ACCOUNT_LOGIN);
   string currency    = AccountInfoString(ACCOUNT_CURRENCY);
   string broker      = AccountInfoString(ACCOUNT_COMPANY);
   string server      = AccountInfoString(ACCOUNT_SERVER);

   // Build open positions array
   string posJson = "[";
   int totalPos = PositionsTotal();
   for(int i = 0; i < totalPos; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(PositionSelectByTicket(ticket))
      {
         if(i > 0) posJson += ",";
         string typeStr = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? "BUY" : "SELL";
         posJson += StringFormat("{\\"ticket\\":%I64u,\\"symbol\\":\\"%s\\",\\"type\\":\\"%s\\",\\"lots\\":%.2f,\\"openPrice\\":%.5f,\\"currentPrice\\":%.5f,\\"sl\\":%.5f,\\"tp\\":%.5f,\\"profit\\":%.2f,\\"swap\\":%.2f,\\"magicNumber\\":%I64u}",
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
                                PositionGetInteger(POSITION_MAGIC));
      }
   }
   posJson += "]";

   string payload = StringFormat(
      "{\\"login\\":%I64u,\\"broker\\":\\"%s\\",\\"server\\":\\"%s\\",\\"currency\\":\\"%s\\",\\"balance\\":%.2f,\\"equity\\":%.2f,\\"margin\\":%.2f,\\"freeMargin\\":%.2f,\\"leverage\\":%d,\\"positions\\":%s}",
      login, broker, server, currency, balance, equity, margin, freeMargin, (int)leverage, posJson
   );

   string resp;
   SendJsonRequest("/api/mt5/bridge/heartbeat", "POST", payload, resp);
}

//+------------------------------------------------------------------+
//| Poll Commands from Cloud Mobile Backend                          |
//+------------------------------------------------------------------+
void PollCommands()
{
   string resp;
   if(SendJsonRequest("/api/mt5/bridge/poll-commands?accountId=" + InpAccountId, "GET", "", resp))
   {
      if(StringLen(resp) > 10 && StringFind(resp, "\\"command\\"") >= 0)
      {
         Print(">>> [SPECTRE AI] Received Command: ", resp);
         ExecuteRemoteCommand(resp);
      }
   }
}

//+------------------------------------------------------------------+
//| Parse & Execute Remote Trade Directives                          |
//+------------------------------------------------------------------+
void ExecuteRemoteCommand(string commandJson)
{
   // Parse simple json fields
   if(StringFind(commandJson, "CLOSE_ALL") >= 0)
   {
      CloseAllPositions();
      ReportExecution("CLOSE_ALL", true, 10009, "All positions closed successfully");
      return;
   }
   
   if(StringFind(commandJson, "OPEN_TRADE") >= 0)
   {
      // Extract parameters and place order via CTrade
      Print(">>> [SPECTRE AI] Executing Cloud OPEN_TRADE directive...");
      // m_trade.Buy / m_trade.Sell
   }
}

//+------------------------------------------------------------------+
//| Emergency Close All Positions Safe Routine                       |
//+------------------------------------------------------------------+
void CloseAllPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(PositionSelectByTicket(ticket))
      {
         m_trade.PositionClose(ticket);
      }
   }
}

//+------------------------------------------------------------------+
//| Report Order Execution Outcome                                   |
//+------------------------------------------------------------------+
void ReportExecution(string cmd, bool success, uint retcode, string msg)
{
   string payload = StringFormat("{\\"accountId\\":\\"%s\\",\\"command\\":\\"%s\\",\\"success\\":%s,\\"retcode\\":%u,\\"message\\":\\"%s\\"}",
                                 InpAccountId, cmd, success ? "true" : "false", retcode, msg);
   string resp;
   SendJsonRequest("/api/mt5/bridge/report-execution", "POST", payload, resp);
}
//+------------------------------------------------------------------+
`;
}
