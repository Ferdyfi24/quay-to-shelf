"""Turns the OpenStreetMap extract into a small road graph the game can drive on.
Dual carriageways are merged by drawing every road wide and taking the centre line of the result.
Real metres in, real metres out; the game scales the result by 1:5."""
import json, math, collections, sys
import numpy as np, networkx as nx
from skimage.draw import line as ln
from skimage.morphology import skeletonize, disk
from scipy.ndimage import binary_dilation
from scipy import ndimage as ndi
D=json.load(open('map/osm.json')); N=D['names']; F=D['feats']
X0,X1,Z0,Z1=-4100,3900,-4500,5500; P=8.0                                  # metres per pixel
W,H=int((X1-X0)/P),int((Z1-Z0)/P)
WID={2:52,3:46,4:44,5:16}
def px(p): return (p[0]-X0)/P,(p[1]-Z0)/P
mask=np.zeros((H,W),bool); cls=np.full((H,W),9,int)
for c in (5,4,3,2):
    m=np.zeros((H,W),bool)
    for k,a,nm,pts in F:
        if k!=c or a&64: continue
        for p,q in zip(pts,pts[1:]):
            (x0,y0),(x1,y1)=px(p),px(q)
            if max(x0,x1)<-20 or min(x0,x1)>W+20 or max(y0,y1)<-20 or min(y0,y1)>H+20: continue
            rr,cc=ln(int(round(y0)),int(round(x0)),int(round(y1)),int(round(x1))); ok=(rr>=0)&(rr<H)&(cc>=0)&(cc<W); m[rr[ok],cc[ok]]=True
    m=binary_dilation(m,structure=disk(max(1,int(round(WID[c]/2/P))))); mask|=m; cls[m]=np.minimum(cls[m],c)
lab,nl=ndi.label(~mask); sz=np.bincount(lab.ravel()); mask|=(sz[lab]<9000/P/P)&(lab>0); sk=skeletonize(mask)
# pixel graph -> nodes at junctions and ends, edges along the pixels between them
ys,xs=np.nonzero(sk); S=set(zip(ys.tolist(),xs.tolist())); nb8=[(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
def nbs(p):
    a=[(p[0]+d[0],p[1]+d[1]) for d in nb8 if (p[0]+d[0],p[1]+d[1]) in S]
    # drop diagonals that are already reached through a straight neighbour
    st=[q for q in a if q[0]==p[0] or q[1]==p[1]]
    return st+[q for q in a if q not in st and not any(abs(q[0]-s[0])+abs(q[1]-s[1])==1 for s in st)]
adj={p:nbs(p) for p in S}
for p,l in adj.items():
    for q in l:
        if p not in adj[q]: adj[q].append(p)
key={p for p in S if len(adj[p])!=2}; G=nx.MultiGraph(); seen=set()
for p in key: G.add_node(p)
for p in key:
    for q in adj[p]:
        if (p,q) in seen: continue
        path=[p,q]; seen.add((p,q)); a,b=p,q
        while b not in key:
            n=[r for r in adj[b] if r!=a]
            if not n: break
            a,b=b,n[0]; path.append(b)
        seen.add((path[-1],path[-2])); G.add_node(b); G.add_edge(p,b,path=[(X0+(x+.5)*P,Z0+(y+.5)*P) for y,x in path])
pos={p:(X0+(p[1]+.5)*P,Z0+(p[0]+.5)*P) for p in G.nodes}
L=lambda t:sum(math.dist(a,b) for a,b in zip(t,t[1:]))
# merge nodes closer than R into one junction
def merge(G,pos,R):
    U=nx.Graph(); U.add_nodes_from(G.nodes)
    for a,b,d in G.edges(data=True):
        if a!=b and L(d['path'])<R: U.add_edge(a,b)
    rep={}; np_={}
    for comp in nx.connected_components(U):
        comp=list(comp); r=comp[0]; w=[max(1,G.degree(c)) for c in comp]; np_[r]=(sum(pos[c][0]*k for c,k in zip(comp,w))/sum(w),sum(pos[c][1]*k for c,k in zip(comp,w))/sum(w))
        for c in comp: rep[c]=r
    M=nx.MultiGraph(); M.add_nodes_from(np_)
    for a,b,d in G.edges(data=True):
        ra,rb=rep[a],rep[b]
        if ra==rb and L(d['path'])<R*3.2: continue
        pa=d['path']; 
        if math.dist(pa[0],pos[a])>math.dist(pa[-1],pos[a]): pa=pa[::-1]
        M.add_edge(ra,rb,path=[np_[ra]]+pa[1:-1]+[np_[rb]])
    return M,np_
def prune(G,minlen):
    ch=True
    while ch:
        ch=False
        for n in [n for n in G.nodes if G.degree(n)==1]:
            if n not in G: continue
            e=list(G.edges(n,keys=True,data=True))[0]; x,z=pos[n]; edge=x<X0+90 or x>X1-90 or z<Z0+90 or z>Z1-90
            if L(e[3]['path'])<minlen and not edge: G.remove_node(n); ch=True
def join(G):
    for n in list(G.nodes):
        if n in G and G.degree(n)==2 and G.number_of_edges(n,n)==0:
            es=list(G.edges(n,keys=True,data=True)); (a,b,k1,d1),(c,e,k2,d2)=es
            if b==e and b!=n and False: continue
            p1=d1['path']; p2=d2['path']
            if math.dist(p1[-1],pos[n])>math.dist(p1[0],pos[n]): p1=p1[::-1]
            if math.dist(p2[0],pos[n])>math.dist(p2[-1],pos[n]): p2=p2[::-1]
            if b==n or e==n: continue
            G.remove_node(n); G.add_edge(b,e,path=p1+p2[1:])
prune(G,150); G,pos=merge(G,pos,95); prune(G,190); join(G); G,pos=merge(G,pos,95); prune(G,190); join(G)
G.remove_nodes_from([n for n in list(G.nodes) if G.degree(n)==0])
comp=max(nx.connected_components(G),key=len); G=G.subgraph(comp).copy()
print('nodes',G.number_of_nodes(),'edges',G.number_of_edges(),'km',round(sum(L(d['path']) for *_,d in G.edges(data=True))/1000,1))
# class and name of every edge from the nearest OSM ways
segs=[]
for k,a,nm,pts in F:
    if 2<=k<=5 and not a&64:
        for p,q in zip(pts,pts[1:]): segs.append((p[0],p[1],q[0],q[1],k,nm))
sg=np.array(segs,float)
def near(x,z):
    ax,az,bx,bz=sg[:,0],sg[:,1],sg[:,2],sg[:,3]; dx,dz=bx-ax,bz-az; t=np.clip(((x-ax)*dx+(z-az)*dz)/np.maximum(1e-6,dx*dx+dz*dz),0,1); return np.hypot(ax+t*dx-x,az+t*dz-z)
def dp(p,t):
    if len(p)<3: return p
    a,b=np.array(p[0]),np.array(p[-1]); q=np.array(p); d=b-a; l=np.hypot(*d); dist=np.abs(d[0]*(q-a)[:,1]-d[1]*(q-a)[:,0])/l if l>1 else np.hypot(*(q-a).T); i=int(dist.argmax())
    return dp(p[:i+1],t)[:-1]+dp(p[i:],t) if dist[i]>t else [p[0],p[-1]]
out={'nodes':[],'edges':[]}; ix={n:i for i,n in enumerate(G.nodes)}
for n in G.nodes: out['nodes'].append([round(pos[n][0]),round(pos[n][1])])
for a,b,d in G.edges(data=True):
    pa=d['path']
    if math.dist(pa[0],pos[a])>math.dist(pa[-1],pos[a]): pa=pa[::-1]
    pa=[pos[a]]+pa[1:-1]+[pos[b]]; vote=collections.Counter(); nv=collections.Counter(); m=max(3,int(L(pa)/60))
    for i in range(1,m):
        q=pa[int(i*(len(pa)-1)/m)]; dd=near(*q); j=np.argsort(dd)[:6]
        for u in j:
            if dd[u]<70: vote[int(sg[u,4])]+=1/(12+dd[u]); nv[int(sg[u,5])]+=1/(12+dd[u])
    c=min(vote,key=lambda k:(-vote[k],k)) if vote else 5; nm=nv.most_common(1)[0][0] if nv else 0
    if nm==0 and len(nv)>1: nm=nv.most_common(2)[1][0]
    out['edges'].append({'a':ix[a],'b':ix[b],'c':c,'n':N[nm],'p':[[round(x),round(z)] for x,z in dp(pa,10)]})
json.dump(out,open('map/graph0.json','w'),ensure_ascii=False)
print(collections.Counter(e['c'] for e in out['edges']))
