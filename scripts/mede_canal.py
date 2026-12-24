"""Canal e funil: borda segura? rompimento anda? Mesmo critério de antes (1 ATR), controle = borda deslocada. Rompimento: 2 ATR a favor antes de 2 contra."""
import sys,json,random,math,io,contextlib
sys.argv=['x']; src=open('scripts/mede_linhas.py').read().split("for tf in ('M5'")[0]; exec(src)
from backend import camadas as K
freq={};R={}
def romp(H,L,C,k,d,a):
    px=C[k]
    for q in range(k+1,min(len(H),k+300)):
        if (px-L[q] if d==1 else H[q]-px)>=2*a: return 0
        if (H[q]-px if d==1 else px-L[q])>=2*a: return 1
for tf in ('M5','M15','H1'):
    for par in ('EURUSD','GBPUSD','USDJPY','AUDUSD'):
        bars=json.load(open(S+f'{par}_{tf}.json'))['bars']; A=brooks.atr(bars); H,L,C=([b[c] for b in bars] for c in ('high','low','close')); rnd=random.Random(3)
        visto=set()
        for e in range(400,len(bars)-5,5):
            cn=K.canal(K.viradas(H,L,A,e-299,e,2.0),C,A[e],e); freq.setdefault(tf,[]).append(cn['tipo'] if cn else '-')
            if not cn or cn['rompido']: continue
            id_=(cn['i0'],cn['tipo'])
            if id_ in visto: continue
            visto.add(id_); du=cn['i1']-cn['i0']
            for s,b in ((1,'cima'),(-1,'baixo')):
                m=(cn[b][1]-cn[b][0])/du
                toques(f"{tf} {cn['tipo']} borda",par,H,L,C,A,e,min(len(H),e+du),lambda k,m=m,b=b:cn[b][1]+m*(k-e),s,rnd)
            for k in range(e+1,min(len(H),e+du)):
                hi,lo=(cn[b][1]+(cn[b][1]-cn[b][0])/du*(k-e) for b in ('cima','baixo'))
                d=1 if C[k]>hi+.15*A[k] else -1 if C[k]<lo-.15*A[k] else 0
                if hi<=lo: break
                if d:
                    r=romp(H,L,C,k,d,A[k])
                    if r is not None: R.setdefault((f"{tf} {cn['tipo']} rompimento",),[]).append(r); R.setdefault((f"{tf} {cn['tipo']} romp. {'a favor' if d==cn['inclina'] else 'contra/lateral'}",),[]).append(r)
                    break
for k,v in freq.items(): print(k,{x:round(v.count(x)/len(v)*100) for x in set(v)},'% das barras')
for t in sorted(R,key=str):
    v=R[t]; print(t, f'{sum(v)/len(v)*100:.1f}% de {len(v)}')
