import json,glob
patch={}
for p in glob.glob('content/src/explain-*.txt'):
    for line in open(p,encoding='utf-8'):
        line=line.rstrip('\n')
        if not line or line.startswith('#'): continue
        i,_,t=line.partition('|')
        if t.strip(): patch[i.strip()]=t.strip()
n=0
for p in ['content/csharp.json','content/roadmap.json']:
    d=json.load(open(p,encoding='utf-8'))
    for s in d['sections']:
        for g in s['groups']:
            for c in g['concepts']:
                for q in c['questions']:
                    if q['id'] in patch:
                        q['explain']={'ar':patch[q['id']]}; n+=1
    json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('explains applied:',n,'of',len(patch))
