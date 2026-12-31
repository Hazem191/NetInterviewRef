#!/usr/bin/env python3
"""mkcontent.py — author questions in a compact pipe format, then patch them into the content JSON.

Format (content/src/*.txt):
  == concept-id | Title EN | Title AR | read_min
  B|understanding|3|4|question EN|question AR|answer EN|answer AR|probe EN|probe AR
  A|tradeoff|5|5|...|code_lang:csharp:line1\nline2

Level letters: B=beginner I=intermediate A=advanced
Fields: level|kind|minutes|freq|q_en|q_ar|a_en|a_ar|p_en|p_ar[|code]
`\n` inside a field becomes a newline. Question ids are generated as <concept>.<level[0]><n>.
Run: python3 tools/mkcontent.py [file...]
"""
import json, os, sys, glob, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'content', 'src')
TARGET = os.path.join(ROOT, 'content', 'csharp.json')
LEVELS = {'B': 'beginner', 'I': 'intermediate', 'A': 'advanced'}


def unesc(s):
    return s.replace('\\n', '\n').strip()


def parse(path):
    concepts, cur = {}, None
    for raw in open(path, encoding='utf-8'):
        line = raw.rstrip('\n')
        if not line.strip() or line.lstrip().startswith('//'):
            continue
        if line.startswith('=='):
            parts = [p.strip() for p in line[2:].split('|')]
            cid, ten, tar = parts[0], parts[1], parts[2]
            read = int(parts[3]) if len(parts) > 3 and parts[3].isdigit() else 3
            cur = cid
            concepts[cid] = {'title_en': ten, 'title_ar': tar, 'read_min': read, 'questions': []}
            continue
        if cur is None:
            continue
        f = line.split('|')
        if len(f) < 10:
            raise SystemExit(f'{path}: bad line (need 10+ fields, got {len(f)}): {line[:80]}')
        lvl, kind, minutes, freq = LEVELS[f[0].strip()], f[1].strip(), int(f[2]), int(f[3])
        q = {
            'level': lvl, 'kind': kind, 'minutes': minutes, 'freq': freq,
            'q': {'en': unesc(f[4]), 'ar': unesc(f[5])},
            'a': {'en': unesc(f[6]), 'ar': unesc(f[7])},
            'probe': {'en': unesc(f[8]), 'ar': unesc(f[9])},
        }
        if len(f) > 10 and f[10].strip():
            code = f[10].strip()
            lang, _, text = code.partition(':')
            q['code'] = {'lang': lang or 'csharp', 'text': unesc(text)}
        concepts[cur]['questions'].append(q)
    return concepts


def main(files):
    targets = sorted(glob.glob(os.path.join(ROOT, 'content', '*.json')))
    loaded = {t: json.load(open(t, encoding='utf-8')) for t in targets}
    total = 0
    for path in files or sorted(glob.glob(os.path.join(SRC, '*.txt'))):
        parsed = parse(path)
        for path, data in loaded.items():
          for sec in data['sections']:
            for g in sec['groups']:
                for c in g['concepts']:
                    if c['id'] in parsed:
                        p = parsed.pop(c['id'])
                        qs = []
                        counters = {}
                        for q in p['questions']:
                            key = q['level'][0]
                            counters[key] = counters.get(key, 0) + 1
                            q = dict(q)
                            q['id'] = f"{c['id']}.{key}{counters[key]}"
                            qs.append(q)
                        c['questions'] = qs
                        c['title_en'] = p['title_en']
                        c['title_ar'] = p['title_ar']
                        c['read_min'] = p['read_min']
                        total += len(qs)
        if parsed:
            print('WARN unknown concept ids:', ', '.join(parsed))
    for path, data in loaded.items():
        json.dump(data, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print(f'patched {total} questions into {os.path.relpath(TARGET, ROOT)}')


if __name__ == '__main__':
    main(sys.argv[1:])
