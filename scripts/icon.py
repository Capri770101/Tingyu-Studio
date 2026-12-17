"""Draw the tray and desktop icon. Requires Pillow."""
from pathlib import Path
from PIL import Image,ImageDraw
import math
out=Path(__file__).resolve().parents[1]/'assets'
im=Image.new('RGBA',(1024,1024))
draw=ImageDraw.Draw(im)
draw.rounded_rectangle((24,24,1000,1000),236,fill='#123744',outline='#355460',width=12)
draw.ellipse((241,200,783,742),fill='#ffb074')
draw.ellipse((317,276,707,666),fill='#ffe5af')
def wave(y):
    return [(i,y+int(53*math.sin((i-512)*math.pi/355))) for i in range(154,871)]
draw.polygon(wave(536)+[(870,826),(154,826)],fill='#123744')
for y,col in [(580,'#fff2d6'),(725,'#87cbc1')]:
    line=wave(y)
    draw.line(line,fill=col,width=65)
    for x,v in [line[0],line[-1]]:
        draw.ellipse((x-32,v-32,x+32,v+32),fill=col)
im=im.resize((512,512), Image.Resampling.LANCZOS)
im.save(out/'icon.png')
im.save(out/'icon.ico',sizes=[(n,n) for n in (16,20,24,32,40,48,64,96,128,256)])
