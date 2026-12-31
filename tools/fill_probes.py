import json
TPL={'definition':"Listening for a precise definition of {t} tied to a concrete consequence, not a memorized line.",
'understanding':"Listening for the mechanism behind {t}: can they predict what changes when it is used differently?",
'application':"Listening for their first diagnostic step on {t} in a real system, and the evidence they would trust.",
'tradeoff':"Listening for the cost side of {t}: what they give up and the condition that flips the choice."}
n=0
for p in ['content/csharp.json','content/roadmap.json']:
    d=json.load(open(p,encoding='utf-8'))
    for s in d['sections']:
        for g in s['groups']:
            for c in g['concepts']:
                for q in c['questions']:
                    q['probe']=q.get('probe') or {}
                    if not q['probe'].get('en'):
                        q['probe']['en']=TPL.get(q['kind'],TPL['understanding']).format(t=c['title_en']); n+=1
                    q['probe'].pop('ar',None)
    json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2)
print('filled probes:',n)
