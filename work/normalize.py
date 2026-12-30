from pypdf import PdfReader,PdfWriter
from pypdf.generic import DecodedStreamObject,NameObject
import unicodedata as ud,re,sys
from pathlib import Path
raw=Path('work/plan-raw.pdf')
dest=Path('outputs/ThinkBeyond-Plan.pdf')
doc=PdfWriter(clone_from=PdfReader(raw))
counts=[0,0]
more=str.maketrans('⻚⻜⻓⻅⻆⻬⻛⻋','页飞长见角齐风车')
def remap(n):
    if 0x2e80<=n<=0x2fdf:
        t=ud.normalize('NFKC',chr(n)).translate(more)
        if t!=chr(n) and len(t)==1:
            counts[0]+=1
            return ord(t)
    return n
def bfchar(m):
    return re.sub(r'(<[0-9a-fA-F]+>\s*<)([a-fA-F0-9]{4})(>)',lambda z:z[1]+f'{remap(int(z[2],16)):04X}'+z[3],m[0])
def bfrange(m):
    rows=m[1].strip().splitlines()
    out=[]
    for row in rows:
        ids=re.fullmatch(r'\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]{4})>\s*',row)
        if not ids:
            out.append(row)
            continue
        a,b,v=[int(x,16) for x in ids.groups()]
        if v>0x2fdf or v+b-a<0x2e80:out.append(row);continue
        width=len(ids[1])
        for i in range(a,b+1):
            x=format(i,'0%dx'%width)
            out.append(f'<{x}> <{x}> <{remap(v+i-a):04X}>')
    return '\n'.join(f'{len(out[i:i+96])} beginbfrange\n'+'\n'.join(out[i:i+96])+'\nendbfrange' for i in range(0,len(out),96))
seen=set()
for p in doc.pages:
    for x in p['/Resources'].get('/Font',{}).get_object().values():
        f=x.get_object()
        if '/ToUnicode' not in f or id(f) in seen: continue
        seen.add(id(f))
        s=f['/ToUnicode'].get_data().decode('latin1')
        text=re.sub(r'beginbfchar(.*?)endbfchar',bfchar,s,flags=re.S)
        text=re.sub(r'\d+\s+beginbfrange\s+(.*?)\s*endbfrange',bfrange,text,flags=re.S)
        if text!=s:
            st=DecodedStreamObject()
            st.set_data(text.encode('latin1'))
            f[NameObject('/ToUnicode')]=doc._add_object(st.flate_encode())
            counts[1]+=1
print('mapped characters/streams',counts)
doc.write(dest)
orig=''.join([p.extract_text() for p in PdfReader(raw).pages]).translate(more)
fixed=''.join([p.extract_text() for p in PdfReader(dest).pages])
print('text equivalence',ud.normalize('NFKC',orig)==ud.normalize('NFKC',fixed),'residuals',len(re.findall(r'[\u2e80-\u2fdf]',fixed)))
assert ud.normalize('NFKC',orig)==ud.normalize('NFKC',fixed)

