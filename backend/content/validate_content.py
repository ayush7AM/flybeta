"""
Checks lesson JSON files before you load them.

    python content/validate_content.py              # every track
    python content/validate_content.py ai/level_01.json

It catches the mistakes that break lessons silently in the browser:
bad activity tags, answer indexes out of range, quiz shape, Markdown
tables (not rendered — no remark-gfm), and steps that are too long for
young readers. Exit code 1 means at least one error.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STEP = re.compile(r'<!--\s*step\s*-->', re.I)
TAG = re.compile(r'<(flipcard|buddy|quickcheck|pickword|sortit|sortbins|tryit|watch)\b([^>]*)>', re.I)
ATTR = re.compile(r'([a-z]+)="([^"]*)"')
CLOSE = {'flipcard', 'buddy', 'quickcheck', 'pickword', 'sortit', 'sortbins', 'tryit', 'watch'}
REQUIRED = {
    'flipcard': {'front', 'back'},
    'quickcheck': {'question', 'options', 'answer'},
    'pickword': {'sentence', 'options', 'answer'},
    'sortit': {'items'},
    'sortbins': {'bins', 'items'},
    'buddy': set(),
    'tryit': set(),
    'watch': {'id'},
}
MOODS = {'happy', 'wow', 'think', 'cheer', 'oops'}
MAX_STEP_WORDS = 220  # roughly two minutes of reading for a 10–13-year-old

# Approved videos live in frontend/src/data/videos.js: id → (track, level)
VIDEOS_JS = HERE.parent.parent / 'frontend' / 'src' / 'data' / 'videos.js'
APPROVED_VIDEOS = {
    m[0]: (m[1], int(m[2]))
    for m in re.findall(r"id: '([\w-]{11})', track: '(\w+)', level: (\d+)", VIDEOS_JS.read_text(encoding='utf-8'))
} if VIDEOS_JS.exists() else {}


def split(value):
    return [s.strip() for s in value.split('|') if s.strip()]


def check_tag(tag, attrs, where, errors, where_level=None):
    missing = REQUIRED[tag] - attrs.keys()
    if missing:
        errors.append(f'{where}: <{tag}> missing {sorted(missing)}')
        return
    if tag in ('quickcheck', 'pickword'):
        opts = split(attrs['options'])
        if not attrs['answer'].isdigit() or int(attrs['answer']) >= len(opts):
            errors.append(f'{where}: <{tag}> answer {attrs["answer"]!r} not in 0..{len(opts) - 1}')
        if len(set(opts)) != len(opts):
            errors.append(f'{where}: <{tag}> has duplicate options')
        if len(opts) < 2:
            errors.append(f'{where}: <{tag}> needs at least 2 options')
    if tag == 'pickword' and attrs['sentence'].count('___') != 1:
        errors.append(f'{where}: <pickword> sentence needs exactly one ___ blank')
    if tag == 'sortit':
        items = split(attrs['items'])
        if len(items) < 3 or len(set(items)) != len(items):
            errors.append(f'{where}: <sortit> needs 3+ unique items')
    if tag == 'sortbins':
        bins = split(attrs['bins'])
        texts = []
        for raw in split(attrs['items']):
            text, _, idx = raw.partition('::')
            texts.append(text.strip())
            if not idx.strip().isdigit() or int(idx) >= len(bins):
                errors.append(f'{where}: <sortbins> item {raw!r} has bad bucket index')
        if len(set(texts)) != len(texts):
            errors.append(f'{where}: <sortbins> has duplicate items')
        used = {int(r.partition('::')[2]) for r in split(attrs['items']) if r.partition('::')[2].strip().isdigit()}
        if len(bins) < 2 or used != set(range(len(bins))):
            errors.append(f'{where}: <sortbins> every bucket needs at least one item')
    if tag == 'watch':
        video = APPROVED_VIDEOS.get(attrs['id'])
        if video is None:
            errors.append(f'{where}: <watch> video {attrs["id"]!r} is not in frontend/src/data/videos.js')
        elif where_level and video != where_level:
            errors.append(f'{where}: <watch> video {attrs["id"]!r} belongs to {video[0]} level {video[1]}')
    if tag == 'buddy' and attrs.get('mood', 'happy') not in MOODS:
        errors.append(f'{where}: <buddy> mood must be one of {sorted(MOODS)}')


def check_markdown(md, where, errors, warnings, where_level=None):
    if re.search(r'^\s*\|[-: |]+\|\s*$', md, re.M):
        errors.append(f'{where}: Markdown table found — tables do not render (no remark-gfm); use a list')
    for tag in CLOSE:
        opens = len(re.findall(rf'<{tag}\b', md, re.I))
        closes = len(re.findall(rf'</{tag}>', md, re.I))
        if opens != closes:
            errors.append(f'{where}: {opens} <{tag}> but {closes} </{tag}>')
    for m in TAG.finditer(md):
        raw = m.group(2)
        attrs = dict(ATTR.findall(raw))
        leftover = ATTR.sub('', raw).strip()
        if leftover:
            errors.append(f'{where}: <{m.group(1)}> has unparseable attributes near {leftover[:40]!r} (no " inside values)')
        check_tag(m.group(1).lower(), attrs, where, errors, where_level)
    steps = [s for s in STEP.split(md) if s.strip()]
    for n, step in enumerate(steps, 1):
        words = len(re.sub(r'<[^>]+>', ' ', step).split())
        if words > MAX_STEP_WORDS:
            warnings.append(f'{where} step {n}: {words} words (aim for under {MAX_STEP_WORDS})')
    return len(steps)


def check_file(path, errors, warnings):
    rel = path.relative_to(HERE) if path.is_relative_to(HERE) else path
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except json.JSONDecodeError as exc:
        errors.append(f'{rel}: invalid JSON ({exc})')
        return
    for key in ('domain', 'level', 'lessons'):
        if key not in data:
            errors.append(f'{rel}: missing "{key}"')
            return
    level = data['level']
    quiz = level.get('quiz_data') or []
    if level.get('number') != 10:
        if len(quiz) != 5:
            errors.append(f'{rel}: boss quiz should have 5 questions, has {len(quiz)}')
        for i, q in enumerate(quiz, 1):
            opts = q.get('options', [])
            if len(opts) != 4 or not isinstance(q.get('correct_index'), int) or not 0 <= q['correct_index'] < len(opts):
                errors.append(f'{rel}: quiz Q{i} needs 4 options and a valid correct_index')
        positions = {q.get('correct_index') for q in quiz}
        if quiz and len(positions) < 3:
            warnings.append(f'{rel}: quiz answers sit in only {len(positions)} positions — vary them')
    orders = [l.get('order') for l in data['lessons']]
    if len(set(orders)) != len(orders):
        errors.append(f'{rel}: duplicate lesson orders {orders}')
    for lesson in data['lessons']:
        where = f'{rel} lesson {lesson.get("order")}'
        check_markdown(lesson.get('content_md', ''), where, errors, warnings, (data['domain'].get('name'), level.get('number')))


def main(argv):
    targets = [HERE / a for a in argv] if argv else sorted(HERE.glob('*/level_*.json'))
    errors, warnings = [], []
    for path in targets:
        check_file(path, errors, warnings)
    for w in warnings:
        print('WARN ', w)
    for e in errors:
        print('ERROR', e)
    print(f'{len(targets)} file(s) checked: {len(errors)} error(s), {len(warnings)} warning(s)')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
