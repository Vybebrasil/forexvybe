//+------------------------------------------------------------------+
//| ForexLin Zona de Toque: zonas, padrões, notícias e aberturas     |
//| Versao propria, inspirada no DonForex PerfectZones.              |
//| Só desenha e avisa: não envia ordens.                            |
//| Mesmo calculo de backend/camadas.py e backend/padroes.py.        |
//+------------------------------------------------------------------+
#property copyright "ForexLin"
#property version   "8.00"
#property indicator_chart_window
#property indicator_plots 0
#include <Canvas\Canvas.mqh>

input group "Zonas"
input int    InpBarras    = 1000;           // Barras analisadas em cada tempo
input int    InpPerto     = 2;              // Zonas do tempo do gráfico acima e abaixo do preço
input bool   InpH1        = true;           // Mostrar zonas do H1
input bool   InpH4        = true;           // Mostrar zonas do H4
input bool   InpD1        = true;           // Mostrar zonas do D1
input group "Sua operação"
input bool   InpOperacao  = true;           // Destacar posição aberta, stop e take
input bool   InpFoco      = true;           // Com posição aberta, esconder figuras, LTA/LTB e círculos
input bool   InpSetas     = false;          // Mostrar as setas dos trades antigos
input group "Desenho"
input bool   InpPainel    = true;           // Quadro explicativo
input bool   InpNomes     = true;           // Nome de cada zona no gráfico
input bool   InpPontos    = true;           // Círculos nos pontos de toque
input bool   InpLinhas    = true;           // LTA / LTB
input bool   InpDia       = true;           // Máxima, mínima de ontem e abertura de hoje
input bool   InpEspaco    = true;           // Abrir espaço a direita para os nomes
input bool   InpTema      = true;           // Cores do ForexLin no gráfico (volta ao normal ao tirar o indicador)
input bool   InpClaro     = true;           // Fundo branco, como nos gráficos do Al Brooks
input bool   InpPB        = true;           // Velas em preto e branco, como Al Brooks (branca subiu, preta caiu)
input int    InpPainelX   = 8;              // Quadro: distância da esquerda
input int    InpPainelY   = 84;             // Quadro: distância do topo
input color  InpCorRes    = C'235,87,87';   // Resistência
input color  InpCorSup    = C'39,174,96';   // Suporte
input color  InpCorDentro = C'242,153,74';  // Preço dentro da zona
input color  InpCorDia    = C'130,140,155'; // Niveis do dia
input color  InpCorLTA    = clrDarkOrange;  // LTA
input color  InpCorLTB    = clrMediumTurquoise; // LTB
input group "Padrões, notícias e aberturas"
input bool   InpPadroes   = true;           // Ombro-cabeça-ombro, topo e fundo duplo
input bool   InpCandles   = true;           // Martelo, estrela cadente, engolfo, estrelas
input bool   InpNoticias  = true;           // Notícias das moedas do par (calendário do MT5)
input bool   InpMedias    = true;           // Incluir notícias de impacto médio
input bool   InpAberturas = true;           // Tóquio, Londres, bolsa de NY e fixing
input color  InpCorPadrao = C'187,134,252'; // Cor das figuras
input color  InpCorAbre   = C'90,160,250';  // Cor das aberturas
input group "Avisos"
input int    InpAvisoMin  = 15;             // Avisar notícia forte quantos minutos antes (0 = não)
input bool   InpAlerta    = true;           // Janela de alerta nas zonas de H1, H4 e D1
input bool   InpSom       = true;           // Só som nas zonas do tempo do gráfico
input bool   InpPush      = false;          // Aviso no celular (exige MetaQuotes ID)

// Regra das zonas: as mesmas constantes de backend/camadas.py
#define ZT_VIRADA  3.0     // so conta virada em que o preco andou isto (x ATR) para o outro lado
#define ZT_LARGURA 0.75    // viradas ate esta distancia (x ATR) formam a mesma zona
#define ZT_FORTE   6.0     // reacao forte (x ATR)
#define ZT_ESPACO  2.0     // distancia minima entre zonas do mesmo tempo (x ATR)

// Regra dos padroes: as mesmas constantes de backend/padroes.py
#define PD_VIRADA  2.0
#define PD_IGUAL   0.5
#define PD_OMBRO   1.0
#define PD_CABECA  0.5
#define PD_CTX     10

struct ViradaPD { int i; double p; int t; int k; };
struct Figura { bool oco; int dir; int n; ViradaPD pts[5]; int i0; int i1; double stop; double alvo; int conf; int fim; string estado; int pa; double pv; double pm; };
struct Marco { datetime t; string txt; int peso; color cor; string dica; };    // peso: 3 notícia forte, 2 media, 1 abertura
struct Virada { int i; double preco; int tipo; double reacao; };
struct Ponto { double preco; datetime t; int z; };
struct Zona  { double de; double ate; int toques; int forca; double reacao; datetime t0; string tfs; bool maior; datetime avisada; int lado; };
struct Nome  { double preco; string txt; color cor; int y; bool tag; string dica; };
struct Op    { int dir; double vol; double preco; double sl; double tp; double lucro; datetime t; };

string   PRE = "BrooksZT_";
Zona     g_zonas[];
Ponto    g_pontos[];
Nome     g_fixos[];           // niveis do dia
datetime g_barra = 0;
double   g_preco = 0;
bool     g_falta = false;     // histórico de outro tempo ainda baixando
bool     g_shiftAntes = false;
double   g_shiftTam = 0;
double   g_atr = 0;           // ATR do tempo do gráfico
uint     g_ultimo = 0;
Marco    g_marcos[];
struct Resumo { string nome; string estado; int dir; };
Resumo   g_figs[];            // figuras que estao na tela, para o quadro
bool     g_min = false;       // quadro recolhido
long     g_tema[12];          // cores que o gráfico tinha antes
datetime g_avisoNot = 0;
Op       g_ops[];             // posições abertas neste ativo
string   g_opsId = "";        // muda quando abre, fecha, ou mexe no stop e no take
double   g_liq = 0;           // lote líquido (+ comprado, - vendido)
bool     g_setasAntes = true;
bool     g_mouseAntes = false;
int      g_bx[], g_by[];      // centro de cada bolinha de notícia (-1 = fora da tela)
datetime g_card = 0;          // horario da bolinha com o cartão aberto
uint     g_clique = 0;        // ultimo clique no topo do quadro
double   g_teto = 0, g_piso = 0;   // passou daqui, uma figura na tela falhou: redesenhar na hora

// Cores do gráfico: guarda as de antes e devolve quando o indicador sai
const ENUM_CHART_PROPERTY_INTEGER TEMA_ID[12] = {CHART_COLOR_BACKGROUND, CHART_COLOR_FOREGROUND, CHART_COLOR_GRID, CHART_COLOR_CHART_UP,
   CHART_COLOR_CHART_DOWN, CHART_COLOR_CANDLE_BULL, CHART_COLOR_CANDLE_BEAR, CHART_COLOR_CHART_LINE, CHART_COLOR_VOLUME,
   CHART_COLOR_BID, CHART_COLOR_ASK, CHART_SHOW_GRID};
const long TEMA_COR[12] = {C'12,13,16', C'165,170,180', C'28,30,35', C'46,170,125', C'214,82,82', C'46,170,125', C'214,82,82',
   C'165,170,180', C'58,66,78', C'120,130,145', C'90,98,110', 0};
const long TEMA_CLARO[12] = {C'255,255,255', C'70,76,84', C'238,239,240', C'23,121,90', C'192,58,49', C'23,121,90', C'192,58,49',
   C'70,76,84', C'190,195,201', C'110,118,128', C'170,176,184', 0};

bool Claro()      // fundo do gráfico claro?
  {
   int bg = (int)ChartGetInteger(0, CHART_COLOR_BACKGROUND);
   return((bg & 255) + ((bg >> 8) & 255) + ((bg >> 16) & 255) >= 384);
  }
color Legivel(const color c)      // no fundo branco, texto colorido escurece para dar leitura; branco puro fica (texto sobre faixa)
  {
   int v = (int)c, a = v & 255, g = (v >> 8) & 255, b = (v >> 16) & 255;
   double lum = 0.30 * a + 0.59 * g + 0.11 * b;
   if(c == clrWhite || lum <= 105 || !Claro()) return(c);
   double f = 105 / lum;
   return((color)((int)(a * f) | ((int)(g * f) << 8) | ((int)(b * f) << 16)));
  }

void Tema(const bool ligar)
  {
   if(!InpTema) return;
   for(int k = 0; k < 12; k++)
     {
      if(ligar) g_tema[k] = ChartGetInteger(0, TEMA_ID[k]);
      long cor = InpClaro ? TEMA_CLARO[k] : TEMA_COR[k];
      if(InpPB && k >= 3 && k <= 6)      // contorno, corpo de alta, corpo de baixa
         cor = InpClaro ? (k == 5 ? C'255,255,255' : C'30,33,38') : (k == 5 ? C'232,234,238' : k == 6 ? C'12,13,16' : C'180,186,196');
      ChartSetInteger(0, TEMA_ID[k], ligar ? cor : g_tema[k]);
     }
  }

int OnInit()
  {
   if(InpBarras < 100 || InpPerto < 1)
      return(INIT_PARAMETERS_INCORRECT);
   IndicatorSetString(INDICATOR_SHORTNAME, "ForexLin Zona de Toque");
   g_shiftAntes = (bool)ChartGetInteger(0, CHART_SHIFT);
   g_shiftTam = ChartGetDouble(0, CHART_SHIFT_SIZE);
   if(InpEspaco && InpNomes)
     {
      ChartSetInteger(0, CHART_SHIFT, true);
      ChartSetDouble(0, CHART_SHIFT_SIZE, 22);
     }
   Tema(true);
   g_setasAntes = (bool)ChartGetInteger(0, CHART_SHOW_TRADE_HISTORY);
   if(!InpSetas) ChartSetInteger(0, CHART_SHOW_TRADE_HISTORY, false);
   LerOps();
   g_min = GlobalVariableCheck("BrooksZT_min") && GlobalVariableGet("BrooksZT_min") > 0;
   EventSetTimer(1);
   g_mouseAntes = (bool)ChartGetInteger(0, CHART_EVENT_MOUSE_MOVE);
   ChartSetInteger(0, CHART_EVENT_MOUSE_MOVE, true);
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   ChartSetInteger(0, CHART_EVENT_MOUSE_MOVE, g_mouseAntes);
   Tema(false);
   g_tela.Destroy();
   if(!InpSetas) ChartSetInteger(0, CHART_SHOW_TRADE_HISTORY, g_setasAntes);
   ObjectsDeleteAll(0, PRE);
   if(InpEspaco && InpNomes)
     {
      ChartSetDouble(0, CHART_SHIFT_SIZE, g_shiftTam);
      ChartSetInteger(0, CHART_SHIFT, g_shiftAntes);
     }
   ChartRedraw();
  }

// ------------------------------------------------------------------ sua operação (só leitura)
bool Foco() { return(InpOperacao && InpFoco && ArraySize(g_ops) > 0); }

// Guarda as posições deste ativo. Devolve true se algo mudou além do lucro.
bool LerOps()
  {
   string id = "";
   int n = 0;
   g_liq = 0;
   ArrayResize(g_ops, 0, 8);
   for(int k = 0; k < PositionsTotal(); k++)
     {
      ulong tk = PositionGetTicket(k);
      if(tk == 0 || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      ArrayResize(g_ops, n + 1, 8);
      g_ops[n].dir = PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY ? 1 : -1;
      g_ops[n].vol = PositionGetDouble(POSITION_VOLUME);
      g_ops[n].preco = PositionGetDouble(POSITION_PRICE_OPEN);
      g_ops[n].sl = PositionGetDouble(POSITION_SL);
      g_ops[n].tp = PositionGetDouble(POSITION_TP);
      g_ops[n].lucro = PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
      g_ops[n].t = (datetime)PositionGetInteger(POSITION_TIME);
      g_liq += g_ops[n].vol * g_ops[n].dir;
      id += (string)tk + "/" + DoubleToString(g_ops[n].vol, 2) + "/" + P(g_ops[n].sl) + "/" + P(g_ops[n].tp) + ";";
      n++;
     }
   bool mudou = id != g_opsId;
   g_opsId = id;
   return(mudou);
  }

// Dinheiro por pip para um lote, na moeda da conta
double ValorPip(const double vol)
  {
   double ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   return(ts > 0 ? Pip() / ts * SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE) * vol : 0);
  }

string Din(const double v)
  {
   string m = AccountInfoString(ACCOUNT_CURRENCY), t = DoubleToString(MathAbs(v), 2);
   StringReplace(t, ".", ",");
   m = m == "EUR" ? ShortToString((ushort)0x20AC) : m == "USD" ? "US$" : m == "BRL" ? "R$" : m;
   return((v < 0 ? "-" : "+") + m + " " + t);
  }

// Sem stop: até onde o preço precisa ir contra você para zerar a conta, e para a corretora fechar antes disso
void Limites(double &zera, double &corretora)
  {
   double pip = ValorPip(MathAbs(g_liq)), eq = AccountInfoDouble(ACCOUNT_EQUITY), so = AccountInfoDouble(ACCOUNT_MARGIN_SO_SO);
   double piso = AccountInfoInteger(ACCOUNT_MARGIN_SO_MODE) == ACCOUNT_STOPOUT_MODE_PERCENT ? AccountInfoDouble(ACCOUNT_MARGIN) * so / 100 : so;
   zera = pip > 0 ? eq / pip : 0;
   corretora = pip > 0 ? MathMax(0, eq - piso) / pip : 0;
  }

void NovaEtiqueta(Nome &v[], const double preco, const string txt, const color cor, const string dica)
  {
   int n = ArraySize(v);
   ArrayResize(v, n + 1, 16);
   v[n].preco = preco; v[n].txt = txt; v[n].cor = cor; v[n].tag = true; v[n].dica = dica; v[n].y = 0;
  }

void Retangulo(const string nome, const datetime t1, const double p1, const datetime t2, const double p2, const color cor, const string dica)
  {
   if(ObjectFind(0, nome) < 0) ObjectCreate(0, nome, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
   ObjectMove(0, nome, 0, t1, p1);
   ObjectMove(0, nome, 1, t2, p2);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, cor);
   ObjectSetInteger(0, nome, OBJPROP_FILL, true);
   ObjectSetInteger(0, nome, OBJPROP_BACK, true);
   Comum(nome, dica);
  }

void LinhaOp(const string nome, const datetime t1, const double p, const datetime t2, const color cor, const ENUM_LINE_STYLE est, const string dica)
  {
   if(ObjectFind(0, nome) < 0) Traco(nome, t1, p, t2, p, cor, est == STYLE_SOLID ? 2 : 1, est, dica);
   ObjectMove(0, nome, 0, t1, p);
   ObjectMove(0, nome, 1, t2, p);
  }

// Entrada, stop e take de cada posição. As etiquetas vao para a margem direita junto com os outros nomes.
void DesenharOps(const double preco, Nome &tags[])
  {
   int n = InpOperacao ? ArraySize(g_ops) : 0;
   datetime agora = iTime(_Symbol, _Period, 0), fim = agora + (datetime)(PeriodSeconds() * 300);
   bool nativas = (bool)ChartGetInteger(0, CHART_SHOW_TRADE_LEVELS);      // a linha do MT5 já aparece e é a que se arrasta
   color azul = C'74,132,204', verde = C'30,132,96', verm = C'190,54,50';
   for(int i = 0; i < n; i++)
     {
      Op o = g_ops[i];
      string id = PRE + "op_" + (string)i + "_", lado = o.dir > 0 ? "compra" : "venda", lote = DoubleToString(o.vol, 2);
      datetime t = iTime(_Symbol, _Period, MathMax(0, iBarShift(_Symbol, _Period, o.t)));
      double pips = (preco - o.preco) * o.dir / Pip();
      color cor = o.lucro >= 0 ? verde : verm;
      Retangulo(id + "agora", t, o.preco, agora + (datetime)PeriodSeconds(), preco, Mistura(cor, 0.45), "Da sua entrada até o preço de agora: " + Din(o.lucro));
      string d1 = "Sua " + lado + " de " + lote + " aberta em " + P(o.preco);
      LinhaOp(id + "entrada", t, o.preco, fim, azul, STYLE_SOLID, d1);
      NovaEtiqueta(tags, o.preco, (o.dir > 0 ? "Comprei " : "Vendi ") + lote + "  " + P(o.preco) + "   " + Din(o.lucro), azul, d1);
      if(o.sl > 0)
        {
         double v = (o.sl - o.preco) * o.dir / Pip() * ValorPip(o.vol);
         string d = "Se o preço bater aqui, o stop fecha com " + Din(v);
         if(nativas) ObjectDelete(0, id + "sl"); else LinhaOp(id + "sl", t, o.sl, fim, verm, STYLE_SOLID, d);
         NovaEtiqueta(tags, o.sl, "Stop  " + P(o.sl) + "   " + Din(v), verm, d);
        }
      if(o.tp > 0)
        {
         double v = (o.tp - o.preco) * o.dir / Pip() * ValorPip(o.vol);
         string d = "Se o preço bater aqui, o take fecha com " + Din(v);
         if(nativas) ObjectDelete(0, id + "tp"); else LinhaOp(id + "tp", t, o.tp, fim, verde, STYLE_SOLID, d);
         NovaEtiqueta(tags, o.tp, "Take  " + P(o.tp) + "   " + Din(v), verde, d);
        }
     }
   bool sem = false;
   for(int i = 0; i < n; i++) if(g_ops[i].sl == 0) sem = true;
   double zera = 0, corr = 0;
   if(sem) Limites(zera, corr);
   string fc = PRE + "op_corretora";
   if(sem && zera > 0 && corr < 200)
     {
      double pc = preco - (g_liq > 0 ? 1 : -1) * corr * Pip();
      string d = "Sem stop, a corretora fecha sua posição perto daqui, com quase toda a conta perdida. Valor aproximado.";
      LinhaOp(fc, agora, pc, fim, verm, STYLE_DASH, d);
      NovaEtiqueta(tags, pc, "Sem stop: corretora fecha aqui  " + P(pc), verm, d);
     }
   else ObjectDelete(0, fc);
  }

string NomeTF(const ENUM_TIMEFRAMES tf) { return(StringSubstr(EnumToString(tf), 7)); }
string P(const double v) { return(DoubleToString(v, _Digits)); }
double Pip() { return((_Digits == 3 || _Digits == 5) ? 10 * _Point : _Point); }
string Dist(const double v) { return(DoubleToString(v / Pip(), 1) + ((_Digits == 3 || _Digits == 5) ? " pips" : " pts")); }

color Mistura(const color c, const double f)     // cor suave sobre o fundo do gráfico
  {
   int a = (int)c, b = (int)ChartGetInteger(0, CHART_COLOR_BACKGROUND), out = 0;
   for(int s = 0; s <= 16; s += 8)
     {
      int x = (a >> s) & 255, y = (b >> s) & 255;
      out |= ((int)MathRound(y + (x - y) * f) & 255) << s;
     }
   return((color)out);
  }

void Comum(const string nome, const string dica)
  {
   ObjectSetInteger(0, nome, OBJPROP_SELECTABLE, false);
   ObjectSetInteger(0, nome, OBJPROP_HIDDEN, true);
   ObjectSetString(0, nome, OBJPROP_TOOLTIP, dica);
  }

void Rotulo(const string nome, const int x, const int y, const string txt, const color cor,
            const int tam = 9, const ENUM_ANCHOR_POINT anc = ANCHOR_LEFT_UPPER, const string fonte = "Consolas")
  {
   if(ObjectFind(0, nome) < 0) ObjectCreate(0, nome, OBJ_LABEL, 0, 0, 0);
   ObjectSetInteger(0, nome, OBJPROP_CORNER, CORNER_LEFT_UPPER);
   ObjectSetInteger(0, nome, OBJPROP_ANCHOR, anc);
   ObjectSetInteger(0, nome, OBJPROP_XDISTANCE, x);
   ObjectSetInteger(0, nome, OBJPROP_YDISTANCE, y);
   ObjectSetString(0, nome, OBJPROP_TEXT, txt);
   ObjectSetString(0, nome, OBJPROP_FONT, fonte);
   ObjectSetInteger(0, nome, OBJPROP_FONTSIZE, tam);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, Legivel(cor));
   Comum(nome, "\n");
  }

void Juntar(Virada &v[], const int i, const double preco, const int tipo)
  {
   int n = ArraySize(v);
   ArrayResize(v, n + 1, 128);
   v[n].i = i; v[n].preco = preco; v[n].tipo = tipo; v[n].reacao = 0;
  }

// Topos (1) e fundos (-1) principais: só depois que o preço andou ZT_VIRADA x ATR para o outro lado
void Viradas(const MqlRates &r[], const double &A[], const int s, const int e, Virada &sai[])
  {
   Virada v[];
   int d = 0, hi = s, lo = s;
   double ph = r[s].high, pl = r[s].low;
   for(int k = s + 1; k <= e; k++)
     {
      double h = r[k].high, l = r[k].low;
      if(d >= 0 && h > ph) { hi = k; ph = h; if(d != 0) continue; }
      if(d <= 0 && l < pl) { lo = k; pl = l; if(d != 0) continue; }
      double lim = ZT_VIRADA * A[k];
      if(d >= 0 && hi < k && ph - l >= lim)
        {
         Juntar(v, hi, ph, 1);
         d = -1; lo = hi + 1; pl = r[lo].low;
         for(int j = lo + 1; j <= k; j++) if(r[j].low < pl) { pl = r[j].low; lo = j; }
        }
      else if(d <= 0 && lo < k && h - pl >= lim)
        {
         Juntar(v, lo, pl, -1);
         d = 1; hi = lo + 1; ph = r[hi].high;
         for(int j = hi + 1; j <= k; j++) if(r[j].high > ph) { ph = r[j].high; hi = j; }
        }
     }
   int n = ArraySize(v);
   ArrayResize(sai, MathMax(0, n - 1));       // a 1a virada depende de onde a janela comeca: fora
   for(int x = 1; x < n; x++)
     {
      double q = x + 1 < n ? v[x + 1].preco : (d == 1 ? ph : pl);
      sai[x - 1] = v[x];
      sai[x - 1].reacao = A[v[x].i] > 0 ? MathAbs(q - v[x].preco) / A[v[x].i] : 0;
     }
  }

// s = -1: LTA pelos fundos; s = 1: LTB pelos topos. Sem linha de pe, mostra a ultima rompida, pontilhada.
void Linha(const Virada &sw[], const int s, const MqlRates &r[], const double atr, const int e)
  {
   Virada pts[];
   int tot = 0, m = 0;
   for(int k = 0; k < ArraySize(sw); k++) if(sw[k].tipo == s) tot++;
   for(int k = 0, c = 0; k < ArraySize(sw); k++)
      if(sw[k].tipo == s && ++c > tot - 8) { ArrayResize(pts, m + 1, 8); pts[m++] = sw[k]; }
   int bT[2] = {0, 0}, bI[2] = {-1, -1}, bJ[2] = {-1, -1};      // 0 = de pe, 1 = rompida
   double bP[2] = {0, 0}, bM[2] = {0, 0};
   for(int x = 0; x < m; x++)
      for(int y = x + 1; y < m; y++)
        {
         int i = pts[x].i, j = pts[y].i, furo = -1;
         double p = pts[x].preco, inc = (pts[y].preco - p) / (j - i);
         if(inc * s >= 0) continue;
         for(int k = i; k <= e && furo < 0; k++)
            if((r[k].close - p - inc * (k - i)) * s > 0.1 * atr) furo = k;
         if(furo >= 0 && (furo <= j || e - furo > 150)) continue;
         int ate = furo < 0 ? e : furo, t = 0, w = furo < 0 ? 0 : 1;
         for(int k = x; k < m; k++)
            if(pts[k].i <= ate && MathAbs(pts[k].preco - p - inc * (pts[k].i - i)) <= 0.3 * atr) t++;
         if(t > bT[w] || (t == bT[w] && (j > bJ[w] || (j == bJ[w] && i > bI[w]))))
           { bT[w] = t; bJ[w] = j; bI[w] = i; bP[w] = p; bM[w] = inc; }
        }
   int w = bI[0] >= 0 ? 0 : 1;
   if(bI[w] < 0 || Foco()) return;
   string id = (s == -1 ? "LTA" : "LTB"), nome = PRE + id;
   string txt = id + " " + NomeTF(_Period) + ", " + (string)bT[w] + " toques" + (w == 1 ? ", rompida" : "");
   color cor = s == -1 ? InpCorLTA : InpCorLTB;
   if(w == 1) cor = Mistura(cor, 0.6);
   double fim = bP[w] + bM[w] * (e - bI[w]);
   ObjectCreate(0, nome, OBJ_TREND, 0, r[bI[w]].time, bP[w], r[e].time, fim);
   ObjectSetInteger(0, nome, OBJPROP_RAY_RIGHT, true);
   ObjectSetInteger(0, nome, OBJPROP_STYLE, w == 1 ? STYLE_DOT : STYLE_SOLID);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, cor);
   Comum(nome, txt + ": linha de tendência de " + (s == -1 ? "alta, pelos fundos" : "baixa, pelos topos"));
   int g = ArraySize(g_fixos);
   ArrayResize(g_fixos, g + 1, 8);
   g_fixos[g].preco = fim; g_fixos[g].txt = txt; g_fixos[g].cor = cor;
  }

// Zonas de um tempo gráfico, na mesma ordem do Python. Devolve false se o histórico ainda não chegou.
bool Calcular(const ENUM_TIMEFRAMES tf, const int porLado, Zona &saida[], Ponto &pontos[])
  {
   ArrayResize(saida, 0);
   ArrayResize(pontos, 0);
   MqlRates r[];
   ArraySetAsSeries(r, false);
   int tot = CopyRates(_Symbol, tf, 1, InpBarras + 200, r);      // posição 1 = só barras fechadas
   if(tot < 61) return(false);
   double A[];
   ArrayResize(A, tot);
   A[0] = r[0].high - r[0].low;
   for(int i = 1; i < tot; i++)
     {
      double pc = r[i - 1].close;
      double tr = MathMax(r[i].high - r[i].low, MathMax(MathAbs(r[i].high - pc), MathAbs(r[i].low - pc)));
      A[i] = A[i - 1] + (tr - A[i - 1]) / 14.0;
     }
   int e = tot - 1;
   double atr = A[e], preco = r[e].close;
   if(atr <= 0) return(false);
   bool doGrafico = (tf == _Period);
   if(doGrafico) g_atr = atr;

   Virada sw[];
   Viradas(r, A, MathMax(0, e - InpBarras + 1), e, sw);
   int m = ArraySize(sw);
   if(doGrafico && InpLinhas) { Linha(sw, -1, r, atr, e); Linha(sw, 1, r, atr, e); }
   if(doGrafico) DesenharPadroes(r, A, MathMax(0, e - InpBarras + 1), e);
   int ord[];                                                    // viradas por preço
   ArrayResize(ord, m);
   for(int a = 0; a < m; a++)
     {
      int b = a - 1;
      while(b >= 0 && sw[ord[b]].preco > sw[a].preco) { ord[b + 1] = ord[b]; b--; }
      ord[b + 1] = a;
     }

   Zona zs[];
   int ini[], fim[], ult[], q = 0;
   for(int a = 0; a < m;)
     {
      int b = a;
      while(b + 1 < m && sw[ord[b + 1]].preco - sw[ord[a]].preco <= ZT_LARGURA * atr) b++;
      double de = sw[ord[a]].preco, ate = sw[ord[b]].preco, reacao = 0;
      if(ate - de < 0.25 * atr)
        {
         double meio = (de + ate) / 2;
         de = meio - 0.125 * atr;
         ate = meio + 0.125 * atr;
        }
      bool meu[];
      ArrayResize(meu, m + 1);
      ArrayInitialize(meu, false);
      int prim = m, t = b - a + 1, cruzou = 0, iU = 0;
      for(int k = a; k <= b; k++)
        {
         meu[ord[k]] = true;
         prim = MathMin(prim, ord[k]);
         iU = MathMax(iU, sw[ord[k]].i);
         reacao = MathMax(reacao, sw[ord[k]].reacao);
        }
      for(int n = prim; n < m; n++)                              // vezes em que o preço atravessou a zona sem virar nela
        {
         if(meu[n] || meu[n + 1]) continue;
         double x = sw[n].preco, y = n + 1 < m ? sw[n + 1].preco : preco;
         if(MathMin(x, y) < de && MathMax(x, y) > ate) cruzou++;
        }
      int forca = 1 + MathMin(2, t - 1) + (reacao >= ZT_FORTE ? 1 : 0) - (cruzou > t ? 1 : 0);
      if(forca >= 2)
        {
         ArrayResize(zs, q + 1, 64); ArrayResize(ini, q + 1, 64); ArrayResize(fim, q + 1, 64); ArrayResize(ult, q + 1, 64);
         zs[q].de = de; zs[q].ate = ate; zs[q].toques = t; zs[q].forca = forca; zs[q].reacao = reacao;
         zs[q].t0 = r[sw[prim].i].time; zs[q].tfs = NomeTF(tf); zs[q].maior = !doGrafico; zs[q].avisada = 0; zs[q].lado = 0;
         ini[q] = a; fim[q] = b; ult[q] = iU;
         q++;
        }
      a = b + 1;
     }
   // da mais forte para a mais fraca: só fica a que esta longe das ja escolhidas
   bool fica[], visto[];
   ArrayResize(fica, q); ArrayResize(visto, q);
   ArrayInitialize(fica, false); ArrayInitialize(visto, false);
   for(int v = 0; v < q; v++)
     {
      int f = -1;
      for(int k = 0; k < q; k++)
        {
         if(visto[k]) continue;
         if(f < 0 || zs[k].forca > zs[f].forca
            || (zs[k].forca == zs[f].forca && (zs[k].toques > zs[f].toques
            || (zs[k].toques == zs[f].toques && ult[k] > ult[f])))) f = k;
        }
      visto[f] = true;
      bool livre = true;
      for(int k = 0; k < q && livre; k++)
         if(fica[k]) livre = zs[f].de - zs[k].ate >= ZT_ESPACO * atr || zs[k].de - zs[f].ate >= ZT_ESPACO * atr;
      fica[f] = livre;
     }
   // mais próximas: acima, dentro, abaixo
   int esc[], c = 0, ne = 0;
   ArrayResize(esc, q);
   for(int k = 0; k < q && c < porLado; k++) if(fica[k] && zs[k].de > preco) { esc[ne++] = k; c++; }
   for(int k = 0; k < q; k++) if(fica[k] && zs[k].de <= preco && zs[k].ate >= preco) esc[ne++] = k;
   c = 0;
   for(int k = q - 1; k >= 0 && c < porLado; k--) if(fica[k] && zs[k].ate < preco) { esc[ne++] = k; c++; }
   ArrayResize(saida, ne);
   for(int x = 0; x < ne; x++)
     {
      saida[x] = zs[esc[x]];
      if(doGrafico)
         for(int k = ini[esc[x]]; k <= fim[esc[x]]; k++)
           {
            int h = ArraySize(pontos);
            ArrayResize(pontos, h + 1, 64);
            pontos[h].preco = sw[ord[k]].preco; pontos[h].t = r[sw[ord[k]].i].time; pontos[h].z = x;
           }
     }
   return(true);
  }

//+------------------------------------------------------------------+
//| Padrões de reversão                                              |
//+------------------------------------------------------------------+
void ViradasPD(const MqlRates &r[], const double &A[], const int ini, const int e, ViradaPD &v[])
  {
   int d = 0, hi = ini, lo = ini, n = 0;
   ArrayResize(v, 0);
   for(int k = ini + 1; k <= e; k++)
     {
      double h = r[k].high, l = r[k].low, lim = PD_VIRADA * A[k];
      if(d >= 0 && h > r[hi].high) { hi = k; if(d != 0) continue; }
      if(d <= 0 && l < r[lo].low) { lo = k; if(d != 0) continue; }
      if(d >= 0 && hi < k && r[hi].high - l >= lim)
        {
         ArrayResize(v, n + 1, 128);
         v[n].i = hi; v[n].p = r[hi].high; v[n].t = 1; v[n].k = k; n++;
         d = -1; lo = hi + 1;
         for(int j = lo + 1; j <= k; j++) if(r[j].low < r[lo].low) lo = j;
        }
      else if(d <= 0 && lo < k && h - r[lo].low >= lim)
        {
         ArrayResize(v, n + 1, 128);
         v[n].i = lo; v[n].p = r[lo].low; v[n].t = -1; v[n].k = k; n++;
         d = 1; hi = lo + 1;
         for(int j = hi + 1; j <= k; j++) if(r[j].high > r[hi].high) hi = j;
        }
     }
  }

double Pescoco(const Figura &f, const int k) { return(f.pv + f.pm * (k - f.pa)); }

void Figuras(const MqlRates &r[], const double &A[], const int ini, const int e, Figura &out[])
  {
   ViradaPD pv[];
   ViradasPD(r, A, ini, e, pv);
   ArrayResize(out, 0);
   for(int n = 3; n < ArraySize(pv); n++)
     {
      int i = pv[n].i, s = pv[n].t, topo = n;
      double p = pv[n].p, a = A[i];
      if(a <= 0) continue;
      Figura f;
      if(MathAbs(p - pv[n - 2].p) <= PD_IGUAL * a && (pv[n - 1].p - pv[n - 3].p) * s > 0)
        {
         f.oco = false; f.n = 3;
         if((pv[n - 2].p - p) * s > 0) topo = n - 2;
         f.pa = pv[n - 1].i; f.pv = pv[n - 1].p; f.pm = 0;
        }
      else if(n >= 5 && MathMin((pv[n - 2].p - pv[n - 4].p) * s, (pv[n - 2].p - p) * s) >= PD_CABECA * a
              && MathAbs(pv[n - 4].p - p) <= PD_OMBRO * a && MathAbs(pv[n - 3].p - pv[n - 1].p) <= PD_OMBRO * a
              && MathMin(pv[n - 3].p * s, pv[n - 1].p * s) - pv[n - 5].p * s > 0)
        {
         f.oco = true; f.n = 5; topo = n - 2;
         f.pa = pv[n - 3].i; f.pv = pv[n - 3].p;
         f.pm = (pv[n - 1].p - pv[n - 3].p) / (pv[n - 1].i - pv[n - 3].i);
        }
      else continue;
      for(int x = 0; x < f.n; x++) f.pts[x] = pv[n - f.n + 1 + x];
      f.dir = -s; f.i0 = f.pts[0].i; f.i1 = i; f.conf = -1; f.fim = -1; f.alvo = 0;
      f.stop = f.oco ? p : pv[topo].p;
      f.estado = "formando";
      double alt = (pv[topo].p - Pescoco(f, pv[topo].i)) * s;
      int lim = i + MathMax(20, i - f.i0);
      for(int k = pv[n].k; k <= MathMin(e, lim); k++)
        {
         if((r[k].close - f.stop) * s > 0) { f.estado = "anulada"; break; }
         if((Pescoco(f, k) - r[k].close) * s > 0) { f.estado = "confirmado"; f.conf = k; f.alvo = Pescoco(f, k) - s * alt; break; }
        }
      if(f.estado == "formando" && e > lim) f.estado = "anulada";
      if(f.estado == "anulada") continue;
      if(f.conf >= 0)
         for(int k = f.conf + 1; k <= e; k++)
           {
            double contra = s == 1 ? r[k].high : r[k].low, favor = s == 1 ? r[k].low : r[k].high;
            if((contra - f.stop) * s > 0) { f.estado = "falhou"; f.fim = k; break; }
            if((f.alvo - favor) * s >= 0) { f.estado = "chegou no alvo"; f.fim = k; break; }
           }
      int q = ArraySize(out);
      ArrayResize(out, q + 1, 32);
      out[q] = f;
     }
  }

void Traco(const string nome, const datetime t1, const double p1, const datetime t2, const double p2, const color cor,
           const int larg, const ENUM_LINE_STYLE est, const string dica)
  {
   ObjectCreate(0, nome, OBJ_TREND, 0, t1, p1, t2, p2);
   ObjectSetInteger(0, nome, OBJPROP_RAY_RIGHT, false);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, cor);
   ObjectSetInteger(0, nome, OBJPROP_WIDTH, larg);
   ObjectSetInteger(0, nome, OBJPROP_STYLE, est);
   Comum(nome, dica);
  }

void Texto(const string nome, const datetime t, const double p, const string txt, const color cor, const bool embaixo, const string dica)
  {
   ObjectCreate(0, nome, OBJ_TEXT, 0, t, p);
   ObjectSetString(0, nome, OBJPROP_TEXT, txt);
   ObjectSetString(0, nome, OBJPROP_FONT, "Segoe UI Semibold");
   ObjectSetInteger(0, nome, OBJPROP_FONTSIZE, 8);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, Legivel(cor));
   ObjectSetInteger(0, nome, OBJPROP_ANCHOR, embaixo ? ANCHOR_UPPER : ANCHOR_LOWER);
   Comum(nome, dica);
  }

string NomeCandle(const MqlRates &r[], const double &A[], const int j, const int d, double &ext)
  {
   double a = A[j], o = r[j].open, c = r[j].close, h = r[j].high, l = r[j].low;
   if(a <= 0 || h <= l) return("");
   ext = d == 1 ? l : h;
   for(int x = j - PD_CTX + 1; x < j; x++) ext = d == 1 ? MathMin(ext, r[x].low) : MathMax(ext, r[x].high);
   bool e0 = (d == 1 ? r[j].low : r[j].high) == ext, e1 = (d == 1 ? r[j - 1].low : r[j - 1].high) == ext,
        e2 = (d == 1 ? r[j - 2].low : r[j - 2].high) == ext;
   double corpo = (c - o) * d, c1 = (r[j - 1].close - r[j - 1].open) * d, c2 = (r[j - 2].close - r[j - 2].open) * d;
   double pav = d == 1 ? MathMin(o, c) - l : h - MathMax(o, c);
   if(c2 <= -0.6 * a && MathAbs(c1) <= -0.3 * c2 && corpo > 0 && (c - (r[j - 2].open + r[j - 2].close) / 2) * d >= 0 && (e0 || e1 || e2))
      return(d == 1 ? "Estrela da manhã" : "Estrela da noite");
   if(c1 < 0 && corpo >= 0.6 * a && corpo > -c1 && (c - r[j - 1].open) * d >= 0 && (o - r[j - 1].close) * d <= 0.05 * a && (e0 || e1))
      return(d == 1 ? "Engolfo de alta" : "Engolfo de baixa");
   if(h - l >= 0.8 * a && pav >= 0.6 * (h - l) && pav >= 2 * MathAbs(corpo) && e0)
      return(d == 1 ? "Martelo" : "Estrela cadente");
   return("");
  }

void DesenharPadroes(const MqlRates &r[], const double &A[], const int ini, const int e)
  {
   ArrayResize(g_figs, 0);
   g_teto = 0; g_piso = 0;
   if(Foco()) return;
   if(InpPadroes)
     {
      double altaViva = iHigh(_Symbol, _Period, 0), baixaViva = iLow(_Symbol, _Period, 0);
      Figura fs[];
      Figuras(r, A, ini, e, fs);
      int usadas[], q = 0;
      for(int x = ArraySize(fs) - 1; x >= 0 && q < 3; x--)
        {
         int u = fs[x].fim >= 0 ? fs[x].fim : fs[x].conf >= 0 ? fs[x].conf : fs[x].i1;
         if(e - u > 150) continue;
         bool repete = false;
         for(int y = 0; y < q && !repete; y++)
            repete = fs[usadas[y]].oco == fs[x].oco && fs[usadas[y]].dir == fs[x].dir && fs[x].i1 >= fs[usadas[y]].i0;
         if(repete) continue;
         ArrayResize(usadas, q + 1, 4);
         usadas[q] = x;
         Figura f = fs[x];
         if(f.estado == "formando" || f.estado == "confirmado")
           {
            double lim = f.stop;
            if(f.dir == -1 ? altaViva > lim : (baixaViva > 0 && baixaViva < lim)) f.estado = "falhou";
            else if(f.dir == -1) g_teto = g_teto == 0 ? lim : MathMin(g_teto, lim);
            else g_piso = MathMax(g_piso, lim);
           }
         bool topos = f.dir == -1;
         string nome = f.oco ? (topos ? "Ombro-cabeça-ombro" : "OCO invertido") : (topos ? "Topo duplo" : "Fundo duplo");
         string id = PRE + "pd_" + (string)q + "_", txt = nome + ": " + f.estado;
         color cor = f.estado == "falhou" ? Mistura((color)ChartGetInteger(0, CHART_COLOR_FOREGROUND), 0.55) : InpCorPadrao;
         string dica = txt + (f.conf >= 0 ? ". Alvo da figura " + P(f.alvo) + ", falha além de " + P(f.stop)
                                          : ". Só vale se fechar além do pescoço em " + P(Pescoco(f, e)));
         int ext = 0;
         for(int k = 0; k < f.n; k++)
           {
            if(k > 0) Traco(id + "l" + (string)k, r[f.pts[k - 1].i].time, f.pts[k - 1].p, r[f.pts[k].i].time, f.pts[k].p, cor, 2, STYLE_SOLID, dica);
            if((f.pts[k].p - f.pts[ext].p) * f.dir < 0) ext = k;
           }
         int b = f.conf >= 0 ? f.conf : e;
         Traco(id + "pescoco", r[f.pts[1].i].time, f.pts[1].p, r[b].time, Pescoco(f, b), cor, 1, STYLE_DASH, "Pescoço: o padrão só vale se fechar além daqui");
         if(f.estado == "confirmado")
            Traco(id + "alvo", r[f.conf].time, f.alvo, r[e].time + (datetime)(PeriodSeconds() * 10), f.alvo, cor, 1, STYLE_DOT, "Alvo da figura " + P(f.alvo));
         Texto(id + "nome", r[f.pts[ext].i].time, f.pts[ext].p - f.dir * 0.6 * A[e], txt, cor, !topos, dica);
         int g = ArraySize(g_figs);
         ArrayResize(g_figs, g + 1);
         g_figs[g].nome = nome; g_figs[g].estado = f.estado; g_figs[g].dir = f.dir;
         q++;
        }
     }
   int usado[2] = {INT_MAX / 2, INT_MAX / 2}, longe = (int)MathCeil(110.0 / (1 << (int)ChartGetInteger(0, CHART_SCALE)));
   if(InpCandles)
      for(int j = e, q = 0; j > MathMax(ini + PD_CTX, e - 150) && q < 5; j--)
         for(int d = 1; d >= -1; d -= 2)
           {
            double ext = 0;
            string nome = NomeCandle(r, A, j, d, ext);
            if(nome == "" || usado[d == 1 ? 1 : 0] - j < longe) continue;      // um nome por região, para não escrever um em cima do outro
            usado[d == 1 ? 1 : 0] = j;
            Texto(PRE + "cd_" + (string)q, r[j].time, ext - d * 0.15 * A[e], nome, d == 1 ? InpCorSup : InpCorRes, d == 1,
                  nome + ": possível virada para " + (d == 1 ? "alta" : "baixa") + ". Sozinho não deu lucro no histórico");
            q++;
            break;
           }
  }

//+------------------------------------------------------------------+
//| Notícias (calendário do proprio MT5) e aberturas de mercado      |
//+------------------------------------------------------------------+
void NovoMarco(const datetime t, const string txt, const int peso, const color cor, const string dica)
  {
   for(int k = 0; k < ArraySize(g_marcos); k++)
      if(g_marcos[k].t == t)                          // mesmo horario: uma linha só, com o nome do mais forte
        {
         g_marcos[k].dica += "\n" + dica;
         if(peso > g_marcos[k].peso) { g_marcos[k].txt = txt; g_marcos[k].peso = peso; g_marcos[k].cor = cor; }
         return;
        }
   int g = ArraySize(g_marcos);
   ArrayResize(g_marcos, g + 1, 32);
   g_marcos[g].t = t; g_marcos[g].txt = txt; g_marcos[g].peso = peso; g_marcos[g].cor = cor; g_marcos[g].dica = dica;
  }

// Domingo numero n do mes (n = 0: o último)
datetime Domingo(const int ano, const int mes, const int n)
  {
   MqlDateTime x;
   if(n > 0)
     {
      datetime d = StringToTime(StringFormat("%04d.%02d.01", ano, mes));
      TimeToStruct(d, x);
      return(d + ((7 - x.day_of_week) % 7 + 7 * (n - 1)) * 86400);
     }
   datetime f = StringToTime(StringFormat("%04d.%02d.31", ano, mes));     // marco e outubro tem 31 dias
   TimeToStruct(f, x);
   return(f - x.day_of_week * 86400);
  }

void Aberturas(const datetime de, const datetime ate)
  {
   int dif = (int)MathRound((double)(TimeTradeServer() - TimeGMT()) / 1800.0) * 1800;      // servidor - GMT
   string nomes[4] = {"Abre Tóquio", "Abre Londres", "Abre bolsa de NY", "Fixing de Londres"};
   for(datetime dia = (de - dif) - (de - dif) % 86400; dia <= ate - dif; dia += 86400)
     {
      MqlDateTime x;
      TimeToStruct(dia, x);
      if(x.day_of_week == 0 || x.day_of_week == 6) continue;
      bool veraoUS = dia >= Domingo(x.year, 3, 2) && dia < Domingo(x.year, 11, 1);
      bool veraoUK = dia >= Domingo(x.year, 3, 0) && dia < Domingo(x.year, 10, 0);
      int min[4];
      min[0] = 0; min[1] = veraoUK ? 420 : 480; min[2] = veraoUS ? 810 : 870; min[3] = veraoUK ? 900 : 960;
      for(int k = 0; k < 4; k++)
        {
         datetime t = dia + min[k] * 60 + dif;
         if(t >= de && t <= ate) NovoMarco(t, nomes[k], 1, InpCorAbre, nomes[k] + "\t" + (k == 0 ? "Começa a sessão da Ásia" : k == 1 ? "Começa a sessão da Europa" :
                                                   k == 2 ? "Abrem as ações nos EUA" : "Bancos fecham o preço de referência do dia"));
        }
     }
  }

void Noticias(const datetime de, const datetime ate)
  {
   string moedas[2];
   moedas[0] = SymbolInfoString(_Symbol, SYMBOL_CURRENCY_BASE);
   moedas[1] = SymbolInfoString(_Symbol, SYMBOL_CURRENCY_PROFIT);
   for(int m = 0; m < 2; m++)
     {
      MqlCalendarValue v[];
      if((m == 1 && moedas[1] == moedas[0]) || CalendarValueHistory(v, de, ate, NULL, moedas[m]) <= 0) continue;
      for(int k = 0; k < ArraySize(v); k++)
        {
         MqlCalendarEvent ev;
         if(!CalendarEventById(v[k].event_id, ev) || ev.time_mode != CALENDAR_TIMEMODE_DATETIME) continue;
         bool forte = ev.importance == CALENDAR_IMPORTANCE_HIGH;
         if(!forte && !(InpMedias && ev.importance == CALENDAR_IMPORTANCE_MODERATE)) continue;
         string dica = moedas[m] + " " + ev.name + "\t" + (forte ? "Impacto forte" : "Impacto médio");
         if(v[k].HasActualValue()) dica += ", saiu " + DoubleToString(v[k].GetActualValue(), (int)ev.digits);
         if(v[k].HasForecastValue()) dica += ", esperado " + DoubleToString(v[k].GetForecastValue(), (int)ev.digits);
         if(v[k].HasPreviousValue()) dica += ", anterior " + DoubleToString(v[k].GetPreviousValue(), (int)ev.digits);
         NovoMarco(v[k].time, moedas[m] + " " + ev.name, forte ? 3 : 2, forte ? InpCorRes : InpCorDentro, dica);
        }
     }
  }

// Diferença do seu relógio para o do MT5 (a corretora usa outro fuso)
int Fuso() { return((int)MathRound((double)(TimeLocal() - TimeTradeServer()) / 1800.0) * 1800); }
string Aqui(const datetime t) { return(Fuso() == 0 ? "" : " (" + TimeToString(t + Fuso(), TIME_MINUTES) + " aqui)"); }

// Linha e nome aparecem ou somem juntos. Com posição aberta: o que é forte, o que saiu ha pouco e o que vem.
bool MostraMarco(const Marco &m)
  {
   if(!Foco() || m.peso == 3) return(true);
   long falta = (long)(m.t - TimeTradeServer());
   return(falta > -1800 && (m.peso == 1 || falta < 3600));
  }

void Marcos()
  {
   ArrayResize(g_marcos, 0);
   if(PeriodSeconds(_Period) > 3600) return;
   datetime agora = TimeTradeServer();
   if(InpNoticias) Noticias(agora - 86400, agora + 43200);
   if(InpAberturas) Aberturas(agora - 86400, agora + 43200);
   for(int a = 1; a < ArraySize(g_marcos); a++)
     {
      Marco x = g_marcos[a];
      int b = a - 1;
      while(b >= 0 && g_marcos[b].t > x.t) { g_marcos[b + 1] = g_marcos[b]; b--; }
      g_marcos[b + 1] = x;
     }
   for(int k = 0; k < ArraySize(g_marcos); k++)
     {
      if(g_marcos[k].peso < 3 || !MostraMarco(g_marcos[k])) continue;      // linha só no que é forte; o resto fica na bolinha
      string n = PRE + "marco_" + (string)k;
      ObjectCreate(0, n, OBJ_VLINE, 0, g_marcos[k].t, 0);
      ObjectSetInteger(0, n, OBJPROP_COLOR, Mistura(g_marcos[k].cor, g_marcos[k].peso == 3 ? 0.8 : 0.45));
      ObjectSetInteger(0, n, OBJPROP_STYLE, STYLE_DOT);
      ObjectSetInteger(0, n, OBJPROP_BACK, true);
      string dica = g_marcos[k].dica;
      StringReplace(dica, "\t", ": ");
      Comum(n, TimeToString(g_marcos[k].t, TIME_MINUTES) + Aqui(g_marcos[k].t) + " " + dica);
     }
  }

// Bolinhas no rodape: raio = notícia, letra = abertura de mercado. O cartão abre ao passar o mouse.
color CorBolinha(const int peso) { return(peso == 3 ? C'190,54,50' : peso == 2 ? C'184,116,16' : C'45,102,168'); }

void NomesMarcos()
  {
   ObjectsDeleteAll(0, PRE + "nmarco_");
   int larg = (int)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS), alt = (int)ChartGetInteger(0, CHART_HEIGHT_IN_PIXELS, 0), tot = ArraySize(g_marcos);
   ArrayResize(g_bx, tot);
   ArrayResize(g_by, tot);
   for(int k = 0; k < tot; k++)
     {
      int x = 0, y = 0;
      g_bx[k] = -1; g_by[k] = -1;
      if(!ChartTimePriceToXY(0, 0, g_marcos[k].t, ChartGetDouble(0, CHART_PRICE_MIN), x, y) || x < 0 || x > larg) continue;
      int yb = alt - 15;
      for(int j = 0; j < k; j++) if(g_bx[j] >= 0 && MathAbs(g_bx[j] - x) < 24 && MathAbs(g_by[j] - yb) < 22) { yb -= 25; j = -1; }
      g_bx[k] = x; g_by[k] = yb;
      string n = PRE + "nmarco_" + (string)k, letra = ShortToString((ushort)0x26A1);
      if(g_marcos[k].peso == 1)
         letra = StringFind(g_marcos[k].txt, "NY") >= 0 ? "N" : StringFind(g_marcos[k].txt, "Fixing") >= 0 ? "F" : StringFind(g_marcos[k].txt, "Londres") >= 0 ? "L" : "T";
      Rotulo(n, x, yb, ShortToString((ushort)108), CorBolinha(g_marcos[k].peso), 20, ANCHOR_CENTER, "Wingdings");
      Rotulo(n + "s", x, yb, letra, clrWhite, 8, ANCHOR_CENTER, g_marcos[k].peso == 1 ? "Segoe UI Semibold" : "Segoe UI Symbol");
     }
  }

void FecharCartao() { ObjectsDeleteAll(0, PRE + "zcard_"); ObjectDelete(0, PRE + "zlinha"); }

// Cartão de uma bolinha: hora, quanto falta e o que sai
void AbrirCartao(const int k)
  {
   FecharCartao();
   if(k < 0 || k >= ArraySize(g_marcos) || g_bx[k] < 0) return;
   bool claro = Claro();
   color fundo = claro ? clrWhite : C'20,22,26', borda = claro ? C'197,201,205' : C'59,66,72', forte = claro ? C'27,31,34' : C'232,234,238', fraco = claro ? C'88,97,106' : C'160,168,174';
   long seg = (long)(g_marcos[k].t - TimeTradeServer());
   int min = (int)(MathAbs(seg) / 60);
   string q = min >= 60 ? StringFormat("%dh%02d", min / 60, min % 60) : (string)min + " min";
   string tit = TimeToString(g_marcos[k].t, TIME_MINUTES) + Aqui(g_marcos[k].t) + "   " + (min < 1 ? "agora" : (seg > 0 ? "em " : "há ") + q);
   string itens[], txt[];
   int ni = StringSplit(g_marcos[k].dica, '\n', itens), n = 1;
   bool neg[];
   ArrayResize(txt, 1); ArrayResize(neg, 1);
   txt[0] = tit; neg[0] = true;
   for(int i = 0; i < MathMin(ni, 4); i++)
     {
      string pt[];
      int np = StringSplit(itens[i], '\t', pt);
      for(int j = 0; j < np; j++)
        {
         ArrayResize(txt, n + 1); ArrayResize(neg, n + 1);
         txt[n] = StringLen(pt[j]) > 62 ? StringSubstr(pt[j], 0, 61) + "..." : pt[j];
         neg[n++] = j == 0;
        }
     }
   if(ni > 4) { ArrayResize(txt, n + 1); ArrayResize(neg, n + 1); txt[n] = "e mais " + (string)(ni - 4); neg[n++] = false; }
   uint lw = 0, lh = 0, w = 0;
   for(int i = 0; i < n; i++)
     {
      TextSetFont(neg[i] ? "Segoe UI Semibold" : "Segoe UI", -90);
      TextGetSize(txt[i], lw, lh);
      w = MathMax(w, lw);
     }
   int passo = (int)lh + 4, L = (int)w + 30, H = n * passo + 18, larg = (int)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS);
   int x0 = MathMax(4, MathMin(larg - L - 4, g_bx[k] - L / 2)), y0 = MathMax(4, g_by[k] - 18 - H);
   // linha em pe ligando a bolinha ao candle
   ObjectCreate(0, PRE + "zlinha", OBJ_VLINE, 0, g_marcos[k].t, 0);
   ObjectSetInteger(0, PRE + "zlinha", OBJPROP_COLOR, CorBolinha(g_marcos[k].peso));
   ObjectSetInteger(0, PRE + "zlinha", OBJPROP_STYLE, STYLE_DOT);
   ObjectSetInteger(0, PRE + "zlinha", OBJPROP_BACK, true);
   Comum(PRE + "zlinha", "\n");
   for(int i = 0; i < 2; i++)      // caixa e a tira colorida da esquerda
     {
      string c = PRE + "zcard_" + (string)i;
      ObjectCreate(0, c, OBJ_RECTANGLE_LABEL, 0, 0, 0);
      ObjectSetInteger(0, c, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, c, OBJPROP_XDISTANCE, x0);
      ObjectSetInteger(0, c, OBJPROP_YDISTANCE, y0);
      ObjectSetInteger(0, c, OBJPROP_XSIZE, i == 0 ? L : 4);
      ObjectSetInteger(0, c, OBJPROP_YSIZE, H);
      ObjectSetInteger(0, c, OBJPROP_BGCOLOR, i == 0 ? fundo : CorBolinha(g_marcos[k].peso));
      ObjectSetInteger(0, c, OBJPROP_BORDER_TYPE, BORDER_FLAT);
      ObjectSetInteger(0, c, OBJPROP_COLOR, i == 0 ? borda : CorBolinha(g_marcos[k].peso));
      Comum(c, "\n");
     }
   for(int i = 0; i < n; i++)
      Rotulo(PRE + "zcard_t" + (string)i, x0 + 16, y0 + 9 + i * passo, txt[i], neg[i] ? forte : fraco, 9, ANCHOR_LEFT_UPPER, neg[i] ? "Segoe UI Semibold" : "Segoe UI");
  }

int MarcoDe(const datetime t)
  {
   for(int k = 0; k < ArraySize(g_marcos); k++) if(g_marcos[k].t == t) return(k);
   return(-1);
  }

void Mouse(const int x, const int y)
  {
   int perto = -1;
   for(int k = 0; k < ArraySize(g_bx) && k < ArraySize(g_marcos); k++)
      if(g_bx[k] >= 0 && MathAbs(g_bx[k] - x) <= 13 && MathAbs(g_by[k] - y) <= 13) perto = k;
   datetime t = perto < 0 ? 0 : g_marcos[perto].t;
   if(t == g_card) return;
   g_card = t;
   if(perto < 0) FecharCartao(); else AbrirCartao(perto);
   ChartRedraw();
  }

void AvisarNoticia()
  {
   if(InpAvisoMin <= 0) return;
   datetime agora = TimeTradeServer();
   for(int k = 0; k < ArraySize(g_marcos); k++)
     {
      if(g_marcos[k].peso < 3 || g_marcos[k].t <= agora || g_marcos[k].t - agora > InpAvisoMin * 60 || g_marcos[k].t <= g_avisoNot) continue;
      g_avisoNot = g_marcos[k].t;
      string msg = _Symbol + ": notícia forte em " + (string)(int)((g_marcos[k].t - agora + 59) / 60) + " min: " + g_marcos[k].txt;
      Alert(msg);
      if(InpPush && !SendNotification(msg)) Print("Push não enviado: confira o MetaQuotes ID nas opções.");
      return;
     }
  }

void NivelDia(const string id, const string txt, const double preco, const datetime desde)
  {
   string nome = PRE + "dia_" + id;
   ObjectCreate(0, nome, OBJ_TREND, 0, desde, preco, TimeCurrent(), preco);
   ObjectSetInteger(0, nome, OBJPROP_RAY_RIGHT, true);
   ObjectSetInteger(0, nome, OBJPROP_STYLE, STYLE_DOT);
   ObjectSetInteger(0, nome, OBJPROP_COLOR, InpCorDia);
   ObjectSetInteger(0, nome, OBJPROP_BACK, true);
   Comum(nome, txt + " " + P(preco));
   int g = ArraySize(g_fixos);
   ArrayResize(g_fixos, g + 1, 8);
   g_fixos[g].preco = preco; g_fixos[g].txt = txt + " " + P(preco); g_fixos[g].cor = InpCorDia;
  }

void Circulos(const Ponto &pts[], const int z)     // guarda os círculos da zona que ficou no gráfico
  {
   for(int k = 0; k < ArraySize(pts); k++)
      if(pts[k].z == z)
        {
         int h = ArraySize(g_pontos);
         ArrayResize(g_pontos, h + 1, 64);
         g_pontos[h] = pts[k];
        }
  }

void Recalcular()
  {
   Zona antes[];
   ArrayResize(antes, ArraySize(g_zonas));
   for(int i = 0; i < ArraySize(g_zonas); i++) antes[i] = g_zonas[i];
   Zona doGraf[];
   Ponto pts[], nada[];
   ObjectsDeleteAll(0, PRE);
   ArrayResize(g_zonas, 0); ArrayResize(g_pontos, 0); ArrayResize(g_fixos, 0);
   g_falta = false;

   if(!Calcular(_Period, InpPerto, doGraf, pts)) { g_falta = true; return; }
   // do maior tempo para o menor: zona menor que cai em cima de uma maior vira confluencia ("H1+M15")
   ENUM_TIMEFRAMES tfs[4];
   tfs[0] = PERIOD_D1; tfs[1] = PERIOD_H4; tfs[2] = PERIOD_H1; tfs[3] = _Period;
   bool usa[4];
   usa[0] = InpD1; usa[1] = InpH4; usa[2] = InpH1; usa[3] = true;
   for(int t = 0; t < 4; t++)
     {
      if(!usa[t] || (t < 3 && PeriodSeconds(tfs[t]) <= PeriodSeconds(_Period))) continue;
      Zona zs[];
      if(t == 3)
        {
         ArrayResize(zs, ArraySize(doGraf));
         for(int i = 0; i < ArraySize(doGraf); i++) zs[i] = doGraf[i];
        }
      else if(!Calcular(tfs[t], 1, zs, nada)) { g_falta = true; continue; }
      for(int i = 0; i < ArraySize(zs); i++)
        {
         int junto = -1;
         for(int k = 0; k < ArraySize(g_zonas) && junto < 0; k++)
            if(zs[i].de <= g_zonas[k].ate && zs[i].ate >= g_zonas[k].de && StringFind(g_zonas[k].tfs, zs[i].tfs) < 0) junto = k;
         if(junto >= 0)
           {
            g_zonas[junto].tfs += "+" + zs[i].tfs;
            g_zonas[junto].forca = MathMin(5, g_zonas[junto].forca + 1);
            if(t == 3) Circulos(pts, i);
            continue;
           }
         bool colada = false;
         for(int k = 0; k < ArraySize(g_zonas) && !colada; k++)
            colada = zs[i].de - g_zonas[k].ate < g_atr && g_zonas[k].de - zs[i].ate < g_atr;
         if(colada) continue;
         int g = ArraySize(g_zonas);
         ArrayResize(g_zonas, g + 1, 16);
         g_zonas[g] = zs[i];
         if(t == 3) Circulos(pts, i);
         else g_zonas[g].forca = MathMin(5, zs[i].forca + 1);     // tempo maior pesa mais
         for(int k = 0; k < ArraySize(antes); k++)
            if(MathAbs(antes[k].de - zs[i].de) < _Point) g_zonas[g].avisada = antes[k].avisada;
        }
     }
   if(InpDia && PeriodSeconds(_Period) < PeriodSeconds(PERIOD_D1))
     {
      MqlRates d[];
      ArraySetAsSeries(d, true);
      if(CopyRates(_Symbol, PERIOD_D1, 0, 2, d) == 2)
        {
         NivelDia("max", "Máx. de ontem", d[1].high, d[1].time);
         NivelDia("min", "Mín. de ontem", d[1].low, d[1].time);
         NivelDia("abre", "Abertura de hoje", d[0].open, d[0].time);
        }
      else g_falta = true;
     }
   Marcos();
   if(InpPontos && !Foco())
      for(int i = 0; i < ArraySize(g_pontos); i++)
        {
         string n = PRE + "ponto_" + (string)i;
         ObjectCreate(0, n, OBJ_TEXT, 0, g_pontos[i].t, g_pontos[i].preco);
         ObjectSetString(0, n, OBJPROP_FONT, "Wingdings");
         ObjectSetString(0, n, OBJPROP_TEXT, ShortToString(164));
         ObjectSetInteger(0, n, OBJPROP_FONTSIZE, 12);
         ObjectSetInteger(0, n, OBJPROP_ANCHOR, ANCHOR_CENTER);
         ObjectSetInteger(0, n, OBJPROP_COLOR, (color)ChartGetInteger(0, CHART_COLOR_FOREGROUND));
         Comum(n, "Virada grande em " + P(g_pontos[i].preco));
        }
   // da mais perto para a mais longe de cima para baixo
   for(int a = 1; a < ArraySize(g_zonas); a++)
     {
      Zona x = g_zonas[a];
      int b = a - 1;
      while(b >= 0 && g_zonas[b].de < x.de) { g_zonas[b + 1] = g_zonas[b]; b--; }
      g_zonas[b + 1] = x;
     }
  }

int Lado(const Zona &z, const double p) { return(z.de > p ? 1 : z.ate < p ? -1 : 0); }
string Tipo(const int lado) { return(lado > 0 ? "Resistência" : lado < 0 ? "Suporte" : "Preço dentro"); }
color  Cor(const int lado) { return(lado > 0 ? InpCorRes : lado < 0 ? InpCorSup : InpCorDentro); }

void DesenharZonas(const double preco)
  {
   datetime fim = iTime(_Symbol, _Period, 0) + (datetime)(PeriodSeconds() * 300);
   for(int i = 0; i < ArraySize(g_zonas); i++)
     {
      g_zonas[i].lado = Lado(g_zonas[i], preco);
      color cor = Cor(g_zonas[i].lado);
      string n = PRE + "zona_" + (string)i;
      if(ObjectFind(0, n) < 0) ObjectCreate(0, n, OBJ_RECTANGLE, 0, g_zonas[i].t0, g_zonas[i].ate, fim, g_zonas[i].de);
      ObjectSetInteger(0, n, OBJPROP_COLOR, Mistura(cor, 0.08 + 0.07 * g_zonas[i].forca));
      ObjectSetInteger(0, n, OBJPROP_FILL, true);
      ObjectSetInteger(0, n, OBJPROP_BACK, true);
      Comum(n, Tipo(g_zonas[i].lado) + " do " + g_zonas[i].tfs + ": " + P(g_zonas[i].de) + " a " + P(g_zonas[i].ate)
            + ", força " + (string)g_zonas[i].forca + " de 5, "
            + (string)g_zonas[i].toques + " virada(s) grande(s), maior reação de " + DoubleToString(g_zonas[i].reacao, 1) + " ATR");
     }
  }

// Nomes na margem direita, empurrados para não ficarem um em cima do outro
void DesenharNomes()
  {
   NomesMarcos();
   ObjectsDeleteAll(0, PRE + "nome_");
   Nome v[], tags[];
   DesenharOps(g_preco > 0 ? g_preco : SymbolInfoDouble(_Symbol, SYMBOL_BID), tags);
   int nz = InpNomes ? ArraySize(g_zonas) : 0, nf = InpNomes ? ArraySize(g_fixos) : 0, nt = ArraySize(tags), q = 0;
   int larg = (int)ChartGetInteger(0, CHART_WIDTH_IN_PIXELS), alt = (int)ChartGetInteger(0, CHART_HEIGHT_IN_PIXELS, 0);
   ArrayResize(v, nz + nf + nt);
   for(int i = 0; i < nz + nf + nt; i++)
     {
      Nome x;
      if(i < nz)
        {
         x.preco = (g_zonas[i].de + g_zonas[i].ate) / 2;
         x.txt = Tipo(g_zonas[i].lado) + " " + g_zonas[i].tfs + ", força " + (string)g_zonas[i].forca + " de 5";
         x.cor = Cor(g_zonas[i].lado);
        }
      else if(i < nz + nf) x = g_fixos[i - nz];
      else x = tags[i - nz - nf];
      if(i < nz + nf) { x.tag = false; x.dica = "\n"; }
      int px = 0, py = 0;
      if(!ChartTimePriceToXY(0, 0, iTime(_Symbol, _Period, 0), x.preco, px, py)) continue;
      if(x.tag) py = MathMax(12, MathMin(alt - 12, py));      // a operação nunca some: fora da tela, encosta na borda
      if(py < 0 || py > alt) continue;
      x.y = py;
      int b = q - 1;
      while(b >= 0 && v[b].y > x.y) { v[b + 1] = v[b]; b--; }
      v[b + 1] = x;
      q++;
     }
   // as etiquetas da operação ficam no lugar exato; os outros nomes e que se afastam
   for(int i = 1; i < q; i++) { int h = v[i].tag || v[i - 1].tag ? 22 : 20; if(v[i].y < v[i - 1].y + h && !v[i].tag) v[i].y = v[i - 1].y + h; else if(v[i].tag && v[i - 1].tag && v[i].y < v[i - 1].y + 21) v[i].y = v[i - 1].y + 21; }
   for(int i = q - 2; i >= 0; i--) { int h = v[i].tag || v[i + 1].tag ? 22 : 20; if(v[i].y > v[i + 1].y - h) v[i].y = v[i + 1].y - h; }
   TextSetFont("Segoe UI Semibold", -90);
   for(int i = 0; i < q; i++)
     {
      string n = PRE + "nome_" + (string)i;
      bool tag = v[i].tag;
      TextSetFont("Segoe UI Semibold", tag ? -90 : -80);
      uint w = 0, h = 0;
      TextGetSize(v[i].txt, w, h);
      int lg = (int)w + (tag ? 18 : 12), al = tag ? 21 : 18;
      ObjectCreate(0, n, OBJ_EDIT, 0, 0, 0);
      ObjectSetInteger(0, n, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, n, OBJPROP_XDISTANCE, larg - lg - 4);
      ObjectSetInteger(0, n, OBJPROP_YDISTANCE, v[i].y - al / 2);
      ObjectSetInteger(0, n, OBJPROP_XSIZE, lg);
      ObjectSetInteger(0, n, OBJPROP_YSIZE, al);
      ObjectSetInteger(0, n, OBJPROP_READONLY, true);
      ObjectSetInteger(0, n, OBJPROP_ALIGN, ALIGN_CENTER);
      ObjectSetString(0, n, OBJPROP_TEXT, v[i].txt);
      ObjectSetString(0, n, OBJPROP_FONT, "Segoe UI Semibold");
      ObjectSetInteger(0, n, OBJPROP_FONTSIZE, tag ? 9 : 8);
      ObjectSetInteger(0, n, OBJPROP_COLOR, tag ? clrWhite : Legivel(v[i].cor));
      ObjectSetInteger(0, n, OBJPROP_BGCOLOR, tag ? v[i].cor : Mistura(v[i].cor, 0.13));
      ObjectSetInteger(0, n, OBJPROP_BORDER_COLOR, tag ? v[i].cor : Mistura(v[i].cor, 0.13));
      Comum(n, v[i].dica);
     }
  }

// O quadro e desenhado inteiro numa imagem so (cantos redondos e texto suave). Cel, Faixa, Forca e Risco anotam; PintarPainel desenha.
#define PN_L 312     // largura do quadro
#define PN_H 21      // altura de uma linha
struct Passo { int tipo; int x; int y; int w; int h; string txt; color cor; int tam; bool direita; bool forte; };      // 0 texto, 1 faixa, 2 força, 3 linha fina, 4 etiqueta do tempo
Passo    g_passos[];
CCanvas  g_tela;
int      g_telaH = 0;

void Anotar(const int tipo, const int x, const int y, const int w, const int h, const string txt, const color cor, const int tam = 9, const bool direita = false, const bool forte = false)
  {
   int n = ArraySize(g_passos);
   ArrayResize(g_passos, n + 1, 64);
   g_passos[n].tipo = tipo; g_passos[n].x = x; g_passos[n].y = y; g_passos[n].w = w; g_passos[n].h = h; g_passos[n].txt = txt;
   g_passos[n].cor = cor; g_passos[n].tam = tam; g_passos[n].direita = direita; g_passos[n].forte = forte;
  }
void Cel(const int x, const int y, const string txt, const color cor, const int tam = 9, const bool direita = false, const bool forte = false)
  { Anotar(0, x, y, 0, 0, txt, Legivel(cor), tam, direita, forte); }
void Faixa(const int x, const int y, const int w, const int h, const color fundo) { Anotar(1, x, y, w, h, "", fundo); }
void Forca(const int x, const int y, const int forca, const color cor) { Anotar(2, x, y, forca, 0, "", cor); }
void Risco(const int y) { Anotar(3, 14, y, PN_L - 28, 1, "", 0); }

color Meio(const color c, const color f, const double k)      // k de c sobre f
  {
   int a = (int)c, b = (int)f, o = 0;
   for(int d = 0; d <= 16; d += 8) { int x = (a >> d) & 255, y = (b >> d) & 255; o |= ((int)MathRound(y + (x - y) * k) & 255) << d; }
   return((color)o);
  }
// retângulo de cantos redondos, com a borda suavizada
void Redondo(const int x, const int y, const int w, const int h, const double raio, const color cor, const color atras, const bool vazado = false)
  {
   for(int j = 0; j < h; j++)
      for(int i = 0; i < w; i++)
        {
         double dx = MathMax(0, MathMax(raio - i - 0.5, i + 0.5 - (w - raio))), dy = MathMax(0, MathMax(raio - j - 0.5, j + 0.5 - (h - raio)));
         double k = MathMax(0, MathMin(1, raio - MathSqrt(dx * dx + dy * dy) + 0.5));
         if(dx == 0 || dy == 0) k = 1;
         if(k <= 0) continue;
         g_tela.PixelSet(x + i, y + j, vazado ? ColorToARGB(cor, (uchar)(255 * k)) : ColorToARGB(k >= 1 ? cor : Meio(cor, atras, k)));
        }
  }

void PintarPainel(const int alt, const color fundo, const color borda)
  {
   string n = PRE + "painel_tela";
   if(ObjectFind(0, n) < 0 || alt != g_telaH)
     {
      g_tela.Destroy();
      if(!g_tela.CreateBitmapLabel(0, 0, n, InpPainelX, InpPainelY, PN_L, alt, COLOR_FORMAT_ARGB_NORMALIZE)) return;
      g_telaH = alt;
      Comum(n, "\n");
     }
   g_tela.Erase(0);
   Redondo(0, 0, PN_L, alt, 10, borda, borda, true);
   Redondo(1, 1, PN_L - 2, alt - 2, 9, fundo, borda);
   for(int i = 0; i < ArraySize(g_passos); i++)
     {
      Passo p = g_passos[i];
      if(p.tipo == 1) Redondo(p.x, p.y, p.w, p.h, 7, p.cor, fundo);
      else if(p.tipo == 2) for(int k = 0; k < 5; k++) Redondo(p.x + k * 8, p.y, 6, 9, 1.5, k < p.w ? p.cor : borda, fundo);
      else if(p.tipo == 3) g_tela.FillRectangle(p.x, p.y, p.x + p.w, p.y, ColorToARGB(borda));
      else
        {
         g_tela.FontSet(p.forte ? "Segoe UI Semibold" : "Segoe UI", -10 * p.tam);
         if(p.tipo == 4) Redondo(p.x, p.y, g_tela.TextWidth(p.txt) + 12, 17, 5, Meio(p.cor, fundo, 0.13), fundo);
         g_tela.TextOut(p.x + (p.tipo == 4 ? 6 : 0), p.y + (p.tipo == 4 ? 1 : 0), p.txt, ColorToARGB(p.cor), (p.direita ? TA_RIGHT : TA_LEFT) | TA_TOP);
        }
     }
   // seta de abrir e recolher
   uint c = ColorToARGB(Claro() ? C'100,106,116' : C'140,146,157');
   int sx = PN_L - 22, sy = 18, d = g_min ? 1 : -1;
   for(int g = 0; g < 2; g++) { g_tela.LineAA(sx - 4, sy - 2 * d + g, sx, sy + 2 * d + g, c); g_tela.LineAA(sx, sy + 2 * d + g, sx + 4, sy - 2 * d + g, c); }
   g_tela.Update(false);
  }


void LinhaZona(int &y, const Zona &z, const double preco, const color claro, const color fraco)
  {
   double d = z.lado > 0 ? z.de - preco : preco - z.ate;
   Anotar(4, 14, y - 1, 0, 0, z.tfs, Legivel(Cor(z.lado)), 8, false, true);
   Cel(84, y, P(z.de) + " a " + P(z.ate), fraco);
   Forca(196, y + 3, z.forca, Legivel(Cor(z.lado)));
   Cel(PN_L - 14, y, z.lado == 0 ? "aqui" : Dist(d), claro, 9, true, true);
   y += PN_H;
  }

void Titulo(int &y, const string txt, const color cor, const string direita, const color fraco)
  {
   y += 7;
   Cel(14, y, txt, cor, 9, false, true);
   if(direita != "") Cel(PN_L - 14, y + 1, direita, fraco, 8, true);
   y += PN_H;
  }

// Níveis perto do preço e quanto a sua operação vale em cada um. Só conta, não indica onde sair. Mesma regra do ForexLin (escada, app.js).
struct Degrau { string nome; double x; bool fixo; };

double Vale(const double x)
  {
   double v = 0;
   for(int i = 0; i < ArraySize(g_ops); i++) v += (x - g_ops[i].preco) * g_ops[i].dir / Pip() * ValorPip(g_ops[i].vol);
   return(v);
  }

void NovoDegrau(Degrau &d[], const string nome, const double x, const bool fixo)
  {
   int n = ArraySize(d);
   ArrayResize(d, n + 1, 32);
   d[n].nome = nome; d[n].x = x; d[n].fixo = fixo;
  }

void Escada(int &y, const double preco, const int lado, const color claro, const color fraco)
  {
   Degrau d[], s[];
   int contra = g_liq > 0 ? -1 : 1, no = ArraySize(g_ops);
   double zera = 0, corr = 0, fim = 0;
   bool sem = false;
   datetime t0 = g_ops[0].t;
   for(int i = 0; i < no; i++)
     {
      NovoDegrau(d, "Sua entrada", g_ops[i].preco, true);
      if(g_ops[i].sl > 0) NovoDegrau(d, "Seu stop", g_ops[i].sl, true); else sem = true;
      if(g_ops[i].tp > 0) NovoDegrau(d, "Seu take", g_ops[i].tp, true);
      t0 = MathMin(t0, g_ops[i].t);
     }
   if(sem) Limites(zera, corr);
   if(sem && zera > 0 && corr < 200) { fim = preco + contra * corr * Pip(); NovoDegrau(d, "Corretora fecha à força", fim, true); }
   if(no == 1 && g_ops[0].sl > 0) fim = g_ops[0].sl;
   for(int i = 0; i < ArraySize(g_zonas); i++)
      if(g_zonas[i].lado != 0)
         NovoDegrau(d, Tipo(g_zonas[i].lado) + " " + g_zonas[i].tfs + ", força " + (string)g_zonas[i].forca, g_zonas[i].lado > 0 ? g_zonas[i].de : g_zonas[i].ate, false);
   for(int i = 0; i < ArraySize(g_fixos); i++)
     {
      string nome = g_fixos[i].txt;
      StringReplace(nome, " " + P(g_fixos[i].preco), "");
      NovoDegrau(d, nome, g_fixos[i].preco, false);
     }
   int b = iBarShift(_Symbol, _Period, t0);      // a vela da entrada fica de fora: parte dela e de antes
   if(b > 0)
     {
      int k = contra > 0 ? iHighest(_Symbol, _Period, MODE_HIGH, b, 0) : iLowest(_Symbol, _Period, MODE_LOW, b, 0);
      if(k >= 0) NovoDegrau(d, "Pior preço até agora", contra > 0 ? iHigh(_Symbol, _Period, k) : iLow(_Symbol, _Period, k), false);
     }
   // quatro de cada lado: os seus primeiro, depois os mais próximos
   int n = 0;
   for(int passo = 0; passo < 2; passo++)
      while(passo == 0 || n < 4)
        {
         int m = -1;
         for(int i = 0; i < ArraySize(d); i++)
           {
            if(d[i].x <= 0 || d[i].fixo != (passo == 0) || (d[i].x - preco) * lado <= 0) continue;
            if(fim > 0 && lado == contra && (d[i].x - fim) * lado > Pip() / 100) continue;
            if(m < 0 || MathAbs(d[i].x - preco) < MathAbs(d[m].x - preco)) m = i;
           }
         if(m < 0) break;
         ArrayResize(s, n + 1, 16);
         s[n++] = d[m];
         d[m].x = 0;
        }
   for(int i = 1; i < n; i++)                    // do preço mais alto para o mais baixo
     {
      Degrau x = s[i];
      int j = i - 1;
      while(j >= 0 && s[j].x < x.x) { s[j + 1] = s[j]; j--; }
      s[j + 1] = x;
     }
   for(int i = 0; i < n; i++)
     {
      double v = Vale(s[i].x);
      Cel(14, y, s[i].nome, s[i].fixo ? claro : fraco, 9, false, s[i].fixo);
      Cel(PN_L - 82, y, P(s[i].x), fraco, 9, true);
      Cel(PN_L - 14, y, MathAbs(v) < 0.005 ? "zero a zero" : Din(v), MathAbs(v) < 0.005 ? fraco : v > 0 ? InpCorSup : InpCorRes, 9, true);
      y += PN_H;
     }
  }

string VelaFecha()
  {
   long f = (long)iTime(_Symbol, _Period, 0) + PeriodSeconds() - (long)TimeTradeServer();
   if(f <= 0 || f > PeriodSeconds()) return("mercado parado");
   return("fecha em " + (f >= 3600 ? StringFormat("%d:%02d:%02d", f / 3600, f / 60 % 60, f % 60) : StringFormat("%d:%02d", f / 60, f % 60)));
  }

void DesenharPainel(const double preco)
  {
   if(!InpPainel) return;
   color bg = (color)ChartGetInteger(0, CHART_COLOR_BACKGROUND);
   bool escuro = ((bg & 255) + ((bg >> 8) & 255) + ((bg >> 16) & 255)) < 384;
   color claro = escuro ? C'232,234,238' : C'28,30,35', fraco = escuro ? C'140,146,157' : C'100,106,116';
   color fundo = escuro ? C'24,27,31' : C'255,255,255', borda = escuro ? C'50,55,62' : C'220,223,226';
   int y = 10, nz = ArraySize(g_zonas);
   ArrayResize(g_passos, 0, 64);
   Cel(14, y, _Symbol, claro, 11, false, true);
   TextSetFont("Segoe UI Semibold", -110);
   uint lw = 0, lh = 0;
   TextGetSize(_Symbol, lw, lh);
   Cel(22 + (int)lw, y + 2, NomeTF(_Period) + "   " + TimeToString(Fuso() == 0 ? TimeTradeServer() : TimeLocal(), TIME_MINUTES) + (Fuso() == 0 ? "" : " aqui, " + TimeToString(TimeTradeServer(), TIME_MINUTES) + " no MT5"), fraco, 8);
   y += 27;

   int sem = 0, no = InpOperacao ? ArraySize(g_ops) : 0;
   for(int i = 0; i < no; i++)
     {
      Op o = g_ops[i];
      color cl = o.lucro >= 0 ? InpCorSup : InpCorRes;
      if(o.sl == 0) sem++;
      if(i >= 3) continue;
      Faixa(8, y, PN_L - 16, 34, Meio(cl, fundo, 0.12));
      Cel(16, y + 6, (o.dir > 0 ? "Comprado " : "Vendido ") + DoubleToString(o.vol, 2), claro, 12, false, true);
      Cel(PN_L - 16, y + 6, Din(o.lucro), cl, 12, true, true);
      y += 41;
      Cel(14, y, "Entrada", fraco); Cel(84, y, P(o.preco), claro); Cel(PN_L - 14, y, DoubleToString((preco - o.preco) * o.dir / Pip(), 1) + " pips", cl, 9, true);
      y += PN_H;
      Cel(14, y, "Stop", fraco); Cel(84, y, o.sl > 0 ? P(o.sl) : "sem stop", o.sl > 0 ? claro : InpCorRes, 9, false, o.sl == 0);
      if(o.sl > 0) Cel(PN_L - 14, y, Din((o.sl - o.preco) * o.dir / Pip() * ValorPip(o.vol)), fraco, 9, true);
      y += PN_H;
      Cel(14, y, "Take", fraco); Cel(84, y, o.tp > 0 ? P(o.tp) : "sem take", o.tp > 0 ? claro : fraco);
      if(o.tp > 0) Cel(PN_L - 14, y, Din((o.tp - o.preco) * o.dir / Pip() * ValorPip(o.vol)), fraco, 9, true);
      y += PN_H + 4;
     }
   if(no > 3) { Cel(14, y, "e mais " + (string)(no - 3) + " posições neste ativo", fraco); y += PN_H; }
   if(InpOperacao && no == 0) { Cel(14, y, "Sem operação aberta", fraco); y += PN_H; }
   double zera = 0, corr = 0;
   if(sem > 0) Limites(zera, corr);
   if(zera > 0)
     {
      Faixa(8, y, PN_L - 16, 27, C'176,44,40');
      Cel(16, y + 5, "Sem stop: se " + (g_liq > 0 ? "cair " : "subir ") + DoubleToString(zera, 1) + " pips, zera a conta", clrWhite, 9, false, true);
      y += 33;
     }
   if(!g_min || no > 0) Risco(y);
   bool foco = Foco();

   int dentro = 0, res = 0, sup = 0;
   for(int i = 0; i < nz; i++) { if(g_zonas[i].lado > 0) res++; else if(g_zonas[i].lado < 0) sup++; else dentro++; }
   if(!g_min && no > 0)
     {
      Titulo(y, "Quanto vale em cada nível", claro, "", fraco);
      Escada(y, preco, 1, claro, fraco);
      y += 4;
     }
   else if(!g_min)
     {
      Titulo(y, "Resistências", InpCorRes, "força            distância", fraco);
      for(int i = 0; i < nz; i++) if(g_zonas[i].lado > 0) LinhaZona(y, g_zonas[i], preco, claro, fraco);
      if(res == 0) { Cel(14, y, "nenhuma no histórico analisado", fraco); y += PN_H; }
      y += 4;
     }
   color tinta = escuro ? C'232,234,238' : C'30,33,38', papel = escuro ? C'24,27,31' : clrWhite;
   Faixa(8, y, PN_L - 16, 28, tinta);
   Anotar(0, 16, y + 5, 0, 0, P(preco), papel, 10, false, true);
   Anotar(0, PN_L - 16, y + 6, 0, 0, VelaFecha(), Meio(papel, tinta, 0.75), 9, true);
   y += 33;
   if(!g_min)
     {
      for(int i = 0; i < nz; i++) if(g_zonas[i].lado == 0) LinhaZona(y, g_zonas[i], preco, claro, fraco);
      if(no > 0) Escada(y, preco, -1, claro, fraco);
      else Titulo(y, "Suportes", InpCorSup, "", fraco);
      for(int i = 0; i < nz; i++) if(g_zonas[i].lado < 0 && no == 0) LinhaZona(y, g_zonas[i], preco, claro, fraco);
      if(sup == 0 && no == 0) { Cel(14, y, "nenhum no histórico analisado", fraco); y += PN_H; }
      if(InpPadroes && ArraySize(g_figs) > 0)
        {
         Titulo(y, "Figuras de reversão", InpCorPadrao, "", fraco);
         for(int i = 0; i < ArraySize(g_figs); i++)
           {
            Cel(14, y, g_figs[i].nome, claro);
            Cel(PN_L - 14, y, g_figs[i].estado, g_figs[i].estado == "falhou" ? InpCorDentro : fraco, 9, true);
            y += PN_H;
           }
        }
      int q = 0;
      for(int i = 0; i < ArraySize(g_marcos) && q < (foco ? 1 : 3); i++)
        {
         if(g_marcos[i].t <= TimeTradeServer() || g_marcos[i].peso == 2) continue;
         if(q == 0) Titulo(y, "A seguir", InpCorAbre, "falta", fraco);
         string m = g_marcos[i].txt;
         if(StringLen(m) > 36) m = StringSubstr(m, 0, 35) + "...";
         int min = (int)(g_marcos[i].t - TimeTradeServer()) / 60;
         Cel(14, y, m, g_marcos[i].peso == 3 ? InpCorRes : claro);
         Cel(PN_L - 14, y, min >= 60 ? StringFormat("%dh%02d", min / 60, min % 60) : (string)min + " min", fraco, 9, true);
         y += PN_H;
         q++;
        }
      y += 5;
      Risco(y);
      y += 6;
      Cel(14, y, g_falta ? "Baixando histórico de outros tempos..." : (foco ? "Com posição aberta, o resto fica escondido" : "Região de atenção, não sinal de entrada"), fraco, 8);
      y += 16;
     }
   PintarPainel(y + 6, fundo, borda);
  }

void Desenhar(const double preco)
  {
   DesenharZonas(preco);
   DesenharNomes();
   DesenharPainel(preco);
   if(g_card > 0) AbrirCartao(MarcoDe(g_card));      // recriado por ultimo para ficar por cima
   ChartRedraw();
   g_ultimo = GetTickCount();
  }

// Passa o calendário do MT5 (com o resultado de cada notícia) para a página Moedas do ForexLin. Só escreve um arquivo de texto.
string Casa(const bool tem, const double v, const int casas) { return(tem ? DoubleToString(v, casas) : ""); }
// Dois arquivos: os próximos dias (a cada 5 min) e 2 anos para trás (1 vez por dia), para medir quanto cada notícia mexe.
bool Velho(const string nome, const int seg) { return(!FileIsExist(nome) || TimeLocal() - (datetime)FileGetInteger(nome, FILE_MODIFY_DATE) > seg); }
void ExportarCalendario()
  {
   static uint olhou = 0;
   if(olhou != 0 && GetTickCount() - olhou < 60000) return;
   if(!TerminalInfoInteger(TERMINAL_CONNECTED)) return;
   olhou = GetTickCount();
   if(Velho("forexlin_calendario.txt", 290)) Exportar("forexlin_calendario", 3, 8, CALENDAR_IMPORTANCE_LOW);
   else if(Velho("forexlin_historico.txt", 86400)) Exportar("forexlin_historico", 730, 0, CALENDAR_IMPORTANCE_MODERATE);
  }
void Exportar(const string arquivo, const int antes, const int depois, const ENUM_CALENDAR_EVENT_IMPORTANCE minimo)
  {
   string moedas[] = {"USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD"};
   int arq = FileOpen(arquivo + ".tmp", FILE_WRITE | FILE_TXT | FILE_ANSI, 0, CP_UTF8);
   if(arq == INVALID_HANDLE) return;
   datetime agora = TimeTradeServer();
   int linhas = 0;
   for(int m = 0; m < ArraySize(moedas); m++)
     {
      MqlCalendarValue v[];
      if(CalendarValueHistory(v, agora - antes * 86400, agora + depois * 86400, NULL, moedas[m]) <= 0) continue;
      for(int k = 0; k < ArraySize(v); k++)
        {
         MqlCalendarEvent ev; MqlCalendarCountry pais;
         if(!CalendarEventById(v[k].event_id, ev) || ev.importance < minimo) continue;
         if(!CalendarCountryById(ev.country_id, pais)) continue;
         int d = (int)ev.digits;
         string un = ev.unit == CALENDAR_UNIT_PERCENT ? "%" : "", mil = ev.multiplier == CALENDAR_MULTIPLIER_THOUSANDS ? " mil" : ev.multiplier == CALENDAR_MULTIPLIER_MILLIONS ? " mi" : ev.multiplier == CALENDAR_MULTIPLIER_BILLIONS ? " bi" : ev.multiplier == CALENDAR_MULTIPLIER_TRILLIONS ? " tri" : "";
         string a = Casa(v[k].HasActualValue(), v[k].GetActualValue(), d), p = Casa(v[k].HasForecastValue(), v[k].GetForecastValue(), d);
         string b = v[k].HasRevisedValue() ? Casa(true, v[k].GetRevisedValue(), d) : Casa(v[k].HasPreviousValue(), v[k].GetPreviousValue(), d);
         string s = un + mil, nome = ev.name; StringReplace(nome, "\t", " ");
         int sentido = v[k].impact_type == CALENDAR_IMPACT_POSITIVE ? 1 : v[k].impact_type == CALENDAR_IMPACT_NEGATIVE ? -1 : 0;
         FileWriteString(arq, moedas[m] + "\t" + IntegerToString((long)v[k].time) + "\t" + ev.event_code + "\t" + nome + "\t" + IntegerToString((int)ev.importance) + "\t"
                         + (a == "" ? "" : a + s) + "\t" + (p == "" ? "" : p + s) + "\t" + (b == "" ? "" : b + s) + "\t" + IntegerToString(sentido) + "\t"
                         + (ev.time_mode == CALENDAR_TIMEMODE_DATETIME ? "0" : "1") + "\t" + s + "\t" + pais.code + "\r\n");
         linhas++;
        }
     }
   FileClose(arq);
   if(linhas > 0) FileMove(arquivo + ".tmp", 0, arquivo + ".txt", FILE_REWRITE);
  }

void OnTimer()
  {
   ExportarCalendario();
   AvisarNoticia();
   if(g_preco > 0 && InpPainel) { DesenharPainel(g_preco); if(g_card > 0) AbrirCartao(MarcoDe(g_card)); ChartRedraw(); }
   bool mexeu = LerOps();
   if((!g_falta && !mexeu) || g_preco <= 0) return;
   Recalcular();
   Desenhar(g_preco);
  }

void OnChartEvent(const int id, const long &lparam, const double &dparam, const string &sparam)
  {
   if(id == CHARTEVENT_MOUSE_MOVE) { Mouse((int)lparam, (int)dparam); return; }
   // o topo inteiro do quadro abre e recolhe (o MT5 pode mandar o clique do gráfico e o do objeto: vale um)
   if((id == CHARTEVENT_CLICK || id == CHARTEVENT_OBJECT_CLICK) && InpPainel && lparam >= InpPainelX && lparam <= InpPainelX + PN_L && dparam >= InpPainelY && dparam <= InpPainelY + 34)
     {
      if(GetTickCount() - g_clique < 400) return;
      g_clique = GetTickCount();
      g_min = !g_min;
      GlobalVariableSet("BrooksZT_min", g_min ? 1 : 0);
      if(g_preco > 0) Desenhar(g_preco);
      return;
     }
   if(id == CHARTEVENT_CHART_CHANGE && g_preco > 0) { DesenharNomes(); ChartRedraw(); }
  }

bool Dentro(const Zona &z, const double p) { return(p >= z.de && p <= z.ate); }

int OnCalculate(const int rates_total, const int prev_calculated, const datetime &time[], const double &open[],
                const double &high[], const double &low[], const double &close[], const long &tick_volume[],
                const long &volume[], const int &spread[])
  {
   if(rates_total < 50) return(0);
   ArraySetAsSeries(time, false);
   ArraySetAsSeries(close, false);
   datetime barra = time[rates_total - 1];
   double preco = close[rates_total - 1];
   bool mexeu = LerOps();
   bool nova = (mexeu || barra != g_barra || prev_calculated == 0 || (g_teto > 0 && preco > g_teto) || (g_piso > 0 && preco < g_piso)), mudou = false;
   if(nova)
     {
      Recalcular();
      g_barra = barra;
     }
   if(g_preco > 0)
      for(int i = 0; i < ArraySize(g_zonas); i++)
        {
         if(Lado(g_zonas[i], preco) != g_zonas[i].lado) mudou = true;
         if(Dentro(g_zonas[i], preco) && !Dentro(g_zonas[i], g_preco) && g_zonas[i].avisada != barra)
           {
            g_zonas[i].avisada = barra;
            string msg = StringFormat("%s: preço %s entrou na %s do %s (%s a %s, força %d de 5)", _Symbol, P(preco),
                                      g_preco < g_zonas[i].de ? "resistência" : "zona de suporte", g_zonas[i].tfs,
                                      P(g_zonas[i].de), P(g_zonas[i].ate), g_zonas[i].forca);
            // janela só nas zonas maiores: no M5 ela cobriria o gráfico toda hora
            if(g_zonas[i].maior) { if(InpAlerta) Alert(msg); }
            else if(InpSom) { PlaySound("alert.wav"); Print(msg); }
            if(InpPush && !SendNotification(msg)) Print("Push não enviado: confira o MetaQuotes ID nas opções.");
           }
        }
   g_preco = preco;
   if(nova || mudou || GetTickCount() - g_ultimo > 1000) Desenhar(preco);
   return(rates_total);
  }
//+------------------------------------------------------------------+
