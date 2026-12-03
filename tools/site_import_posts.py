# 아임웹 게시판 글(modu_posts*.json) → site/src/data/posts.json
# - 키워드 나열 줄(스팸으로 보일 수 있음), 인스타그램용 꼬리말, 같은 줄 반복 빼기
import json, re, sys
src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src))
KW = ('학원', '실용음악', '입시', '레슨', '음악', '보컬', '드럼', '기타', '피아노', '베이스', '작곡', '미디', '광명', '홍대')
def keyword_line(s):
    toks = s.split()
    if len(toks) < 3 or len(s) > 120: return False
    if re.search(r'[.,!?·:"“”\'()~]', s): return False
    hit = sum(1 for t in toks if any(k in t for k in KW))
    return hit / len(toks) >= 0.7 and not re.search(r'(니다|어요|해요|세요|습니다|입니다|에요)', s)
def clean(text, title):
    lines, outl = text.split('\n'), []
    for s in lines:
        s = s.strip()
        if s and (keyword_line(s) or re.fullmatch(r'[━─—=\-_\s]+', s) or '프로필 링크' in s or s.startswith('#')): continue
        if s and s.replace(' ', '') == title.replace(' ', ''): continue
        if s and outl and s == outl[-1]: continue
        if s and s in outl and len(s) > 20 and outl.count(s) >= 1 and len(s) < 60: continue  # 소제목 아래 반복 문구
        if not s and (not outl or outl[-1] == ''): continue
        outl.append(s)
    return '\n'.join(outl).strip()
posts = []
for p in d['posts']:
    t = p.get('text2') or p['text']
    posts.append({ 'b': p['b'], 'id': p['id'], 'title': p['title'], 'notice': p['notice'], 'date': p['date'], 'text': clean(t, p['title']), 'imgs': p['imgs'], 'yts': p['yts'] })
posts.sort(key=lambda p: (p['b'], not p['notice'], p['date']), reverse=False)
# 게시판마다: 공지 먼저, 그다음 최신순
res = []
for b in ['news-01', 'news-02', 'news-03']:
    bp = [p for p in posts if p['b'] == b]
    res += [p for p in bp if p['notice']] + sorted([p for p in bp if not p['notice']], key=lambda p: p['date'], reverse=True)
json.dump(res, open(out, 'w'), ensure_ascii=False, indent=0)
print(len(res), sum(len(p['text']) for p in res))
