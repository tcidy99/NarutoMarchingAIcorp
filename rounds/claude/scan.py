import re,sys
s=open(r'D:\Roy\NarutoMarching\agent合作\S26远征模拟器_1.08_按图施工.html',encoding='utf8').read()
print(len(s))
for m in re.finditer(r'<script[^>]*>',s): print(m.start(),m.group()[:100])
for m in re.finditer(r'</script>',s): print('end',m.start())
