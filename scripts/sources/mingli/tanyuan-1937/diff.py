import re,sys,difflib
J=open('/Users/gavin/work/hexagram/scripts/sources/mingli/tanyuan.txt').read().split('\n')
def norm(s): return re.sub(r'[\s　。，、：；．.,:;！？「」《》“”‘’（）()\-—…]','',s)
mine=''.join(open(f'{sys.argv[1]}/pilot-p{p}.s.txt').read() for p in (32,33))
mine2=open(f'{sys.argv[1]}/pilot-p39.s.txt').read()
jb1='\n'.join(J[17:32]); jb1=jb1[:jb1.index('属阴。《协纪')+3]; jb2='\n'.join(J[int(sys.argv[2])-1:int(sys.argv[3])])
for a,b,name in ((mine,jb1,'p32-33'),(mine2,jb2,'p39')):
  A=norm(a); B=norm(b)
  sm=difflib.SequenceMatcher(None,A,B,autojunk=False)
  print('==',name,len(A),len(B),round(sm.ratio(),3))
  for op,i1,i2,j1,j2 in sm.get_opcodes():
    if op!='equal': print(op, repr(A[max(0,i1-6):i1])+'['+A[i1:i2]+'→'+B[j1:j2]+']'+repr(A[i2:i2+6]))
