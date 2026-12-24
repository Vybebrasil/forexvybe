# Versões fiéis aos autores: o que dizem as fontes e o que o teste mostrou (15/12/2026)

Resumo em palavras próprias, só de material público e legal. Os livros *Trends* e *Reversals* do Al Brooks não estão disponíveis de forma legal e gratuita; *Trading Ranges* já estava estudado (arquivos 08 e 09).

## Fontes

- **Al Brooks** (brookstradingcourse.com): palestras [viradas na abertura](https://www.brookstradingcourse.com/wp-content/uploads/2017/10/171017-Futures.io-Presentation-Opening-Reversals-Al-Brooks.pdf), [padrões na abertura](https://www.brookstradingcourse.com/wp-content/uploads/2018/10/181030-futuresio-Patterns-on-the-Open-Al-Brooks.pdf), [entrar tarde na tendência](https://www.brookstradingcourse.com/wp-content/uploads/2015/10/Webinar-Money-Show-Entering-Late-in-Trends-3-Nov-2015.pdf), [quando o bom trade dá errado](https://www.brookstradingcourse.com/wp-content/uploads/2017/02/17FEB21-futures-io-webinar-losing-when-good-trade-goes-bad.pdf), [erros](https://www.brookstradingcourse.com/wp-content/uploads/2016/12/Al-Brooks-futuresIO-Losing-because-of-mistakes-16Dec2016.pdf), [tendência ou lateral](https://www.brookstradingcourse.com/wp-content/uploads/2016/05/Al-Brooks-Webinar-Distinguishing-Strong-Legs-TR-vs-Trends-May-3-2016.pdf), [10 padrões](https://www.brookstradingcourse.com/price-action/10-best-price-action-trading-patterns/).
- **Tartarugas**: [regras originais](https://www.tradingblox.com/originalturtles/originalturtlerules.pdf). **Seykota**: seykota.com/tribe/TSP/EA. **Linda Raschke**: [revista de 1997](https://lindaraschke.net/wp-content/uploads/2026/01/august1997.pdf). **Livermore**: [gutenberg.org/ebooks/60979](https://www.gutenberg.org/ebooks/60979).
- **Estudos em forex**: [sessões do euro](https://www.bankofcanada.ca/wp-content/uploads/2021/10/swp2021-48.pdf), [tendência em moedas](https://www.bis.org/publ/work366.pdf), [regras técnicas em moedas](https://fraser.stlouisfed.org/docs/publications/frbsl_wp/2006-046.pdf).

## Teste

`python -m scripts.testa_fieis PASTA` com as regras de `backend/fieis.py`, escritas antes de ver o resultado. Passa só quem ganha depois dos custos nos três pedaços do tempo, em 4 pares novos, com o custo dobrado e com t mensal de 2 ou mais. Valores em vezes o risco.

| Versão | Trades | Por trade | t mensal | Passou |
|---|---|---|---|---|
| Larry Williams | 5.084 | +0,064 | 2,8 | sim |
| Seykota | 229 | +0,328 | 2,1 | não: perde em pares novos |
| Tartarugas, com filtro e aumento | 1.441 | +0,260 | 1,9 | não: o ganho é todo da primeira metade |
| Tudor Jones, média de 200 | 1.173 | +0,113 | 1,9 | não: perde em pares novos |
| Connors no diário | 807 | +0,025 | 1,6 | não: t abaixo de 2 |
| Bollinger no diário | 255 | −0,045 | −0,4 | não |
| Holy Grail D1 / H1 | 595 / 4.321 | −0,125 / −0,191 | −1,9 / −6,2 | não |
| Turtle Soup +1 | 762 | −0,335 | −5,0 | não |
| Brooks: reversão, cunha, bandeira final, clímax (H1 e M15) | 990 a 3.796 | −0,133 a −0,002 | −5,2 a −0,1 | não |
| Sessões do EURUSD | 4.125 | −0,017 | −2,8 | não |

- **Saída do Brooks no movimento contrário forte**, aplicada aos 8 robôs Brooks: muda quase nada (de −0,05 a +0,02). Nenhum passou a ganhar.
- **Ouro de 24 meses**: 5 trades, nenhuma conclusão possível.
- Livermore não foi refeito: as regras dele não são objetivas o bastante. Kotegawa operava ações, não dá para transportar.

## Larry Williams: tentativa de derrubar

- Em H1 o resultado depende da vela de entrada, quando não se sabe se o stop foi tocado antes: +0,064 a favor, −0,065 contra.
- Em M15 (desde dez/2024), que enxerga melhor: +0,092 a favor, +0,056 contra. Em M5: +0,090 e +0,059.
- Positivo em 7 de 8 anos (H1, a favor), nas compras e nas vendas. Juros por noite, pelos valores de hoje, tiram 0,005.
- De fev/2026 a dez/2026 (M15, contra): +0,005 por trade em 520 trades, com queda máxima de 29% arriscando 1%. O ganho do período todo veio antes disso.
- Foram 19 tentativas: a melhor de 19 pode parecer boa por sorte. Só o placar ao vivo decide.

## Quem mais ganhou dinheiro (15/12/2026)

- **Maiores lucros somados** (estimativa LCH, fim de 2025): Citadel, D.E. Shaw, Bridgewater, TCI. Soros é o 10º. Ganham com milhares de posições, empréstimo barato e equipe: não há regra pública para copiar. [Fortune](https://fortune.com/2026/01/02/top-hedge-fund-performers-2025-bridgewater-de-shaw-citadel-millennium/)
- **Renaissance Medallion**: cerca de 66% ao ano antes das taxas, 1988 a 2018. Método secreto. [Of Dollars and Data](https://ofdollarsanddata.com/medallion-fund/)
- **Campeões com dinheiro real**: Larry Williams (11.376% em 1987) e Andrea Unger (672% em 2008). São resultados de campeonato, com risco altíssimo. [Lista](https://completetradersedge.com/world-cup-trading-championships/)

Testados com regra fixada antes (total: 22 versões):

| Versão | Trades | Por trade | t mensal | Passou |
|---|---|---|---|---|
| Andrea Unger, H1 | 4.791 | +0,061 | 2,6 | não: −0,035 quando a dúvida dentro da vela conta contra |
| Andrea Unger, M15, dúvida contra | 1.202 | +0,033 | 0,9 | não: perde em pares novos |
| Fundos de tendência (Clenow), D1 | 498 | +0,109 | 1,6 | não: perde em pares novos |
| Donchian, 4 semanas, D1 | 1.168 | +0,079 | 1,0 | não: perde em pares novos |
| Equipe (Larry, Unger e Connors), M15 | 2.981 | +0,037 | 1,6 | não: não ganhou em todos os períodos |

- Larry e Unger andam juntos (correlação mensal de 0,5 a 0,7): a equipe equilibra pouco.
- **Agressivo não melhora a técnica**, só aumenta o tamanho. Equipe em 6 meses com US$ 100: cauteloso 98,21 (queda de 24%), equilibrado 120,64 (39%), agressivo 114,94 (62%).
