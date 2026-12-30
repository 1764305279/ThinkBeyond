from pypdf import PdfReader
from PIL import Image,ImageStat,ImageChops
from pathlib import Path
import re,sys
sys.stdout.reconfigure(encoding="utf-8")
pdf=PdfReader("outputs/ThinkBeyond-Plan.pdf")
assert len(pdf.pages)==22
words=[]
errors=[]
for i,p in enumerate(pdf.pages,1):
    t=p.extract_text() or ''
    words.append(t)
    flat=re.sub(r'\s+','',t)
    img=Image.open(f"work/tmp/pdfs/page-{i:02d}.png").convert('RGB')
    w,h=img.size
    stats=ImageStat.Stat(img)
    y=int(814*h/870)
    rect=img.crop((int(60*w/1320),y-8,int(1250*w/1320),y-3))
    sd=max(ImageStat.Stat(rect).stddev)
    if i>1 and (sd>10 or 'ThinkBeyond' not in flat or f'{i:02d}/22' not in flat): errors.append(i)
    if '�' in t or 'XXTOTAL' in t or 'undefined' in t: errors.append(i)
    print(i,len(flat), flat[:29], 'body contrast',round(max(stats.stddev)), 'clearance',round(sd,1))
joined=re.sub(r'\s+','',''.join(words))
print('unexpected pages',errors)
for k in ['思无界ThinkBeyond','思无界，造万物','星屿邮差','AI游戏创作引擎','有效二创作品数','72人周','30位创作者','自动回放','GameSpec','允许二创','12周']:
    print(k,joined.count(k),end=' | ')
Path('work/proof.txt').write_text('\n\n'.join(words),encoding='utf-8')

