//+------------------------------------------------------------------+
//| ForexLinPonte: liga o MT5 do Mac ao ForexLin por arquivos.        |
//| Le precos, conta e posicoes. Ordem: so a que voce clicou na       |
//| boleta, em conta DEMO ou na conta real liberada em CONTA_REAL,    |
//| uma vez cada e com menos de 5 segundos.                           |
//| Arquivos em MQL5/Files/forexlin. Nada sai para a internet.        |
//+------------------------------------------------------------------+
#property service
#property version "1.00"
#property description "Ponte do ForexLin no Mac: precos reais e boleta (conta demo e a conta real liberada)."

#define PASTA "forexlin\\"
#define IDADE_MAX 4
#define CONTA_REAL 0      // unica conta real em que a boleta envia ordem. 0 = nenhuma

string N(const double v) { return StringFormat("%.10g", v); }
string L(const long v)   { return IntegerToString(v); }
string Limpa(string s)   { StringReplace(s, "\t", " "); StringReplace(s, "\r", " "); StringReplace(s, "\n", " "); return s; }

bool Grava(const string id, const string txt)
  {
   int f = FileOpen(PASTA + "res\\" + id + ".tmp", FILE_WRITE | FILE_BIN);
   if(f == INVALID_HANDLE) return false;
   uchar b[]; int n = StringToCharArray(txt, b, 0, WHOLE_ARRAY, CP_UTF8) - 1;
   if(n > 0) FileWriteArray(f, b, 0, n);
   FileClose(f);
   return FileMove(PASTA + "res\\" + id + ".tmp", 0, PASTA + "res\\" + id + ".res", FILE_REWRITE);
  }

void Velas(const string id, const string s, const int minutos, const int qtd)
  {
   ENUM_TIMEFRAMES tf = minutos == 1 ? PERIOD_M1 : minutos == 5 ? PERIOD_M5 : minutos == 15 ? PERIOD_M15 : minutos == 30 ? PERIOD_M30 :
                        minutos == 60 ? PERIOD_H1 : minutos == 240 ? PERIOD_H4 : minutos == 1440 ? PERIOD_D1 : PERIOD_W1;
   MqlRates r[];
   int n = CopyRates(s, tf, 0, qtd, r);
   if(n <= 0) { Grava(id, "ERRO\t" + L(GetLastError())); return; }
   int f = FileOpen(PASTA + "res\\" + id + ".tmp", FILE_WRITE | FILE_BIN);
   if(f == INVALID_HANDLE) return;
   FileWriteArray(f, r, 0, n);
   FileClose(f);
   FileMove(PASTA + "res\\" + id + ".tmp", 0, PASTA + "res\\" + id + ".res", FILE_REWRITE);
  }

string Conta()
  {
   return "OK\n" + L(AccountInfoInteger(ACCOUNT_LOGIN)) + "\t" + Limpa(AccountInfoString(ACCOUNT_SERVER)) + "\t" + Limpa(AccountInfoString(ACCOUNT_COMPANY)) + "\t" +
          L(AccountInfoInteger(ACCOUNT_TRADE_MODE)) + "\t" + AccountInfoString(ACCOUNT_CURRENCY) + "\t" + N(AccountInfoDouble(ACCOUNT_BALANCE)) + "\t" +
          N(AccountInfoDouble(ACCOUNT_EQUITY)) + "\t" + N(AccountInfoDouble(ACCOUNT_MARGIN)) + "\t" + N(AccountInfoDouble(ACCOUNT_MARGIN_FREE)) + "\t" +
          N(AccountInfoDouble(ACCOUNT_PROFIT)) + "\t" + L(AccountInfoInteger(ACCOUNT_LEVERAGE)) + "\t" + N(AccountInfoDouble(ACCOUNT_MARGIN_SO_SO)) + "\t" +
          L(AccountInfoInteger(ACCOUNT_MARGIN_SO_MODE)) + "\t" + L(AccountInfoInteger(ACCOUNT_MARGIN_MODE));
  }

string Terminal()
  {
   bool pode = TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) && MQLInfoInteger(MQL_TRADE_ALLOWED) && AccountInfoInteger(ACCOUNT_TRADE_ALLOWED) && AccountInfoInteger(ACCOUNT_TRADE_EXPERT);
   return "OK\n" + L(TerminalInfoInteger(TERMINAL_CONNECTED)) + "\t" + L(pode ? 1 : 0) + "\t" + L(TerminalInfoInteger(TERMINAL_PING_LAST));
  }

string Info(const string s)
  {
   long dig;
   if(!SymbolInfoInteger(s, SYMBOL_DIGITS, dig)) return "ERRO\t" + L(GetLastError());
   return "OK\n" + s + "\t" + L(dig) + "\t" + N(SymbolInfoDouble(s, SYMBOL_POINT)) + "\t" + L(SymbolInfoInteger(s, SYMBOL_SPREAD)) + "\t" +
          N(SymbolInfoDouble(s, SYMBOL_TRADE_CONTRACT_SIZE)) + "\t" + SymbolInfoString(s, SYMBOL_CURRENCY_BASE) + "\t" + SymbolInfoString(s, SYMBOL_CURRENCY_PROFIT) + "\t" +
          N(SymbolInfoDouble(s, SYMBOL_TRADE_TICK_SIZE)) + "\t" + N(SymbolInfoDouble(s, SYMBOL_TRADE_TICK_VALUE)) + "\t" + N(SymbolInfoDouble(s, SYMBOL_TRADE_TICK_VALUE_LOSS)) + "\t" +
          N(SymbolInfoDouble(s, SYMBOL_VOLUME_MIN)) + "\t" + N(SymbolInfoDouble(s, SYMBOL_VOLUME_MAX)) + "\t" + N(SymbolInfoDouble(s, SYMBOL_VOLUME_STEP)) + "\t" +
          L(SymbolInfoInteger(s, SYMBOL_FILLING_MODE)) + "\t" + L(SymbolInfoInteger(s, SYMBOL_TRADE_STOPS_LEVEL)) + "\t" + L(SymbolInfoInteger(s, SYMBOL_TRADE_MODE));
  }

string Simbolos()
  {
   string o = "OK"; int n = SymbolsTotal(false);
   for(int i = 0; i < n; i++)
     {
      string s = SymbolName(i, false);
      o += "\n" + s + "\t" + L(SymbolInfoInteger(s, SYMBOL_VISIBLE)) + "\t" + SymbolInfoString(s, SYMBOL_CURRENCY_BASE) + "\t" + SymbolInfoString(s, SYMBOL_CURRENCY_PROFIT) + "\t" + L(SymbolInfoInteger(s, SYMBOL_TRADE_MODE));
     }
   return o;
  }

string Posicoes()
  {
   string o = "OK";
   for(int i = 0; i < PositionsTotal(); i++)
     {
      ulong t = PositionGetTicket(i); if(t == 0) continue;
      o += "\n" + L((long)t) + "\t" + L(PositionGetInteger(POSITION_IDENTIFIER)) + "\t" + PositionGetString(POSITION_SYMBOL) + "\t" + L(PositionGetInteger(POSITION_TYPE)) + "\t" +
           N(PositionGetDouble(POSITION_VOLUME)) + "\t" + N(PositionGetDouble(POSITION_PRICE_OPEN)) + "\t" + N(PositionGetDouble(POSITION_PRICE_CURRENT)) + "\t" +
           N(PositionGetDouble(POSITION_SL)) + "\t" + N(PositionGetDouble(POSITION_TP)) + "\t" + N(PositionGetDouble(POSITION_PROFIT)) + "\t" + N(PositionGetDouble(POSITION_SWAP)) + "\t" +
           L(PositionGetInteger(POSITION_TIME)) + "\t" + L(PositionGetInteger(POSITION_MAGIC)) + "\t" + Limpa(PositionGetString(POSITION_COMMENT));
     }
   return o;
  }

string Ordens()
  {
   string o = "OK";
   for(int i = 0; i < OrdersTotal(); i++)
     {
      ulong t = OrderGetTicket(i); if(t == 0) continue;
      o += "\n" + L((long)t) + "\t" + OrderGetString(ORDER_SYMBOL) + "\t" + L(OrderGetInteger(ORDER_TYPE)) + "\t" + N(OrderGetDouble(ORDER_VOLUME_CURRENT)) + "\t" +
           N(OrderGetDouble(ORDER_PRICE_OPEN)) + "\t" + N(OrderGetDouble(ORDER_SL)) + "\t" + N(OrderGetDouble(ORDER_TP));
     }
   return o;
  }

string Negocios(const long de, const long ate)
  {
   if(!HistorySelect((datetime)de, (datetime)ate)) return "ERRO\t" + L(GetLastError());
   string o = "OK";
   for(int i = 0; i < HistoryDealsTotal(); i++)
     {
      ulong t = HistoryDealGetTicket(i); if(t == 0) continue;
      o += "\n" + L((long)t) + "\t" + L(HistoryDealGetInteger(t, DEAL_TIME)) + "\t" + L(HistoryDealGetInteger(t, DEAL_TYPE)) + "\t" + L(HistoryDealGetInteger(t, DEAL_ENTRY)) + "\t" +
           L(HistoryDealGetInteger(t, DEAL_REASON)) + "\t" + L(HistoryDealGetInteger(t, DEAL_ORDER)) + "\t" + L(HistoryDealGetInteger(t, DEAL_POSITION_ID)) + "\t" +
           HistoryDealGetString(t, DEAL_SYMBOL) + "\t" + N(HistoryDealGetDouble(t, DEAL_VOLUME)) + "\t" + N(HistoryDealGetDouble(t, DEAL_PRICE)) + "\t" +
           N(HistoryDealGetDouble(t, DEAL_PROFIT)) + "\t" + N(HistoryDealGetDouble(t, DEAL_COMMISSION)) + "\t" + N(HistoryDealGetDouble(t, DEAL_SWAP)) + "\t" +
           N(HistoryDealGetDouble(t, DEAL_FEE)) + "\t" + Limpa(HistoryDealGetString(t, DEAL_COMMENT));
     }
   return o;
  }

string HistOrdens(const long de, const long ate)
  {
   if(!HistorySelect((datetime)de, (datetime)ate)) return "ERRO\t" + L(GetLastError());
   string o = "OK";
   for(int i = 0; i < HistoryOrdersTotal(); i++)
     {
      ulong t = HistoryOrderGetTicket(i);
      if(t != 0) o += "\n" + L((long)t) + "\t" + N(HistoryOrderGetDouble(t, ORDER_SL));
     }
   return o;
  }

// c: cmd, hora utc, login, action, symbol, volume, type, price, sl, tp, deviation, magic, type_filling, position, order
string Ordem(const string &c[], const bool envia)
  {
   if(ArraySize(c) != 15) return "ERRO\tpedido incompleto";
   bool demo = AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO;
   if(!demo && (CONTA_REAL == 0 || AccountInfoInteger(ACCOUNT_LOGIN) != CONTA_REAL)) return "ERRO\tconta real nao liberada";
   if(AccountInfoInteger(ACCOUNT_LOGIN) != StringToInteger(c[2])) return "ERRO\tconta mudou";
   long idade = (long)TimeGMT() - StringToInteger(c[1]);
   if(idade < -2 || idade > IDADE_MAX) return "ERRO\tpedido velho";
   MqlTradeRequest p; ZeroMemory(p);
   p.action = (ENUM_TRADE_REQUEST_ACTIONS)StringToInteger(c[3]); p.symbol = c[4]; p.volume = StringToDouble(c[5]); p.type = (ENUM_ORDER_TYPE)StringToInteger(c[6]);
   p.price = StringToDouble(c[7]); p.sl = StringToDouble(c[8]); p.tp = StringToDouble(c[9]); p.deviation = (ulong)StringToInteger(c[10]); p.magic = (ulong)StringToInteger(c[11]);
   p.type_filling = (ENUM_ORDER_TYPE_FILLING)StringToInteger(c[12]); p.position = (ulong)StringToInteger(c[13]); p.order = (ulong)StringToInteger(c[14]);
   p.type_time = ORDER_TIME_GTC; p.comment = "ForexLin";
   if(!demo && (p.action == TRADE_ACTION_DEAL || p.action == TRADE_ACTION_PENDING) && p.position == 0 && p.sl <= 0) return "ERRO\tconta real so com stop";
   if(!envia)
     {
      MqlTradeCheckResult k; ZeroMemory(k);
      bool ok = OrderCheck(p, k);
      return "OK\n" + L(k.retcode) + "\t" + N(k.margin) + "\t" + (ok ? "1" : "0") + "\t" + Limpa(k.comment);
     }
   MqlTradeResult r; ZeroMemory(r);
   bool ok = OrderSend(p, r);
   Print("ForexLinPonte: ordem da boleta, codigo ", r.retcode, ok ? "" : " (recusada)");
   return "OK\n" + L(r.retcode) + "\t" + N(r.price) + "\t" + N(r.volume) + "\t" + L((long)r.order) + "\t" + L((long)r.deal);
  }

void Atende(const string arq)
  {
   string id = StringSubstr(arq, 0, StringLen(arq) - 4), caminho = PASTA + "req\\" + arq;
   int f = FileOpen(caminho, FILE_READ | FILE_BIN);
   if(f == INVALID_HANDLE) return;
   uchar b[]; FileReadArray(f, b); FileClose(f);
   // apaga ANTES de atender: um pedido nunca roda duas vezes
   if(!FileDelete(caminho)) { Sleep(50); return; }
   string c[]; int n = StringSplit(CharArrayToString(b, 0, WHOLE_ARRAY, CP_UTF8), '|', c);
   if(n < 1) return;
   string k = c[0];
   if(k == "velas" && n == 4)         Velas(id, c[1], (int)StringToInteger(c[2]), (int)StringToInteger(c[3]));
   else if(k == "conta")              Grava(id, Conta());
   else if(k == "terminal")           Grava(id, Terminal());
   else if(k == "simbolos")           Grava(id, Simbolos());
   else if(k == "info" && n == 2)     Grava(id, Info(c[1]));
   else if(k == "mostra" && n == 2)   Grava(id, SymbolSelect(c[1], true) ? "OK" : "ERRO\t" + L(GetLastError()));
   else if(k == "preco" && n == 2)
     {
      MqlTick t;
      Grava(id, SymbolInfoTick(c[1], t) ? "OK\n" + L((long)t.time) + "\t" + N(t.bid) + "\t" + N(t.ask) : "ERRO\t" + L(GetLastError()));
     }
   else if(k == "posicoes")           Grava(id, Posicoes());
   else if(k == "ordens")             Grava(id, Ordens());
   else if(k == "negocios" && n == 3) Grava(id, Negocios(StringToInteger(c[1]), StringToInteger(c[2])));
   else if(k == "histordens" && n == 3) Grava(id, HistOrdens(StringToInteger(c[1]), StringToInteger(c[2])));
   else if(k == "confere")            Grava(id, Ordem(c, false));
   else if(k == "envia")              Grava(id, Ordem(c, true));
   else                               Grava(id, "ERRO\tcomando desconhecido");
  }

void OnStart()
  {
   FolderCreate("forexlin"); FolderCreate("forexlin\\req"); FolderCreate("forexlin\\res");
   FolderClean("forexlin\\req"); FolderClean("forexlin\\res");      // pedido que sobrou de antes nunca e atendido
   Print("ForexLinPonte ligada. Boleta em conta demo e na conta real liberada.");
   uint vivo = 0;
   while(!IsStopped())
     {
      if(vivo == 0 || GetTickCount() - vivo > 1000)
        {
         vivo = GetTickCount();
         int f = FileOpen(PASTA + "vivo.txt", FILE_WRITE | FILE_BIN);
         if(f != INVALID_HANDLE) { FileWriteLong(f, (long)TimeGMT()); FileClose(f); }
        }
      string arq; long h = FileFindFirst(PASTA + "req\\*.req", arq);
      if(h != INVALID_HANDLE)
        {
         string fila[]; int n = 0;
         do { ArrayResize(fila, n + 1); fila[n++] = arq; } while(FileFindNext(h, arq));
         FileFindClose(h);
         for(int i = 0; i < n && !IsStopped(); i++) Atende(fila[i]);
        }
      else Sleep(20);
     }
   FileDelete(PASTA + "vivo.txt");
  }
