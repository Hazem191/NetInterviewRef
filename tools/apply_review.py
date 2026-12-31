import json,glob
patch={}
for p in glob.glob('content/src/review-*.txt'):
    for line in open(p,encoding='utf-8'):
        line=line.rstrip('\n')
        if not line or line.startswith('#'): continue
        f=line.split('|')
        if len(f)<2: continue
        patch[f[0]]={'probe':f[1].strip(),'explain':f[2].strip() if len(f)>2 and f[2].strip() else None}
n=0
for p in ['content/csharp.json','content/roadmap.json']:
    d=json.load(open(p,encoding='utf-8'))
    for s in d['sections']:
        for g in s['groups']:
            for c in g['concepts']:
                for q in c['questions']:
                    if q['id'] in patch:
                        q['probe']['en']=patch[q['id']]['probe']
                        if patch[q['id']]['explain']:
                            q['explain']={'ar':patch[q['id']]['explain']}
                        n+=1
    json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('review applied:',n,'of',len(patch))
