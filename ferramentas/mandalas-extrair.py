# Le as paginas (conteudo descomprimido) e grava as formas preenchidas como JSON + PostScript.
import re,sys,json,os
from collections import Counter
src,out=sys.argv[1:3]
LADO=4000; OCUPA=0.90
d=open(src,'rb').read()
objs={int(m.group(1)):m.start() for m in re.finditer(rb'(?:^|\n)(\d+) 0 obj',d)}
def obj(n):
    a=objs[n]; return d[a:d.index(b'endobj',a)]
pags=[n for n in sorted(objs) if re.search(rb'/Type\s*/Page\b(?!s)',obj(n)[:1500])]
def mul(a,b): # a depois b (linha-vetor)
    return (a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5])
desconhecidos=Counter(); cores=Counter()
for num,n in enumerate(pags,1):
    o=obj(n); c=int(re.search(rb'/Contents (\d+)',o).group(1))
    s=obj(c); s=s[s.index(b'stream')+6:s.rindex(b'endstream')].decode('latin1')
    ctm=(1,0,0,1,0,0); cor=0.0; pilha=[]; arg=[]; cam=[]; formas=[]; pos=(0,0)
    P=lambda x,y:(x*ctm[0]+y*ctm[2]+ctm[4], x*ctm[1]+y*ctm[3]+ctm[5])
    for t in s.split():
        if re.fullmatch(r'[-+]?(\d+\.?\d*|\.\d+)',t): arg.append(float(t)); continue
        if t[0]=='/': arg=[]; continue
        if t=='q': pilha.append((ctm,cor))
        elif t=='Q': ctm,cor=pilha.pop()
        elif t=='cm': ctm=mul(tuple(arg),ctm)
        elif t in('m','l'):
            pos=P(*arg); cam.append([t.upper(),pos])
        elif t=='c':
            a=P(*arg[0:2]);b=P(*arg[2:4]);pos=P(*arg[4:6]); cam.append(['C',a,b,pos])
        elif t=='v':
            b=P(*arg[0:2]);e=P(*arg[2:4]); cam.append(['C',pos,b,e]); pos=e
        elif t=='y':
            a=P(*arg[0:2]);e=P(*arg[2:4]); cam.append(['C',a,e,e]); pos=e
        elif t=='h': cam.append(['Z'])
        elif t=='re':
            x,y,w,h=arg; cam+= [['M',P(x,y)],['L',P(x+w,y)],['L',P(x+w,y+h)],['L',P(x,y+h)],['Z']]; pos=P(x,y)
        elif t in('f','f*'):
            formas.append((cor,t=='f*',cam)); cam=[]
        elif t=='n': cam=[]
        elif t in('scn','sc','g','rg','k'):
            if t=='k': cor=1-min(1,arg[3]+max(arg[:3]))
            else: cor=sum(arg)/len(arg)
            cores[(t,tuple(arg))]+=1
        elif t in('W','W*','i','gs','cs'): pass
        else: desconhecidos[t]+=1
        arg=[]
    def caixa(f):
        pts=[p for seg in f[2] for p in seg[1:]]
        xs=[p[0] for p in pts]; ys=[p[1] for p in pts]; return min(xs),min(ys),max(xs),max(ys)
    formas=[f for f in formas if not (caixa(f)[2]-caixa(f)[0]>590)]  # tira o fundo da pagina
    cs=[caixa(f) for f in formas]
    x0,y0,x1,y1=min(c[0] for c in cs),min(c[1] for c in cs),max(c[2] for c in cs),max(c[3] for c in cs)
    esc=LADO*OCUPA/max(x1-x0,y1-y0); cx,cy=(x0+x1)/2,(y0+y1)/2
    T=lambda p:(round((p[0]-cx)*esc+LADO/2),round(LADO/2-(p[1]-cy)*esc))
    saida=[]; ps=[f'%!\n<</PageSize [{LADO} {LADO}]>> setpagedevice\n1 setgray 0 0 {LADO} {LADO} rectfill\n0 {LADO} translate 1 -1 scale\n']
    for cor,par,cam in formas:
        dd='';p=[f'{0 if cor<.5 else 1} setgray newpath']; 
        for seg in cam:
            pts=[T(q) for q in seg[1:]]
            dd+=seg[0]+' '.join(f'{a},{b}' for a,b in pts)
            p.append(' '.join(f'{a} {b}' for a,b in pts)+{'M':' moveto','L':' lineto','C':' curveto','Z':' closepath'}[seg[0]])
        saida.append({'preto':cor<.5,'par':par,'d':dd})
        ps.append('\n'.join(p)+(' eofill' if par else ' fill'))
    json.dump(saida,open(f'{out}/{num:02d}.json','w'))
    open(f'{out}/{num:02d}.ps','w').write('\n'.join(ps)+'\nshowpage\n')
    print(num,len(saida),'formas; pretas',sum(f['preto'] for f in saida),'par',sum(f['par'] for f in saida),'caixa',[round(v) for v in (x0,y0,x1,y1)])
print('cores',cores.most_common(8)); print('operadores ignorados',desconhecidos)
