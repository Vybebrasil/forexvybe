# ForexVybe: agente trader (forex · price action Al Brooks)

Analista e "braço direito" do operador. **Lê dados e sugere. Nunca opera sozinho**: a ordem só sai quando o operador clica na boleta (`backend/ordens.py`), que vem desligada, vale só neste PC e para uma conta por vez.

## Estrutura
```
conhecimento/   base de conhecimento (3 escolas, forex, playbook Al Brooks)
backend/        servidor Python (FastAPI) + conexão MT5 + motor Brooks
frontend/       interface de gráficos (estudos, marcações)
dados/desenhos/ marcações salvas por ativo (JSON, lidas também pelo motor)
```

## Conectar ao MetaTrader 5 (Tickmill)
1. No painel da Tickmill: **Contas → Demo → Criar** uma conta **MT5** (comece pela demo).
2. Baixe o MetaTrader 5 pelo **painel da Tickmill** (seção Plataformas) e instale.
3. Abra o MT5 e faça login com a conta demo (servidor `Tickmill-Demo`).
4. Em *Ferramentas → Opções → Expert Advisors*, marque **"Permitir algoritmos de negociação"**: a API Python precisa disso até para ler dados.
5. Com o MT5 aberto, rode o ForexVybe (abaixo) ou clique em **Reconectar MT5** na interface.

A senha nunca passa pelo ForexVybe: a biblioteca oficial `MetaTrader5` se anexa ao terminal já logado.

## Rodar (tudo no Windows; o Mac só abre no navegador)
Dois cliques em **`iniciar_forexlin.bat`** (com o MT5 aberto). A janela mostra:
- link deste PC: http://127.0.0.1:8710
- link do **MacBook** (mesma rede Wi-Fi): `http://IP-DO-PC:8710/?chave=...`. Abra uma vez com a chave e depois basta o endereço sem ela.
  Esse link também aparece na aba **Ajustes** quando aberta no próprio PC.
- Na primeira vez, o Windows pergunta sobre o Firewall: permita em **rede privada**.

Manual:
```bash
.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8710
```
Abrir http://127.0.0.1:8710

Sem MT5 aberto, a interface usa **dados sintéticos** (o selo amarelo no topo avisa).

## Telas
- **Gráfico** (`#central`): gráfico com a sua operação em destaque (entrada, stop, take e, sem stop, onde a corretora fecha),
  o que fazer agora, resultado do dia e, embaixo, posições, robôs, setups e calendário.
- **Diário** (`#dia`): Hoje (take, loss, risco e limite de trades), Calendário, Trades (classificar) e Como eu opero.
- **Projeção** (`#projecao`): onde a banca pode chegar com o take e o loss diário. São 1.000 caminhos sorteados (`frontend/projecao.js`);
  "dias em que bato o take" é palpite de quem usa, não previsão.
- **Treino** (`#treino`), **Robôs** (`#operadores`), **Testes** (`#stats`) e **Ajustes** (`#ajustes`).
- A faixa vermelha no topo aparece com posição sem stop ou lote acima do plano. O ForexVybe só avisa: ordens são sempre no MT5.
- **Com posição aberta** no ativo, setas, figuras e a caixa do setup saem do gráfico para a operação ficar clara.

## Zona de Toque (ForexVybe e MT5)
Marca de onde o preço já saiu com força (viradas de 3 ATR ou mais), com força de 1 a 5, no tempo do gráfico, H1, H4 e D1. No ForexVybe: camada "Zona de Toque" e quadro
"Mapa de zonas". No MT5: `mt5/BrooksZonaToque.mq5` (copiar para `MQL5/Indicators` e compilar). Ideia do DonForex PerfectZones,
com cálculo próprio. No teste histórico não mostrou vantagem (`scripts/pesquisa_toque.py`): é referência, não entrada.

## Gráfico: camadas e "Ver como"
- **O que mostrar** (no topo do gráfico): começa em **Limpo**; **Completo** liga tudo. Camadas: zonas, estrutura, setups, cenários
  ("se romper X → alvo Y"), faixa provável, liquidez (EQH/EQL), FVG, Fibonacci, sessões, EMA, cores Brooks.
  Código: `backend/camadas.py`.
- **Velas**: em preto e branco por padrão, como Al Brooks (branca subiu, preta caiu). Para voltar às coloridas: "O que mostrar" no ForexVybe
  e `InpPB` no indicador do MT5.
- **Ver como**: escolhe um operador; o gráfico vai para o tempo gráfico dele e mostra os indicadores/níveis que ele
  vigia, onde ele operou (caixas de cada trade com resultado) e um card "O que ele enxerga agora" (`backend/radar.py`).
  Observação: o radar mostra a posição que a regra teria hoje, mesmo aberta antes do torneio; o placar ao vivo só conta
  trades abertos depois do registro.
- Links de teste: `?ver=tartaruga`, `?camadas=todas`, `?tema=light`.

## Alarme de risco, raio-x e treino
- **Alarme** (topo de todas as páginas): aparece com posição sem stop ou lote acima do plano. Mostra pips até zerar a conta
  e até o fechamento forçado da corretora. Sem stop, toca a cada 20 s (dá para pausar 5 min). Código: `backend/risco.py`.
- **Raio-x** (Diário): custo, stop, risco e trades depois do limite, direto da conta. O MT5 não guarda no histórico o stop
  colocado depois da entrada; o ForexVybe anota os que vê em `dados/stops_vistos.json`.
- **Treino**: replay de um trecho sorteado do histórico real. Entrada no fechamento da barra, custo da conta incluído; stop e
  alvo na mesma barra contam como stop. Trades em `dados/treino.json`. Código: `backend/treino.py`, `frontend/treino.js`.
- Valores da conta saem na moeda dela (€, US$…). Bancas virtuais dos operadores continuam em US$.

## Padrões, notícias e plano do dia
- **Padrões de reversão** (gráfico e quadro lateral): ombro-cabeça-ombro, topo/fundo duplo, martelo, estrela cadente, engolfo e
  estrela da manhã/noite, com a situação (formando, confirmado, falhou, alvo). Regras em `backend/padroes.py`, iguais no MT5.
  Teste: `python -m scripts.pesquisa_padroes M15`. **Nenhum passou no protocolo**: é leitura, não sinal.
- **Notícias e aberturas**: linhas em pé no gráfico e quadro "O que mexe no preço", que liga as velas grandes ao que houve na hora
  (coincidência de horário, não prova de causa). `backend/contexto.py`. O ForexVybe usa o calendário do ForexFactory; o MT5, o dele
  próprio, com o valor que saiu ao passar o mouse na linha.
- **Meu plano do dia** (Diário): take, loss, risco por trade e máximo de trades, editáveis, com o dia de hoje ao lado.
- **Operação no MT5** (v6): linha e etiqueta da entrada, do stop e do take com o valor em dinheiro, e o quadro começa pela sua operação.
  Com posição aberta, figuras, LTA/LTB e círculos somem; as setas dos trades antigos ficam ocultas (`InpFoco`, `InpSetas`).
- **Quanto vale em cada nível** (ForexVybe e MT5, com posição aberta): zonas, níveis do dia, entrada, stop, take e fechamento à força, com o
  resultado em dinheiro em cada um, sem comissão. É conta, não indicação de saída. Regra igual em `escada()` (app.js) e `Escada()` (mq5).
- **Indicador do MT5**: depois de compilar uma versão nova, troque o tempo gráfico (M5 para M15 e volte) para ela carregar.

## Operadores virtuais (torneio)
Página **Robôs**: 29 robôs no papel, cada um com banca virtual de US$ 100 e lote de verdade. O perfil escolhido no placar define o risco: cauteloso (mira 1%, teto 2%), equilibrado (2%, 5%) ou agressivo (5%, 10%). O lote mínimo é 0,01; se ele passar do teto, o trade fica de fora
(`backend/operadores.py`, `backend/estrategias.py`). Eles operam sozinhos enquanto o servidor estiver rodando
(o ciclo roda a cada minuto). Os trades ao vivo ficam em `dados/operadores/<id>.json` e ficam **congelados** ao fechar.
O **currículo** (simulação no histórico) fica separado do placar ao vivo. O 🎲 **Acaso** é a referência.
Recalcular currículos: `.venv\Scripts\python.exe -u -m scripts.curriculos`
Pesquisa de base: `conhecimento/07_pesquisa_tecnicas_operadores.md`.

## Pesquisas e regras
Pesquisas (protocolo in-sample/out-of-sample, ver `conhecimento/06_resultados_pesquisa.md`):
```bash
.venv\Scripts\python.exe -u -m scripts.pesquisa_h1 H1 S1-2,S1F,S4,S4F
.venv\Scripts\python.exe -u -m scripts.pesquisa_d1
.venv\Scripts\python.exe -m scripts.teste_gestao
```
- **Diário > Meu plano:** regras do guardião (risco por trade, stop loss/win diário, semanal, máx. de trades, perdas seguidas). Só ficam aqui.
- **Melhor horário:** clique na sessão, no topo, ou aba Horários. Mostra as 4 horas em que o par aberto mais anda e por quê (`/api/horas`, medido pela hora de Nova York por causa do horário de verão).
- **Boleta:** mostra quantos dias do limite de perda o trade arrisca. Só avisa, não trava.

O **guardião** no topo fica verde (liberado), verde brilhante (meta batida) ou vermelho (bloqueado).
Ao bloquear, o card de sinal mostra "não operar" e não sugere lote.

Backtest pelo terminal: `.venv\Scripts\python.exe -m scripts.backtest EURUSD M5,H1 50000`

## Interface do gráfico
- Tempos gráficos M1 a W1, watchlist com bid/spread, legenda OHLC.
- **Barras Brooks:** cores pela anatomia (tendência forte de alta/baixa, fraca, doji).
- **EMA20** (a média do Brooks).
- Desenhos: linha horizontal, tendência, raio, zona, texto; ímã nas OHLC; Delete apaga; Esc cancela.
  Ficam salvos por ativo e aparecem em **todos os tempos gráficos**.
- O selo fica **vermelho "CONTA REAL"** se o terminal estiver logado em conta real.

## Gráfico no estilo TradingView

- **Fundo branco** por padrão, no ForexVybe e no MT5. Para voltar ao escuro: Ajustes > tema no ForexVybe; `Fundo branco` = false nas opções do indicador no MT5.
- **Bolinhas no rodapé**: raio vermelho = notícia forte, raio laranja = média ou discurso, azul = abertura de mercado (T Tóquio, L Londres, N Nova York, F fixing). Passe o mouse (ou toque) para abrir o cartão.
- **Indicadores** (só no ForexVybe, `frontend/indicadores.js`): EMA, SMA, VWAP, Bollinger, Supertrend, Donchian, Volume, IFR, MACD, Estocástico, ATR, ADX. Até 3 embaixo do gráfico. Ficam salvos no navegador.
- **Régua** e **aviso de preço** na barra da esquerda (não aparecem no celular). O aviso só dispara com o ForexVybe aberto naquele par.
- **Contagem para a vela fechar**: embaixo do preço no ForexVybe; na faixa de preço do quadro no MT5.

Indicador ajuda a ler o gráfico; nenhum deles foi testado aqui como sinal de lucro.

## Lote, revisão e horários

- **Lote** (botão no gráfico): marque a entrada e o stop. Mostra o lote que cabe no plano, quanto arrisca em dinheiro e quanto arriscaria com outro lote. As linhas podem ser arrastadas. Só conta; a ordem é sempre no MT5. Código: `frontend/calculadora.js`.
- **Diário > Revisão**: de onde veio o resultado do dia, trade por trade, com o que pesou (lote, stop, notícia, aumento no prejuízo, entrada após perda, limite do dia). Código: `backend/revisao.py`.
- **Horários**: clique na sessão no topo ou na aba Horários. Bolsas, sessões do forex e horas que mexem no preço, no relógio de quem abriu. Horário de verão incluído; feriados não. Código: `frontend/horarios.js`.
- No MT5, stop e take usam a linha do próprio MT5 (a que se arrasta); o ForexVybe põe só a etiqueta.

## Avisos, cópia e início automático

- **Plano x banca**: em Diário > Hoje, mostra quando o menor trade do MT5 arrisca mais do que o plano permite (conta com o saldo atual). `risco.cabe`.
- **Aviso no celular**: Ajustes > Aviso no celular. Telegram, com um bot criado por você. Avisa se uma posição ficar 30 s sem stop, depois a cada 5 min, até 6 vezes. O PC, o MT5 e o ForexVybe precisam estar ligados. A chave fica em `dados/telegram.json` e não entra na cópia. `backend/avisos.py`.
- **Cópia dos dados**: `dados/copias/AAAA-MM-DD.zip`, refeita a cada hora, 30 dias. Arquivo estragado é recuperado da cópia mais nova e o ruim fica guardado como `.ruim`. `backend/guarda.py`.
- **Setups que perderam no teste** ficam escondidos e sem aviso; para ver: "O que mostrar" > "Setups que perderam no teste".
- **Início com o Windows**: atalho na pasta Inicializar. Desligar: `powershell -ExecutionPolicy Bypass -File scripts\inicio_windows.ps1 -Desligar`.
- O servidor se reconecta sozinho quando o MT5 é aberto depois dele.
- **Moedas**: pares de cada moeda (preço, desempenho, técnica), força das 8 principais, agenda explicada por regras fixas e manchetes. `backend/moedas.py`. O indicador do MT5 (7.20) escreve `MQL5/Files/forexlin_calendario.txt` a cada 5 min, com o resultado das notícias e os juros; sem ele, a página usa o calendário da semana.
- **Notícias**: agenda de todas as moedas, cenários por regra fixa, quanto cada notícia mexeu em cada par (2 anos de resultados do MT5, velas de 15 min) e projeção no gráfico. `backend/noticias.py`, dados de `MQL5/Files/forexlin_historico.txt` (indicador 7.30).
- **Teste longo dos robôs** (15/12/2026): `scripts/pesquisa_robos.py` e `scripts/analise_robos.py`. Histórico máximo, 4 pares novos, 14 filtros e tempos maiores, 2.541 combinações: nenhuma se sustentou. O resumo aparece no painel de cada robô (`backend/robos_longo.json`).
- **Ver como um robô**: lista ao lado dos tempos gráficos. Mostra as entradas dele (passe o mouse para ver o motivo e o resultado) e, à direita do preço, a próxima entrada. `backend/projecao_robo.py` leva a vela atual para cima e para baixo, na conta, até a própria regra do robô disparar. Não é previsão.
- **Versões fiéis aos autores** (15/12/2026): `backend/fieis.py` e `scripts/testa_fieis.py`; fontes e resultados em `conhecimento/10_robos_fieis.md`. De 19, só o Larry Williams passou e substituiu o antigo (id `larry_fiel`; o placar antigo fica em `dados/operadores/larry_williams.json`).
- **MetaTrader**: o ForexVybe só se liga a um MT5 já aberto, nunca abre um. Com dois abertos, usa o da última vez (`dados/terminal.txt`).
