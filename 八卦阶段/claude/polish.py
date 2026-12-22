#!/usr/bin/env python3
"""动作清单的收尾小修：把“走满 6 步后建队”改成“先蹭到下一格再建队”（本子的第 7 步开队），前一队少跳 1 步。
用法 python3 polish.py 动作.txt 新动作.txt      动作格式：天 队 类型 格 传送；类型 0走 1飞 2建队 3蹭步 4占脚下"""
import sys
A=[list(map(int,l.split())) for l in open(sys.argv[1])]
nb=lambda h:[(h//60+a)*60+h%60+b for a,b in ([(1,0),(0,1),(-1,1),(-1,0),(-1,-1),(0,-1)] if h%2==0 else [(1,0),(1,1),(0,1),(-1,0),(0,-1),(1,-1)])]
ty=[int(l.split()[0]) for l in open('map.txt')]; st=[int(l.split()[3]) for l in open('map.txt')]; PR=[int(l.split()[4]) for l in open('map.txt')]
i=0
while i<len(A):
    d,t,k,h,_=A[i]
    if k==2 and d==1:
        pos={0:809}; used={0:set(),1:set(),2:set()}
        for a in A[:i]:
            if a[2]==2: pos[a[1]]=a[3]
            elif a[2] in (0,1,3,4): pos[a[1]]=(PR[a[3]] if a[4] else a[3])
        own={809}|{a[3] for a in A[:i] if a[2] in (0,1)}
        x=next((j for j in range(i+1,len(A)) if A[j][2]==0 and A[j][3] not in own|{a[3] for a in A[i+1:j] if a[2] in (0,1,4)} and A[j][3] in nb(h) and st[A[j][3]]>0),None)
        # 站在出生点、当天 6 步已走完的队里，挑原本要占 X 的那队去蹭；都不占就挑第一个
        seen={809}; cnt={0:0,1:0,2:0}
        for a in A[:i]:
            if a[2] in (0,1,4) and a[3] not in seen and st[a[3]]>0: cnt[a[1]]+=1
            if a[2] in (0,1,4): seen.add(a[3])
        c=[q for q in pos if pos[q]==h and cnt[q]>=6]
        if x is not None and c and A[x][1] in c+[t]:
            src=A[x][1] if A[x][1] in c else c[0]
            X=A[x][3]; owner=A[x][1]
            def first(team):   # 这队建队后的第一步如果正好是踏上 X，返回它的位置
                j=next((j for j in range(i+1,len(A)) if A[j][1]==team and A[j][2] in (0,1)),None)
                return j if j is not None and A[j][2]==0 and A[j][3]==X and not A[j][4] else None
            fs,ft=first(src),first(t)
            if owner==t and ft==x:            # 新队自己占 X：建在 X 上，当场结算；源队以后少跳这一步
                drop={j for j in (fs,ft) if j is not None}; put=[[d,src,3,X,0],[d,t,2,X,0],[d,t,4,X,0]]
            elif owner==src and fs==x:        # 源队占 X：先蹭上去，原来占它的那一步改成“占脚下”；新队少跳这一步
                A[x]=[A[x][0],src,4,X,0]; drop={ft} if ft is not None else set(); put=[[d,src,3,X,0],[d,t,2,X,0]]
            else: put=None
            if put:
                B=[a for j,a in enumerate(A) if j not in drop]; p=next(j for j,a in enumerate(B) if a is A[i]); B[p:p+1]=put; A=B; i=p+len(put)-1
    i+=1
open(sys.argv[2],'w').write('\n'.join(' '.join(map(str,a)) for a in A)+'\n'); print('动作',len(A))
