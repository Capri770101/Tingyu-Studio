"""Paint three original panoramas. Rebuild manually with Python, pillow and numpy."""
from pathlib import Path
import math as m
import random
import numpy as np
from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[1]
W, H = 2400, 1350
X = np.arange(W, dtype='f')[None,:]
Y = np.arange(H, dtype='f')[:,None]
rgb = lambda h: ImageColor.getrgb('#'+h)
rng = random.Random()
r, ri, pick = rng.uniform, rng.randint, rng.choice

def new(scene):
    global im, d, nr
    rng.seed(4029+scene)
    nr = np.random.default_rng(9932+scene)
    im = Image.new('RGB',(W,H))
    d = ImageDraw.Draw(im,'RGBA')

def grain(h,w):
    data = nr.standard_normal((h,w)).astype('f')
    return np.asarray(Image.fromarray(data).resize((W,H),Image.Resampling.BICUBIC))

def gradient(stops, lights):
    y,colors=zip(*stops)
    data=np.stack([np.interp(Y,y,l) for l in zip(*map(rgb,colors))],axis=2).astype('f')
    data=np.tile(data,(1,W,1))
    for x0,y0,rx,ry,col,amount in lights:
        weight=np.exp(-((X-x0)/rx)**2-((Y-y0)/ry)**2)*amount
        data+=(np.array(rgb(col),'f')-data)*weight[:,:,None]
    return data

def show(data):
    global im,d
    im=Image.fromarray(np.uint8(np.clip(data,0,255)))
    d=ImageDraw.Draw(im,'RGBA')

def finish(name):
    # Soft silkscreen fibres and speckles, consistent across the series.
    base=np.array(im,'f')
    noise=grain(H,W)*4.6 + grain(720,1240)*2.8 + grain(225,365)*1.8 + grain(31,38)*1.0
    show(base+noise[:,:,None]*np.clip(base.mean(axis=2)[:,:,None]/48,0.47,1.0))
    im.save(ROOT/'assets'/(name+'.webp'),quality=87,method=6)
    print(name,flush=True)

def poly(v,c,a=255): d.polygon(v,fill=rgb(c)+(int(a),))
def line(v,c,w=2,a=255): d.line(v,fill=rgb(c)+(int(a),),width=int(w))
def box(x,y,b,h,c,a=255): d.rectangle((x,y,x+b,y+h),rgb(c)+(int(a),))
def oval(x,y,rx,ry,c,a=255): d.ellipse((x-rx,y-ry,x+rx,y+ry),rgb(c)+(int(a),))
def ridge(points,scale=1,step=3):
    x=np.arange(points[0][0],points[-1][0]+1,step)
    y=np.interp(x,*zip(*points))
    for freq,amp in [(195,16),(70,7),(22,4),(7,2.1),(2,1.3)]:
        xs=np.arange(x[0]-1,x[-1]+freq+2,freq)
        y+=np.interp(x,xs,nr.normal(size=len(xs)))*amp*scale
    return list(zip(x.tolist(),y.tolist()))

def hill(points,c,end=H,rough=1):
    edges=ridge(points,rough)
    poly(edges+[(points[-1][0],end),(points[0][0],end)],c)
    return edges

def pine(x,y,h,c,lean=0):
    w=r(0.115,0.23)*h
    def pos(a):return (x+lean*a,y-h*a)
    line([pos(0),pos(1)],c,max(1,h*0.027))
    a=1
    while a>0.14:
        x1,y1=pos(a)
        for s in (-1,1):
            b=(1-a+0.08)**0.79*w*r(0.44,1.16)
            drop=r(0.012,0.05)*h
            if h<35:
                line([(x1,y1),(x1+s*b,y1+drop)],c,1)
                continue
            poly([(x1,y1-h*0.05),(x1+s*b*0.56,y1+drop*0.48),
                  (x1+s*b,y1+drop),(x1+s*b*0.6,y1+drop+2),
                  (x1+s*b*0.74,y1+drop*1.73),(x1,y1+drop*1.25)],c)
            if h>90:
                for _ in range(3):
                    t=r(0.24,0.95)
                    line([(x1+s*b*t,y1+drop*t),(x1+s*b*t*1.12,y1+drop*t-h*r(0.008,0.038))],c,1)
        a-=r(0.018,0.052)

def streak(x,y,w,h,c,a,slant=0):
    xs=np.arange(0,w,max(3,w/55))
    edge=np.maximum(0,np.sin(m.pi*xs/w))**0.79
    center=y+xs*slant + np.sin(6*xs/w)*h*0.19
    top=list(zip(x+xs,center-h*edge*nr.uniform(0.36,0.73,len(xs))))
    bot=list(zip(x+xs,center+h*edge*nr.uniform(0.25,0.48,len(xs))))
    poly(top+list(reversed(bot)),c,a)

def clouds(scene):
    # Horizontal wisps and scattered oblique bands of cloud.
    g=grain(7,6)*0.55+grain(24,10)*0.55+grain(61,20)*0.36+grain(150,58)*0.20+grain(350,130)*0.085
    g+=np.sin(X*0.0021+Y*0.012)*0.16
    field=np.array(im,'f')
    color=['bb727d','98baba','5c5786'][scene]
    opacity=np.clip((g-0.04)*2.9,0,1)*np.clip(1-abs(Y-430)/460,0,1)*0.34
    field+=(np.array(rgb(color),'f')-field)*opacity[:,:,None]
    show(field)
    for _ in range(34):
        x,y=r(-600,2450),r(90,740)
        w=r(120,815)
        h=r(5,33)
        if scene==0:
            c=pick(['ffc799','ffb083','fed098','fda180','e78673']) if y>390 else pick(['557b94','f39e8f','e58c82'])
        else: c=pick(['c7dfce','dad9b6']) if scene==1 else pick(['8583b3','706ab0'])
        for j in range(ri(4,15)):
            streak(x+r(-w*0.15,w*0.65),y+r(-h,h),r(0.14,0.8)*w,r(0.04,0.8)*h,c,r(17,108),-0.023)
    if scene!=0:return
    for x,y,w,h in [(1680,280,950,124),(2075,420,550,110),(580,474,580,38),(1175,623,412,18),(945,382,345,23),(-355,175,1260,130)]:
        for i in range(58):
            f=r(0,1)
            xx=x+f*w
            yy=y-m.sin(f*m.pi)*h*r(0,0.82)-f*36
            l=r(0.1,0.5)*w
            t=r(0.04,0.38)*h
            streak(xx,yy+t*0.33,l,t,'ffb782',r(60,177),-0.031)
            streak(xx+2,yy,l,t,'df7772' if y<400 else 'f29375',r(65,181),-0.031)

def sea(start,palette,colors,x0,glow):
    base=np.array(im,'f')
    data=gradient(palette,[])
    height=np.maximum(Y-start,0)/(H-start)
    wash=grain(390,53)+grain(178,23)*0.71+grain(64,9)*0.43
    data+=wash[:,:,None]*(4.0+height[:,:,None]*4.7)
    light=np.exp(-((X-x0)/(130+height*350))**2)*np.clip(1-height*1.23,0,1)**2
    data+=(np.array(rgb(glow),'f')-data)*light[:,:,None]*0.65
    base[start:]=data[start:]
    show(base)
    for i in range(4500):
        v=r(0,1)**1.75
        y=start+v*(H-start)
        x=r(-120,W)
        w=r(3,55)*(0.39+v*2.55)
        h=r(0.3,2.6)*(0.58+v*1.98)
        c=pick(colors)
        if i%4==0:streak(x,y,w,h,c,r(18,72))
        else:line([(x,y),(x+w,y+r(-1,1))],c,max(h,1),r(9,74))
    for i in range(780):
        v=r(0,1)**1.86
        y=start+v*(H-start)*0.99
        x=rng.gauss(x0+17*m.sin(y*0.05),62+v*133)
        w=r(2,64)*(0.72+v)
        a=(1-v)**1.25*r(65,250)*m.exp(-abs(x-x0)/(200+120*v))
        line([(x-w*0.5,y),(x+w*0.5,y)],glow,r(1,4),a)

def cliff(points,level,c,light,shade,greens,water):
    # Eroded faces with long intersecting lithographic facets.
    ed=ridge(points,0.60,3)
    start=points[0][0]
    poly(ed+[(W,level+8),(start,level+5)],c)
    for x,y in ed[::3]:
        top=y
        if top>level-8: continue
        depth=level-y
        h=r(0.16,1.15)*depth
        w=r(13,83)
        b=pick([shade,shade,c,light])
        poly([(x,y),(x+w*0.8,y+r(6,20)),(x+w*0.7,y+h*0.4),
             (x+w*0.3,min(y+h,level)),(x-0.45*w,min(y+h*1.2,level)),(x+2,y+h*0.29)],b,r(42,181))
        if h>38:
            line([(x,y+6),(x+r(-16,4),y+h*0.36)],light,r(1,4),r(80,180))
    for x,y in ed:
        for i in range(3):
            if y<level-12:
                oval(x+r(-2,3),y+r(-5,5),r(3,16),r(1,10),pick(greens),r(100,230))
    for i in range(430):
        x=r(start-90,W)
        t=(x-start)/(W-start)
        y=level+r(-3,5)+r(0,1)**2*max(5,65+130*t)
        line([(x,y),(x+r(2,108),y+r(-1,1))],pick([water,shade,c]),r(1,6),r(45,164))

def house(x,y,w,h,c='f8c18b',roof='9b4e40'):
    box(x,y-h,w,h,c)
    box(x+w*0.64,y-h,w*0.36,h,'613c3b')
    poly([(x+w*0.64,y-h),(x+w*0.82,y-h*1.73),(x+w,y-h)],'784c3d')
    poly([(x-6,y-h+2),(x+w*0.17,y-h*1.73),(x+w*0.84,y-h*1.73),(x+w*0.64+3,y-h+2)],roof)
    line([(x-6,y-h+2),(x+w*0.64+3,y-h+2)],'443638',4)
    box(x+w*0.16,y-h*1.78,7,h*0.42,roof)
    for f in (0.13,0.42,0.79):
        box(x+w*f,y-h*0.67,8,13,'493c39')
        box(x+w*f+1,y-h*0.66,5,10,'ffe3a5')

def beacon(x,y):
    # Tapered masonry, two vermilion belts and a cast iron gallery.
    h=236
    for t1,t2,clr,sh in [(0,0.21,'fcd8a1','9c6b56'),(0.21,0.37,'dc4932','7c3240'),(0.37,0.61,'ffe4b4','a36d59'),(0.61,0.77,'e85036','82333b'),(0.77,1,'ffdfac','a7755b')]:
        a,b=38-18*t1,38-18*t2
        y1,y2=y-h*t1,y-h*t2
        poly([(x-a,y1),(x-b,y2),(x+b,y2),(x+a,y1)],clr)
        poly([(x-a*0.72,y1),(x-b*0.72,y2),(x-b*0.44,y2),(x-a*0.44,y1)],'fff0ab',85)
        poly([(x+a*0.1,y1),(x+b*0.1,y2),(x+b,y2),(x+a,y1)],sh)
        poly([(x+a*0.68,y1),(x+b*0.68,y2),(x+b,y2),(x+a,y1)],'312938',83)
    for i in [43,116,199]:
        box(x-11,y-i,7,14,'48383a')
    box(x-12,y-26,16,26,'432f33')
    y-=h
    poly([(x-39,y-3),(x+39,y-3),(x+21,y+17),(x-21,y+17)],'553337')
    box(x-42,y-7,84,8,'312733')
    box(x-23,y-54,46,48,'21303c')
    for j in range(3):box(x-19+j*14,y-47,11,34,'ffe778')
    poly([(x-32,y-54),(x-18,y-72),(x,y-80),(x+18,y-72),(x+32,y-54)],'342838')
    poly([(x-32,y-54),(x-18,y-72),(x,y-80),(x-5,y-54)],'b44533')
    box(x-35,y-55,70,4,'222538')
    line([(x,y-78),(x,y-107)],'232b32',3)
    oval(x,y-92,4,4,'2f2d33')
    for i in range(-4,5):line([(x+i*10,y-26),(x+i*10,y)],'342c32',2)
    line([(x-42,y-26),(x+42,y-26)],'2f2c35',3)
    for a in range(40,4,-1): oval(x-8,y-32,a,a,'ffcc4c',3)
    oval(x-8,y-32,7,7,'fffddc')

def birds(x0,y0,count,c):
    for i in range(count):
        x=x0+r(-178,163)
        y=y0+r(-73,73)
        size=r(9,23)
        angle=r(-0.35,0.37)
        a=r(0.2,0.66)
        s=[(-1,-a),(-0.55,-a+0.02),(-0.04,-0.06),(0.43,-a*0.94),(0.99,-a*0.83),(0.52,-a*0.56),(0.05,0.15),(-0.39,-a*0.53)]
        poly([(x+xx*size,y+(yy+angle*xx)*size) for xx,yy in s],c,215)

def coast():
    new(0)
    show(gradient([(0,'17405c'),(212,'327794'),(432,'7d9ba9'),(602,'ed8f77'),(790,'ffb16b'),(990,'ffce76')],
        [(1490,689,980,570,'ff9474',0.48),(1450,661,410,310,'ffbd69',0.84),(1450,645,206,200,'ffcf7e',0.8)]))
    clouds(0)
    oval(1452,640,116,116,'fff1ad')
    for i in range(5):
        streak(1230+r(-15,160),686+i*10,r(258,560),r(2,8),'ffc26e',111)
    hill([(0,385),(130,513),(306,522),(362,605),(618,680),(790,649),(881,697),(1051,721),(1228,795),(1410,858),(1530,870),(1750,769),(1940,781),(2200,610),(2400,500)],'b26c68',915,0.9)
    hill([(0,544),(251,651),(487,661),(607,751),(695,768),(774,725),(932,796),(1180,837),(1210,867),(1428,880),(1530,864),(1660,847),(1920,719),(2220,630),(2400,655)],'82606a',909,0.74)
    hill([(0,580),(248,681),(362,731),(450,762),(608,778),(800,809),(929,870),(1140,878),(1530,893),(1800,836),(2120,697),(2400,677)],'484e65',904,0.62)
    sea(870,[(870,'ffab66'),(920,'c9796c'),(989,'646175'),(1117,'28546b'),(1350,'0d293e')],['ffc181','ffc58c','314862','13374d','63949b'],1452,'ffe183')
    for x,y,w in [(170,872,575),(940,892,230),(1310,883,90),(1540,885,142)]:
        hill([(x,y),(x+w*0.3,y-r(10,22)),(x+w*0.75,y-r(6,17)),(x+w,y)],'4a495b',y+2,0.32)
    ed=hill([(0,663),(120,675),(280,795),(405,827),(477,885),(660,906),(748,944)],'21394c',948,0.81)
    for x,y in ed:
        if x<452:pine(x,y+4,r(11,68),'1c394b',r(-9,0))
    for i in range(240):
        x=r(0,749)
        y=r(947,1001)
        line([(x,y),(x+r(4,82),y)],pick(['102839','376070','dd8e79']),r(1,4),r(48,130))
    for cx,y,w,h in [(0,1023,340,50),(522,1050,156,32),(806,990,98,13),(1297,952,68,7),(1516,993,133,18),(2149,1136,365,65)]:
        hill([(cx,y),(cx+w*0.26,y-h),(cx+w*0.68,y-h*0.89),(cx+w,y)],'1d3544',y+3,0.34)
    cliff([(1560,976),(1615,925),(1672,905),(1703,833),(1769,803),(1802,723),(1876,710),(1955,741),(2005,733),(2238,662),(2400,557)],995,'253648','85504b','102839',['704538','513830','b45333','392f31'],'db9a78')
    house(1928,733,103,38)
    house(2023,721,68,26,'eabab0')
    for j in range(14):
        x=1726+j*22
        y=751+max(0,1812-x)*0.69+10*m.sin(j*0.6)
        line([(x,y),(x,y-24)],'3a3230',3)
        if j:line([prev,(x,y-19)],'372f31',2)
        prev=x,y-19
    beacon(1862,720)
    for i in range(5):
        x=2076+i*66
        y=710-i*33
        line([(x,y),(x,y-87)],'343135',4)
        line([(x-9,y-79),(x+9,y-79)],'343135',3)
        if i:line([prev,(x-37,y-59),(x,y-79)],'363138',2)
        prev=x,y-79
    for i in range(112):
        x=r(2115,2420)
        y=742-(x-2115)*0.55
        pine(x,y,r(28,92)+(x-2115)*0.31,'1b3039',r(-27,-5))
    # A small sail catching the last sunlight.
    x,y=1176,946
    poly([(x-39,y),(x+49,y),(x+32,y+11),(x-27,y+11)],'352f3c')
    line([(x,y),(x,y-94)],'452939',3)
    poly([(x-3,y-85),(x-38,y-7),(x-3,y-14)],'e89255')
    poly([(x+3,y-77),(x+31,y-9),(x+3,y-11)],'ffdd9c')
    for i in range(13):
        y0=y+14+r(0,38)
        line([(x+r(-28,0),y0),(x+r(2,36),y0)],'ffbb79',2,115)
    birds(1129,495,7,'3c3341')
    near=hill([(0,1030),(126,1058),(218,1132),(355,1160),(422,1221),(754,1330),(858,1402),(1510,1410),(1650,1360),(1757,1271),(1944,1232),(2108,1146),(2210,1039),(2399,987),(2410,988)],'0b202b',H+40,0.86)
    for x,y in near:
        if x>2060 or x<280:
            h=r(19,67)+max(0,(x-2220)*0.83,(187-x)*0.7)
            pine(x,y+19,h,'0b202b',-h*0.117)
    finish('coast')


def forest():
    new(1)
    show(gradient([(0,'285063'),(358,'699693'),(650,'d2c899'),(970,'dee1c2'),(1350,'609584')],
                  [(1535,446,670,560,'ffdfa2',0.71),(1520,415,241,195,'ffe9bc',0.53)]))
    clouds(1)
    oval(1550,447,87,87,'fff0c1',230)
    for i in range(15):
        streak(1190+r(0,210),460+r(-16,98),r(220,650),r(3,18),'ffedca',85)
    for layer in range(5):
        col=['9da997','779b8e','4f8179','285d5c','17424a'][layer]
        edge=[]
        for x in range(0,2551,110):
            a=x/2400
            y=641+layer*79-abs(a-.62)*(585+70*layer)+86*m.sin(a*11+layer*0.89)+r(-33,25)
            if layer==4: y+=max(0,1-abs(a-.62)*2.5)*130
            edge.append((x,y))
        ed=hill(edge,col,1130,0.53)
        for x,y in ed[::2]:
            h=r(9,24)*(1+layer*0.91)
            pine(x,y+5,h,col,-0.047*h)
        field=np.array(im,'f')
        u=Y-630-70*layer+65*np.cos(X*0.004+layer)
        mask=np.clip(0.71+grain(36,6)*0.18+grain(134,23)*0.04,0,1)*np.exp(-(u/103)**2)
        field+=(np.array(rgb('d2e3cb'),'f')-field)*mask[:,:,None]
        show(field)
    birds(1355,387,5,'3d5455')
    sea(916,[(916,'b7d2b9'),(981,'79aaa0'),(1103,'437e78'),(1350,'153441')],
        ['ffe2aa','1a5b5e','8ccabe','dce4bf','214e56'],1551,'ffdc9c')
    # The steep side of the lake and a little shelter among the firs.
    ed=hill([(0,674),(384,725),(770,865),(960,940),(1180,990)],'163847',996,0.52)
    for x,y in ed[::3]:
        h=r(55,155)*max(.13,1.43-x/862)
        pine(x,y+16,h,'153c45',-4)
    ed=hill([(1580,977),(1665,940),(1807,910),(1984,915),(2091,880),(2268,748),(2406,706)],'173e41',982,0.63)
    for x,y in ed[::3]:
        h=r(28,135)*min(2.4,max(.4,(x-1550)/220))
        pine(x,y+13,h,'193c3f',-h*0.04)
    for i in range(180):
        x=r(1660,2400)
        y=985+r(0,125)**1.04
        line([(x,y),(x+r(5,75),y)],'132f31',r(1,5),r(13,123))
    for x,h in [(2060,486),(2119,342),(1664,228),(2208,551)]:
        pine(x,916,h,'123539',-h*.038)
    house(1747,914,186,79,'bc6e40','cd562f')
    poly([(1864,830),(1901,765),(1942,839),(1931,840),(1901,793),(1870,842)],'391f23')
    for i in range(13):
        line([(1747,838+i*6),(1864,838+i*6)],'553933',2,110)
    for x in [1764,1811,1891]:
        box(x,854,23,34,'633525')
        box(x+2,856,19,30,'ffcf69')
        line([(x+12,855),(x+12,887)],'6f4326',2)
        line([(x,871),(x+20,871)],'6f4326',2)
        for a in range(4,61,2):oval(x+10,873,a,a,'ffad28',2)
        for j in range(36):
            y=987+r(0,110)
            line([(x+r(-20,5),y),(x+r(6,24),y)],'fcb854',r(1,4),r(55,162))
    for i in range(10):
        t=i/10
        x=1780-105*t
        y=917+80*t
        line([(x-20-i,y),(x+20+i,y)],'472e24',6)
    for i in range(400):
        x=r(1660,2030)
        y=r(916,965)
        oval(x,y,ri(2,10),ri(1,4),pick(['7a732e','dca741','22433b','ae7225']),104)
    for i in range(16):
        x=1775-i*4+11*m.sin(i/2.8)
        y=774-i*10
        oval(x,y,8+i,21,'ecead2',22)
    for x,y,h in [(0,1340,1430),(212,1283,1120),(361,1185,756),(470,1250,590),
                  (2380,1280,1340),(2250,1231,836),(2157,1254,643),(2080,1330,403)]:
        pine(x,y,h,'0c2b32',-0.038*h)
    hill([(0,949),(510,1131),(1000,1380),(1610,1410),(1870,1280),(2060,1203),(2404,1026)],'0e2b31',H+100,1.24)
    finish('forest')


def dunes():
    new(2)
    show(gradient([(0,'101937'),(280,'23316a'),(620,'5c5198'),(870,'c9899b'),(1045,'f7aa80'),(1350,'5a487e')],
                  [(1650,420,440,448,'5bc4f9',0.48),(1623,444,246,214,'b6e3f8',0.75)]))
    neb=grain(7,6)*0.39+grain(16,13)*0.29+grain(50,74)*0.14+grain(140,91)*0.09
    a=np.exp(-((X+Y*1.43-1720)/324)**2)*np.clip(neb+0.41,0,1)
    show(np.array(im,'f')+a[:,:,None]*np.array([26,27,47],'f'))
    for i in range(3820):
        x=r(0,W)
        y=r(0,870)
        rad=0.2+r(0,1)**8*2.23
        alpha=ri(47,230)*(1-y/1249)
        if i%3 and abs(x+y*1.43-1720)>420:continue
        oval(x,y,rad,rad,pick(['fff4ca','b9e4fc','fffffe']),alpha)
        if ri(0,105)==0:
            oval(x,y,9,9,'bceaff',28)
            line([(x-7,y),(x+7,y)],'e5efff',2,178)
            line([(x,y-9),(x,y+9)],'e5efff',2,178)
    clouds(2)
    oval(1622,441,122,122,'ffefd9')
    for i in range(60):
        x,y=r(-100,100),r(-100,100)
        rad=r(2,23)
        if x*x+y*y<(117-rad)**2:oval(1622+x,441+y,rad,rad*.71,'e7bfc7',r(11,55))
    for j in range(16):
        streak(1414+r(-56,145),533+r(-14,92),r(212,670),r(4,21),'a5a2d1',117,-0.042)
    for j in range(4):
        pts=[(x,753+48*j-154*abs(m.sin(0.002*x+0.88*j))+r(-81,21)) for x in range(0,W+130,110)]
        hill(pts,['9a779f','7f6d98','675f91','4e5388'][j],1100,1.1)
    for x,y,h,w in [(1905,837,236,154),(2021,809,310,126),(2116,833,392,116),(447,860,205,244),(2301,837,438,198)]:
        points=[(x-w,y),(x-w*0.59,y-45),(x-w*0.44,y-h*.91),(x-w*.3,y-h),(x+w*.26,y-h*.94),(x+w*.34,y-h*.33),(x+w*.86,y)]
        hill(points,'4d4372',882,0.45)
        poly([(x-w*.59,y-45),(x-w*.44,y-h*.91),(x-w*.3,y-h),(x-w*.27,y-h*.43),(x,y)],'dd8a93',176)
        for _ in range(17):
            xx=x+r(-.32,.29)*w
            line([(xx,y-h*r(.7,.91)),(xx-5,y-r(35,68))],pick(['2d355f','99668f']),r(2,6),90)
    # Interlocking windward and lee faces of the dunes.
    for j,(y,amp,phase,c1,c2) in enumerate([(831,65,2.5,'eea183','a25d83'),(915,75,0,'d57978','754b7c'),
                      (984,103,-2.04,'ffb079','a05872'),(1096,98,1.28,'b55b72','593e70'),(1247,132,-.87,'694070','272952')]):
        xs=np.arange(0,W+2,2)
        ys=y+amp*np.sin(xs*.0043+phase)+amp*.26*np.cos(xs*.008+phase)
        alts=ys+amp*(0.23+.22*np.sin(xs*.0043+phase+.34))*(1.15+j*.23)
        poly(list(zip(xs,ys))+[(W,H),(0,H)],c1)
        poly(list(zip(xs,alts))+[(W,H),(0,H)],c2)
        line(list(zip(xs,ys)),'f5bc9c',2,160)
        for i in range(355):
            k=ri(0,len(xs)-50)
            pts=[(xs[ii],ys[ii]*.32+alts[ii]*.68+r(-.75,.75)+m.sin(i)*9) for ii in range(k,k+ri(6,50))]
            line(pts,c2,1,r(38,124))
    # An observatory with a brass dome.
    x,y=1638,914
    box(x-89,y-62,176,88,'40335f')
    box(x-15,y-62,101,86,'2a274c')
    for dx in range(-74,78,25):
        box(x+dx,y-45,8,23,'fba870')
    d.pieslice((x-79,y-144,x+79,y+13),180,360,fill=rgb('332953'))
    d.pieslice((x-74,y-144,x+65,y+13),180,264,fill=rgb('995376'))
    d.pieslice((x-74,y-144,x+39,y+13),180,254,fill=rgb('ea9075'))
    for a in [43,57,73]:d.arc((x-a,y-144,x+a,y+12),180,359,fill=rgb('2b2852'),width=2)
    box(x-84,y-68,166,8,'232640')
    line([(x+5,y-132),(x+5,y-178)],'282349',3)
    oval(x+5,y-178,4,4,'ffad70')
    for x0 in range(1760,2125,91):
        y0=923+23*m.sin(x0*.03)
        line([(x0,y0),(x0,y0-111)],'2e2548',4)
        line([(x0-8,y0-98),(x0+9,y0-98)],'2e2548',3)
        if x0>1760:line([(x0,y0-98),(x0-40,y0-77),old],'2e2548',2)
        old=x0,y0-98
    xs=np.arange(W+1)
    ys=1030+82*np.sin(xs*.0049+2)+43*np.sin(xs*.0021)
    poly(list(zip(xs,ys))+[(W,H),(0,H)],'3c3460')
    line(list(zip(xs,ys)),'ed957d',3,211)
    for i in range(2):
        ys=1208+i*73+131*np.sin(xs*.0032+i*2.0)+40*np.sin(xs*.0052)
        poly(list(zip(xs,ys))+[(W,H),(0,H)],['2e2850','181d39'][i])
    finish('dunes')


if __name__ == '__main__':
    coast()
    forest()
    dunes()
