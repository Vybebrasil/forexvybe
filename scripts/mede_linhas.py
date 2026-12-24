"""Regras escritas antes de ver o resultado.
Toque = o preço chega na marca vindo de pelo menos 0,5 ATR de distância. Segurou = andou 1 ATR de volta antes de passar 1 ATR além.
Barra que faz os dois conta como não segurou. Controle = a mesma marca deslocada 0,75 a 1,5 ATR ao acaso. Só usa o que se sabia na hora."""
import json,sys,random,math
sys.path.insert(0,'.')
from backend import brooks
from backend.camadas import zonas_de,perto
S='dados/barras/'
def viradas(H,L,A):
    out=[];d=0;hi=lo=0
    for k in range(1,len(H)):
        h,l,lim=H[k],L[k],3*A[k]
        if d>=0 and h>H[hi]:
            hi=k
            if d: continue
        if d<=0 and l<L[lo]:
            lo=k
            if d: continue
        if d>=0 and hi<k and H[hi]-l>=lim:
            out.append((hi,H[hi],1,k)); d=-1; lo=min(range(hi+1,k+1),key=lambda j:L[j])
        elif d<=0 and lo<k and h-L[lo]>=lim:
            out.append((lo,L[lo],-1,k)); d=1; hi=max(range(lo+1,k+1),key=lambda j:H[j])
    return out
def desfecho(H,L,k,px,s,a):      # s=1 resistência
    for q in range(k,min(len(H),k+200)):
        if (H[q]-px if s==1 else px-L[q])>=a: return 0
        if q>k and (px-L[q] if s==1 else H[q]-px)>=a: return 1
    return None
R={}
def add(ch,v): 
    if v is not None: R.setdefault(ch,[]).append(v)
def melhor(pts,C,s,a,e,livre):
    b=None
    for x in range(len(pts)):
        for y in range(x+1,len(pts)):
            (i,p),(j,q)=pts[x],pts[y]; m=(q-p)/(j-i)
            if not livre and m*s>=0: continue
            if any((C[k]-p-m*(k-i))*s>0.1*a for k in range(i,e+1)): continue
            t=sum(1 for k,v in pts[x:] if abs(v-p-m*(k-i))<=0.3*a)
            c=((t,j,i),m,i,p)
            if b is None or c[0]>b[0]: b=c
    return b
def toques(tag,par,H,L,C,A,k0,k1,f,s,rnd):
    """primeiro toque entre k0 e k1 na reta f(k), e o mesmo no controle"""
    desl=rnd.choice((-1,1))*rnd.uniform(.75,1.5)*A[k0]
    for nome,dd in (('real',0),('controle',desl)):
        armado=False
        for k in range(k0+1,k1):
            px=f(k)+dd
            if (C[k-1]-px)*s>0.1*A[k]: break
            if (px-C[k-1])*s>=0.5*A[k]: armado=True
            if armado and (H[k]>=px if s==1 else L[k]<=px):
                add((tag,nome),desfecho(H,L,k,px,s,A[k])); break
for tf in ('M5','M15','H1'):
    for par in ('EURUSD','GBPUSD','USDJPY','AUDUSD'):
        bars=json.load(open(S+f'{par}_{tf}.json'))['bars']; A=brooks.atr(bars)
        H,L,C=([b[c] for b in bars] for c in ('high','low','close')); sw=viradas(H,L,A); rnd=random.Random(7)
        for n in range(8,len(sw)-1):
            i,p,s,k0=sw[n]; prox=next((x[3] for x in sw[n+1:] if x[2]==s),len(H)-1); a=A[k0]
            pts=[(x[0],x[1]) for x in sw[:n+1] if x[2]==s][-8:]
            b=melhor(pts,C,s,a,k0,False)
            if b:
                (t,_,_),m,i0,p0=b; toques(f'{tf} linha {min(t,4)} toques',par,H,L,C,A,k0,prox,lambda k:p0+m*(k-i0),s,rnd)
            # zonas
            if n>=12:
                ini=k0-1000; w=[(x[0],x[1],x[2],abs((sw[q+1][1] if q+1<=n else C[k0])-x[1])/A[x[0]]) for q,x in enumerate(sw[:n+1]) if x[0]>=ini]
                fimz=sw[n+1][3]
                for z in perto(zonas_de(w,a,C[k0]),C[k0],1):
                    if z['de']>C[k0]: toques(f"{tf} zona força {min(z['forca'],4)}",par,H,L,C,A,k0,fimz,lambda k,v=z['de']:v,1,rnd)
                    elif z['ate']<C[k0]: toques(f"{tf} zona força {min(z['forca'],4)}",par,H,L,C,A,k0,fimz,lambda k,v=z['ate']:v,-1,rnd)
for t in sorted({k[0] for k in R}):
    r,c=R.get((t,'real'),[]),R.get((t,'controle'),[])
    if not r or not c: continue
    pr,pc=sum(r)/len(r),sum(c)/len(c); z=(pr-pc)/math.sqrt(max(1e-9,pr*(1-pr)/len(r)+pc*(1-pc)/len(c)))
    print(f'{t:22} segurou {pr*100:5.1f}% de {len(r):5}   ao acaso {pc*100:5.1f}% de {len(c):5}   z {z:+.1f}')
