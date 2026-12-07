"""服务端课程评分：规则输入不可变，语义评阅排队执行。"""
from contextlib import closing
from hashlib import sha256
from hmac import compare_digest
from pathlib import Path
import json
import math
import re
import sqlite3
import threading
import time

RUN_ID_RE = r'[a-z0-9-]{12,88}'
TOKEN_RE = r'[a-f0-9]{64}'


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False)


def fingerprint(value):
    return sha256(canonical(value).encode()).hexdigest()


def check(condition, message):
    if not condition:
        raise ValueError(message)


def clean_text(value, limit=1200):
    return value.strip()[:limit] if isinstance(value, str) else ''


class CourseGrading:
    def __init__(self, rubric, db_path, catalog_path, evaluate, slots, *, references_path=None, teacher_digest_path=None):
        self.rubric = rubric
        self.db_path = Path(db_path)
        self.catalog_path = catalog_path
        self.evaluate = evaluate
        self.slots = slots
        self.references_path = Path(references_path) if references_path else None
        self.teacher_digest_path = Path(teacher_digest_path) if teacher_digest_path else None
        self.wake = threading.Event()
        self.stop = threading.Event()
        self.ready = False
        self.init_lock = threading.Lock()

    def database(self):
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(self.db_path, timeout=4)
        self.db_path.chmod(0o600)
        db.row_factory = sqlite3.Row
        return db

    def start(self):
        with self.init_lock:
            if self.ready:
                return
            with closing(self.database()) as db, db:
                db.execute('PRAGMA journal_mode=WAL')
                db.execute('''CREATE TABLE IF NOT EXISTS course_grades (
                  run_id TEXT PRIMARY KEY, token_digest TEXT NOT NULL, version TEXT NOT NULL,
                  route TEXT NOT NULL, plan TEXT NOT NULL, answers TEXT NOT NULL,
                  result_hash TEXT, score TEXT, review_input TEXT, review_hash TEXT, review TEXT,
                  review_state TEXT, updated_at INTEGER NOT NULL)''')
                db.execute('''CREATE TABLE IF NOT EXISTS course_grade_reviews (
                  run_id TEXT NOT NULL, review_hash TEXT NOT NULL, source_input TEXT NOT NULL,
                  review TEXT NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL,
                  PRIMARY KEY (run_id,review_hash))''')
                db.execute('''CREATE TABLE IF NOT EXISTS course_grade_finals (
                  run_id TEXT PRIMARY KEY, review_hash TEXT NOT NULL, assessment TEXT NOT NULL)''')
                db.execute('''CREATE TABLE IF NOT EXISTS course_portfolios (
                  course_id TEXT PRIMARY KEY, token_digest TEXT NOT NULL, revision TEXT NOT NULL,
                  snapshot TEXT NOT NULL, assessment TEXT, submitted_at INTEGER NOT NULL)''')
            threading.Thread(target=self.worker, name='course-review', daemon=True).start()
            self.ready = True

    def metadata(self, route_id):
        route = self.rubric.ROUTES.get(route_id)
        check(route, '评分适用于四条主路线的标准实验。')
        return {'version': self.rubric.VERSION,
            'questions': [{'id': key, 'step': step, 'prompt': prompt, 'options': options}
                for key, step, _, prompt, options, _ in self.rubric.choices(route)],
            'openItems': [{'step': n, 'prompt': text} for n, text in self.rubric.OPEN_ITEMS.items()]}

    def validate_plan(self, plan):
        check(isinstance(plan, dict), '缺少实验方案。')
        route_id = plan.get('routeId')
        route = self.rubric.ROUTES.get(route_id)
        check(route and plan.get('taskId') == route['task'] and plan.get('mode') == 'standard', '该任务暂不计入主路线评分。')
        catalog = json.loads(self.catalog_path.read_text(encoding='utf-8'))
        task = next((row for row in catalog['tasks'] if row['id'] == route['task']), None)
        check(task and plan.get('catalogVersion') == catalog['catalogVersion'], '实验目录版本已更新，请使用现行任务。')
        keys = ('methodId', 'samplingPlanId', 'operationRevision')
        check(all(plan.get(key) == task.get(key) for key in keys), '检测、取样或操作版本与实验方案不一致。')
        expected = [{'sampleId': 'B01', 'conditionId': route['group']}]
        check(plan.get('groups') == expected and plan.get('representativeSampleId') == 'B01', '样品或主实验组与目录不一致。')
        return task, {key: plan.get(key) for key in (*keys, 'runId', 'routeId', 'taskId', 'mode', 'catalogVersion', 'groups', 'representativeSampleId')}

    def validate_result(self, plan, task, result, *, verified=False):
        fields = ('routeId', 'taskId', 'catalogVersion', 'operationRevision', 'methodId', 'samplingPlanId')
        check(isinstance(result, dict) and result.get('completionId') == plan['runId'] + '-complete'
              and all(result.get(key) == plan[key] for key in fields), '实验结果与本轮方案不匹配。')
        samples = result.get('samples')
        check(isinstance(samples, list) and len(samples) == 1 and isinstance(samples[0], dict), '样品结果格式错误。')
        sample = samples[0]
        check(sample.get('sampleId') == 'B01' and sample.get('conditionId') == plan['groups'][0]['conditionId'], '本轮样品编号不匹配。')
        expected = {(x['metric'], x['unit'], x.get('time')): x for x in task['groups'][0]['readings']}
        readings = sample.get('readings')
        check(isinstance(readings, list) and len(readings) == len(expected), '样品结果与课程目录不一致。')
        checked = []
        for item in readings:
            check(isinstance(item, dict) and type(item.get('value')) in (float, int) and math.isfinite(item['value']), '无效检测指标。')
            key = (item.get('metric'), item.get('unit'), item.get('time'))
            check(key in expected, '指标、单位或取样时间与本轮不符。')
            reference = expected.pop(key)
            if verified:
                check(math.isclose(item['value'], reference['value'], rel_tol=1e-9, abs_tol=1e-9), '本轮读数的数值与登记文献参照不符。')
                checked.append(reference)
            else:
                checked.append(dict(zip(('metric', 'unit', 'time'), key)))
        batches = result.get('batches') or []
        check(isinstance(batches, list) and len(batches) <= 4, '无效操作分组。')
        manual = next((batch for batch in batches if isinstance(batch, dict) and not batch.get('automatic')
                       and batch.get('id') == sample.get('batchId')), {})
        raw_events = manual.get('events') or []
        check(isinstance(raw_events, list) and len(raw_events) <= 1500, '无效操作记录。')
        events = [{key: clean_text(item.get(key), 100) for key in ('step', 'kind', 'source', 'target')}
                  for item in raw_events if isinstance(item, dict) and item.get('kind') != 'teaching-handoff']
        return {'readings': checked, 'events': events, 'sampleId': 'B01'}

    def total_score(self, route_id, preparation, evidence, version=None):
        route = self.rubric.ROUTES[route_id]
        observed = {event['step'] for event in evidence['events'] if event['kind']}
        groups = self.rubric.SCORE_OPERATIONS[route_id]
        check(observed.intersection(step for group in groups for step in group), '本轮缺少可评分的操作记录，请从已保存的实验进度恢复。')
        rows = []

        def row(step, title, maximum, points, detail):
            rows.append({'step': step, 'title': title, 'max': maximum, 'autoMax': maximum, 'points': points,
                         'checks': [{'max': maximum, 'points': points, 'evidence': detail}]})

        anchor = self.rubric.WORKFLOW_CITATIONS[route_id].get(preparation['citation'])
        row(7, '路线与任务匹配', 5, 5, route['name'])
        row(6, '文献定位', 5, 5 if anchor else 0,
            f'{route["source"]} · PDF 第 {anchor[0]} 页 · {anchor[1]}' if anchor else '未附方案文献定位')
        focus = preparation.get('focus')
        matched = focus == self.rubric.FOCUS_ANSWERS[route_id]
        if matched:
            focus_detail = '已选指标可回答本轮问题'
        elif focus is None:
            focus_detail = '未选择'
        else:
            focus_detail = '所选指标与本轮问题不匹配'
        row(10, '选择检测证据', 5, 5 if matched else 0, focus_detail)

        categories = (
            (13, '样品与起始操作', 10, 4), (16, '设备准备与启动', 10, 0), (18, '路线关键操作', 15, 0),
            (19, '取样与前处理', 10, 0), (21, '检测与样品对应', 5, 2),
        )
        for (step, title, maximum, verified_points), expected_steps in zip(categories, groups):
            accepted = [key for key in expected_steps if key in observed]
            points = verified_points + ((maximum - verified_points) * len(accepted) + len(expected_steps) // 2) // len(expected_steps)
            detail = f'关键操作 {len(accepted)}/{len(expected_steps)}'
            if accepted:
                detail += ' · ' + '、'.join(accepted)
            if step == 13:
                detail += f' · 样品 {evidence["sampleId"]}'
            if step == 21:
                detail += ' · 样品、指标与已登记检测方案匹配'
            row(step, title, maximum, points, detail)
        return {'version': version or self.rubric.TOTAL_VERSION, 'total': sum(row['points'] for row in rows), 'max': 65, 'rows': rows}

    def total_review_input(self, route_id, evidence, preparation, analysis):
        route = self.rubric.ROUTES[route_id]
        analysis = analysis if isinstance(analysis, dict) else {}
        text = clean_text(analysis.get('text'), 900)
        selected = next((entry for entry in evidence['readings'] if analysis.get('evidenceKey') == ':'.join((
            evidence['sampleId'], entry['metric'], '' if entry.get('time') is None else str(entry['time'])))), None)
        check(not text or selected, '结果判断须关联本轮已有的参照读数。')
        prep_anchor = self.rubric.WORKFLOW_CITATIONS[route_id].get(preparation['citation'])
        prep_ref = f'PDF 第 {prep_anchor[0]} 页 · {prep_anchor[1]}' if prep_anchor else '学生未附选定页码'
        result_ref = f'{evidence["sampleId"]} · {selected["label"]}' if selected else ''
        if selected and selected.get('time') is not None:
            result_ref += f' · {selected["time"]} min'
        criteria = [{'step': step, 'title': title, 'max': maximum, 'criterion': criterion, 'group': 'written',
                     'location': prep_ref if step < 22 else result_ref, 'answer': preparation['reason'] if step < 22 else text,
                     **({'reading': selected} if step >= 22 else {})}
                    for step, title, maximum, criterion in self.rubric.WRITTEN]
        return {'format': self.rubric.TOTAL_VERSION, 'route': route['name'], 'sources': [route['source']],
                'location': route['location'], 'sourceFacts': route['evidence'], 'selectedReading': selected,
                'sampleId': evidence['sampleId'], 'availableReadings': evidence['readings'],
                'performedSteps': sorted({event['step'] for event in evidence['events'] if event['kind']}),
                'awaitingResult': not bool(text), 'answers': criteria if text else []}

    def check_teacher(self, data):
        if not self.teacher_digest_path:
            raise PermissionError('本站尚未设置教师评阅码。')
        code = clean_text(data.get('teacherCode'), 120)
        expected = self.teacher_digest_path.read_text(encoding='ascii').strip()
        if not code or not compare_digest(sha256(code.encode()).hexdigest(), expected):
            raise PermissionError('教师评阅码有误。')

    def finalize(self, db, row, data):
        self.check_teacher(data)
        check(row['version'] == self.rubric.TOTAL_VERSION and row['score'], '本轮基础评分尚未生成。')
        check(row['review_hash'] == data.get('revision'), '本轮作答已更新，请重新打开评阅稿。')
        criteria = {str(step): maximum for step, _, maximum, _ in self.rubric.WRITTEN}
        points = data.get('points')
        check(isinstance(points, dict) and set(points) == criteria.keys() and all(
            type(points[key]) is int and 0 <= points[key] <= maximum for key, maximum in criteria.items()),
            '请填写全部评阅项，分数须在各项范围内。')
        prior = db.execute('SELECT assessment FROM course_grade_finals WHERE run_id=?', (row['run_id'],)).fetchone()
        if prior:
            return self.view(row, json.loads(prior['assessment']))
        written = sum(points.values())
        final = {'points': points, 'written': written, 'total': json.loads(row['score'])['total'] + written,
                 'comment': clean_text(data.get('comment'), 1200), 'confirmedAt': int(time.time())}
        db.execute('INSERT INTO course_grade_finals VALUES (?,?,?)', (row['run_id'], row['review_hash'], canonical(final)))
        return self.view(row, final)

    def portfolio_snapshot(self, db, data):
        inquiries = data.get('inquiries')
        check(isinstance(inquiries, dict) and inquiries.keys() == self.rubric.INQUIRY_ROUTES.keys(), '请提交两个必做主探究。')
        selected_runs = set()
        snapshot = []
        for kind, routes in self.rubric.INQUIRY_ROUTES.items():
            entry = inquiries[kind]
            check(isinstance(entry, dict), '主探究格式无效。')
            text = clean_text(entry.get('conclusion'), 3000)
            requested = entry.get('runs')
            check(text and isinstance(requested, dict) and set(requested) == set(routes), '请保存本组比较结论和两条路线。')
            runs = []
            for route in routes:
                proof = requested[route]
                check(isinstance(proof, dict), '缺少本组实验的评分凭据。')
                run_id, token = proof.get('runId'), proof.get('token')
                check(isinstance(run_id, str) and re.fullmatch(RUN_ID_RE, run_id) and isinstance(token, str)
                      and re.fullmatch(TOKEN_RE, token) and run_id not in selected_runs, '本组实验编号或凭据无效。')
                record = db.execute('SELECT * FROM course_grades WHERE run_id=?', (run_id,)).fetchone()
                if not record or not compare_digest(record['token_digest'], sha256(token.encode()).hexdigest()):
                    raise PermissionError('无法核验选定实验的评分凭据。')
                check(record['route'] == route and record['version'] in (self.rubric.TOTAL_VERSION, self.rubric.PORTFOLIO_VERSION)
                      and record['score'] and record['result_hash'], '选定实验尚无可计入课程的 65 分基础评分。')
                score = json.loads(record['score'])
                check(score['max'] == 65 and type(score['total']) is int and 0 <= score['total'] <= 65, '选定实验的基础分无效。')
                plan = json.loads(record['plan'])
                preparation = json.loads(record['answers'])
                review = json.loads(record['review_input'] or '{}')
                anchor = self.rubric.WORKFLOW_CITATIONS[route].get(preparation.get('citation'))
                analysis = next((answer['answer'] for answer in review.get('answers', []) if answer['step'] == 22), '')
                route_info = self.rubric.ROUTES[route]
                readings = plan['task']['groups'][0]['readings']
                runs.append({'runId': run_id, 'route': route, 'label': route_info['name'], 'base': score['total'],
                             'sampleId': plan['plan']['representativeSampleId'], 'group': route_info['group'],
                             'preparation': preparation.get('reason', ''), 'analysis': analysis,
                             'citation': f'{route_info["source"]} · PDF 第 {anchor[0]} 页 · {anchor[1]}' if anchor else '',
                             'readings': readings})
                selected_runs.add(run_id)
            evidence = entry.get('evidence', [])
            check(isinstance(evidence, list) and len(evidence) <= 24 and all(isinstance(key, str) for key in evidence), '比较证据格式无效。')
            known = {f'{run["runId"]}/{run["sampleId"]}:{item["metric"]}:{item.get("time","")}': item
                     for run in runs for item in run['readings']}
            check(all(key in known for key in evidence), '所选读数与本组实验不匹配，请检查比较结论。')
            snapshot.append({'kind': kind, 'conclusion': text, 'runs': runs, 'evidence': list(dict.fromkeys(evidence))})
        return snapshot

    def portfolio_view(self, row, *, teacher=False):
        snapshot = json.loads(row['snapshot'])
        runs = [run for inquiry in snapshot for run in inquiry['runs']]
        basis = sum(run['base'] for run in runs) / len(runs)
        final = json.loads(row['assessment']) if row['assessment'] else None
        result = {'courseId': row['course_id'], 'revision': row['revision'], 'base': basis, 'final': final,
                  'runs': [{key: run[key] for key in ('runId', 'route', 'label', 'base')} for run in runs],
                  'submittedAt': row['submitted_at']}
        if teacher:
            result['inquiries'] = snapshot
        return result

    def handle_portfolio(self, data):
        action = data['action']
        teacher = action in ('course-teacher-read', 'course-finalize')
        check(action in ('course-read', 'course-submit', 'course-teacher-read', 'course-finalize'), '未知课程评阅操作。')
        course_id = data.get('courseId')
        check(isinstance(course_id, str) and re.fullmatch(r'[a-f0-9]{32}', course_id), '课程评阅编号无效。')
        if teacher:
            self.check_teacher(data)
        else:
            token = data.get('token')
            check(isinstance(token, str) and re.fullmatch(TOKEN_RE, token), '课程评阅凭据无效。')
            digest = sha256(token.encode()).hexdigest()
        self.start()
        with closing(self.database()) as db, db:
            if action in ('course-submit', 'course-finalize'):
                db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT * FROM course_portfolios WHERE course_id=?', (course_id,)).fetchone()
            if row and not teacher and not compare_digest(row['token_digest'], digest):
                raise PermissionError('课程评阅凭据不匹配。')
            if action == 'course-submit':
                if row and row['assessment']:
                    return self.portfolio_view(row)
                snapshot = self.portfolio_snapshot(db, data)
                revision = fingerprint(snapshot)
                if row and row['revision'] == revision:
                    return self.portfolio_view(row)
                db.execute('''INSERT INTO course_portfolios (course_id,token_digest,revision,snapshot,submitted_at)
                              VALUES (?,?,?,?,?) ON CONFLICT(course_id) DO UPDATE
                              SET revision=excluded.revision,snapshot=excluded.snapshot,submitted_at=excluded.submitted_at''',
                           (course_id, digest, revision, canonical(snapshot), int(time.time())))
                row = db.execute('SELECT * FROM course_portfolios WHERE course_id=?', (course_id,)).fetchone()
            elif not row:
                if action == 'course-read':
                    return None
                raise LookupError('找不到已提交的课程评阅。')
            elif action == 'course-finalize' and not row['assessment']:
                check(data.get('revision') == row['revision'], '学生已更新比较结论，请重新打开评阅。')
                written = data.get('written')
                check(type(written) is int and 0 <= written <= 35, '教师评阅分须为 0 到 35 的整数。')
                final = {'written': written, 'total': self.portfolio_view(row)['base'] + written,
                         'comment': clean_text(data.get('comment'), 1200), 'confirmedAt': int(time.time())}
                db.execute('UPDATE course_portfolios SET assessment=? WHERE course_id=?', (canonical(final), course_id))
                row = db.execute('SELECT * FROM course_portfolios WHERE course_id=?', (course_id,)).fetchone()
            return self.portfolio_view(row, teacher=teacher)

    def score(self, route_id, answers, evidence, version):
        route = self.rubric.ROUTES[route_id]
        workflow = version == self.rubric.WORKFLOW_VERSION
        checks = {n: [] for n in range(1, 29)}

        def item(step, maximum, passed, detail):
            checks[step].append({'max': maximum, 'points': maximum if passed else 0, 'evidence': detail})

        choices = () if workflow else self.rubric.choices(route)
        for key, step, max_score, title, options, answer in choices:
            pick = answers.get(key)
            if options:
                matches = type(pick) is int and pick == answer
                detail = (options[pick] if type(pick) is int and 0 <= pick < len(options) else '未作答')
            else:
                try:
                    matches = isinstance(pick, str) and math.isclose(float(pick), answer, rel_tol=0.005, abs_tol=0.00001)
                except ValueError:
                    matches = False
                detail = (pick + ' μmol') if isinstance(pick, str) and pick else '未作答'
            item(step, max_score, matches, f'{title} · {detail}')
        item(7, 1, True, f'已确认执行路线 · {route["name"]}')
        if workflow:
            key = answers['citation']
            page_location = self.rubric.WORKFLOW_CITATIONS[route_id].get(key)
            detail = f'{route["source"]} · PDF 第 {page_location[0]} 页 · {page_location[1]}' if page_location else '本轮方案未附文献定位'
            item(6, 1, bool(page_location), detail)
        else:
            item(8, 1, answers.get('source') == self.rubric.ROUTES_SOURCE.index(route['source']), f'本路线登记文献 · {route["source"]}')
        item(13, 1, True, f'本轮样品编号 · {evidence["sampleId"]}')
        item(21, 1, True, '检测方法与本轮标准方案匹配')
        item(21, 1, bool(evidence['readings']), '样品、指标、单位与取样时点通过目录核验')

        observed = {event['step'] for event in evidence['events'] if not workflow or event['kind']}
        if observed:
            for step, expected in self.rubric.OPERATION[route_id].items():
                if step == 21:
                    continue  # 标准品选择没有独立采集，保留待核验分。
                count = len(set(expected) & observed)
                max_score = self.rubric.STEPS[step - 1][2]
                # 动作存在是可复核的一个子项，顺序、定量和装配细节暂待独立证据。
                item(step, 2 if max_score >= 4 else 1, count == len(expected), f'3D 实操关键节点 {count}/{len(expected)} · {"、".join(expected)}')

        rows = []
        for n, (title, maximum, planned) in enumerate(self.rubric.STEPS, 1):
            rows.append({'step': n, 'title': title, 'max': maximum, 'plannedAuto': planned,
              'autoMax': sum(check['max'] for check in checks[n]), 'points': sum(check['points'] for check in checks[n]), 'checks': checks[n],
              'reviewMax': maximum - planned if n <= 21 else maximum})
        return {'version': version, 'total': sum(row['points'] for row in rows), 'max': sum(row['autoMax'] for row in rows), 'rows': rows}

    def review_input(self, route_id, evidence, candidate):
        route = self.rubric.ROUTES[route_id]
        selected = candidate if isinstance(candidate, dict) else {}
        rows = []
        for n, prompt in {**self.rubric.OPEN_ITEMS, **self.rubric.REPORT_ITEMS}.items():
            if n == 23 and route_id != 'r1-a': continue
            answer = clean_text(selected.get(str(n)), 900)
            if not answer: continue
            title, maximum, automatic = self.rubric.STEPS[n - 1]
            rows.append({'step': n, 'title': title, 'criterion': prompt, 'max': maximum - automatic, 'answer': answer, 'group': 'report' if n >= 22 else 'foundation'})
        return {'sources': [route['source']], 'route': route['name'], 'location': route['location'],
                'sourceFacts': route['evidence'], 'availableReadings': evidence['readings'], 'answers': rows}

    def workflow_review_input(self, route_id, evidence, preparation, analysis):
        route = self.rubric.ROUTES[route_id]
        citation = self.rubric.WORKFLOW_CITATIONS[route_id].get(preparation['citation'])
        analysis = analysis if isinstance(analysis, dict) else {}
        selected_key = analysis.get('evidenceKey')
        reading = next((entry for entry in evidence['readings'] if selected_key == ':'.join((
            evidence['sampleId'], entry['metric'], '' if entry['time'] is None else str(entry['time'])))), None)
        selected_reading = {**reading, 'sampleId': evidence['sampleId']} if reading else None
        result_text = clean_text(analysis.get('text'), 900)
        payload = self.review_input(route_id, evidence, {})
        if citation and preparation['reason']:
            location = f'PDF 第 {citation[0]} 页 · {citation[1]}'
            payload['answers'].append({'step': 7, 'criterion': '选定方案的理由是否与所引用的文献位置和路线背景相符？',
                'title': '方案依据', 'max': 1, 'answer': preparation['reason'], 'group': 'foundation', 'location': location})
        if selected_reading and result_text:
            payload['answers'].append({'step': 22, 'criterion': '解释这条文献参照读数能支持什么判断，并提出一个可复查的改进。按所选指标核对，依据不足时提示回查。',
                'title': '结果判断与调整', 'max': 4, 'answer': result_text, 'group': 'report',
                'location': f'{evidence["sampleId"]} · {reading["metric"]}', 'reading': selected_reading})
        payload['availableReadings'] = [selected_reading] if selected_reading else []
        return payload

    def view(self, row, final=None):
        result = {'version': row['version'], 'score': json.loads(row['score']) if row['score'] else None,
                'aiStatus': row['review_state'], 'review': json.loads(row['review']) if row['review'] else []}
        if row['version'] == self.rubric.TOTAL_VERSION:
            criteria = [{'step': step, 'title': title, 'max': maximum, 'criterion': criterion}
                        for step, title, maximum, criterion in self.rubric.WRITTEN]
            written = sum(item['suggested'] for item in result['review']) if result['aiStatus'] == 'reviewed' else None
            result.update(revision=row['review_hash'], criteria=criteria, written=written, final=final)
        return result

    def handle(self, data):
        check(isinstance(data, dict), '请求格式有误。')
        action = data.get('action')
        if isinstance(action, str) and action.startswith('course-'):
            return self.handle_portfolio(data)
        if action == 'metadata':
            return self.metadata(data.get('route'))
        run_id, token = data.get('runId'), data.get('token')
        check(isinstance(run_id, str) and re.fullmatch(RUN_ID_RE, run_id) and
              isinstance(token, str) and re.fullmatch(TOKEN_RE, token), '本轮评分凭据无效。')
        digest = sha256(token.encode()).hexdigest()
        self.start()
        with closing(self.database()) as db, db:
            db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT * FROM course_grades WHERE run_id=?', (run_id,)).fetchone()
            if row and not compare_digest(row['token_digest'], digest):
                raise PermissionError('本轮评分凭据不匹配。')
            now = int(time.time())
            if action == 'register':
                if row:
                    plan = json.loads(row['plan'])['plan']
                    incoming = data.get('plan')
                    check(isinstance(incoming, dict) and all(incoming.get(key) == value for key, value in plan.items()), '本轮评分已绑定不同方案。')
                    final = db.execute('SELECT assessment FROM course_grade_finals WHERE run_id=?', (run_id,)).fetchone()
                    return self.view(row, json.loads(final['assessment']) if final else None)
                task, plan = self.validate_plan(data.get('plan'))
                check(plan['runId'] == run_id, '方案编号不一致。')
                version = data.get('version', self.rubric.VERSION)
                full = version in (self.rubric.TOTAL_VERSION, self.rubric.PORTFOLIO_VERSION)
                check(full or version in (self.rubric.VERSION, self.rubric.WORKFLOW_VERSION), '评分量规版本无效。')
                if full or version == self.rubric.WORKFLOW_VERSION:
                    raw = data.get('preparation') if isinstance(data.get('preparation'), dict) else {}
                    citation = clean_text(raw.get('citation'), 60)
                    check(not citation or citation in self.rubric.WORKFLOW_CITATIONS[plan['routeId']], '文献定位与本路线不符。')
                    answers = {'reason': clean_text(raw.get('reason'), 900), 'citation': citation}
                    if full:
                        focus = raw.get('focus')
                        check(focus is None or type(focus) is int and 0 <= focus < 3, '检测指标选择无效。')
                        answers['focus'] = focus
                else:
                    raw = data.get('answers') if isinstance(data.get('answers'), dict) else {}
                    answers = {key: (clean_text(raw.get(key), 60) if not options else raw.get(key))
                               for key, _, _, _, options, _ in self.rubric.choices(self.rubric.ROUTES[plan['routeId']])}
                    check(all(v is None or type(v) in (int, str) for v in answers.values()), '评分作答格式无效。')
                readings = task['groups'][0]['readings']
                if full:
                    check(self.references_path, '基础评分参照尚未配置。')
                    reference = json.loads(self.references_path.read_text(encoding='utf-8'))
                    check(reference['catalogVersion'] == plan['catalogVersion'], '评分参照版本与实验目录不一致。')
                    readings = reference['tasks'][plan['taskId']]
                snapshot = {'plan': plan, 'task': {'groups': [{'readings': readings}]}}
                db.execute('INSERT INTO course_grades (run_id,token_digest,version,route,plan,answers,updated_at) VALUES (?,?,?,?,?,?,?)',
                          (run_id, digest, version, plan['routeId'], canonical(snapshot), canonical(answers), now))
                return {'version': version, 'score': None, 'review': []}
            if not row:
                raise LookupError('尚无本轮评分记录。')
            final = db.execute('SELECT assessment FROM course_grade_finals WHERE run_id=?', (run_id,)).fetchone()
            if action == 'teacher-view':
                self.check_teacher(data)
                return {'authorized': True}
            if action == 'finalize':
                return self.finalize(db, row, data)
            if final:
                return self.view(row, json.loads(final['assessment']))
            if action == 'read':
                return self.view(row)
            check(action == 'complete', '未知评分操作。')
            snapshot = json.loads(row['plan'])
            version = row['version']
            total_version = version == self.rubric.TOTAL_VERSION
            portfolio = version == self.rubric.PORTFOLIO_VERSION
            check(portfolio or total_version or version in (self.rubric.VERSION, self.rubric.WORKFLOW_VERSION) or row['score'], '本轮量规旧版待核验，已保存的实验仍可查看。')
            evidence = self.validate_result(snapshot['plan'], snapshot['task'], data.get('result'), verified=total_version or portfolio)
            result_hash = fingerprint(evidence)
            check(row['result_hash'] in (None, result_hash), '本轮完结证据已经冻结。')
            answers = json.loads(row['answers'])
            score = row['score'] or canonical(self.total_score(row['route'], answers, evidence, version) if total_version or portfolio else
                                               self.score(row['route'], answers, evidence, version))
            review_input = self.total_review_input(row['route'], evidence, answers, data.get('analysis')) if total_version or portfolio else (
                            self.workflow_review_input(row['route'], evidence, answers, data.get('analysis'))
                            if version == self.rubric.WORKFLOW_VERSION
                            else self.review_input(row['route'], evidence, data.get('openAnswers')))
            review_hash = fingerprint(review_input)
            if row['review_hash'] == review_hash and row['score'] and not (
                total_version and row['review_state'] == 'needs-review' and data.get('retry') is True):
                return self.view(row)
            previous_input = json.loads(row['review_input']) if row['review_input'] else {}
            previous_answers = {item['step']: item for item in previous_input.get('answers', [])}
            earlier = {item['step']: item for item in json.loads(row['review'] or '[]')}
            retained = [earlier[item['step']] for item in review_input['answers']
                        if item['step'] in earlier and item == previous_answers.get(item['step'])]
            state = 'course-assessment' if portfolio else 'queued' if review_input['answers'] else 'awaiting-answer'
            if retained and len(retained) == len(review_input['answers']):
                state = 'reviewed'
            db.execute('UPDATE course_grades SET score=?,result_hash=?,review_input=?,review_hash=?,review=?,review_state=?,updated_at=? WHERE run_id=?',
                       (score, result_hash, canonical(review_input), review_hash, canonical(retained), state, now, run_id))
            updated = db.execute('SELECT * FROM course_grades WHERE run_id=?', (run_id,)).fetchone()
        if state == 'queued':
            self.wake.set()
        return self.view(updated)

    def worker(self):
        while not self.stop.is_set():
            self.wake.wait(timeout=3)
            self.wake.clear()
            try:
                while not self.stop.is_set() and self.work_one():
                    pass
            except (OSError, sqlite3.Error):
                pass

    def work_one(self):
        with closing(self.database()) as db:
            row = db.execute("SELECT run_id,review_input,review_hash,review FROM course_grades WHERE review_state='queued' ORDER BY updated_at LIMIT 1").fetchone()
        if not row or not self.slots.acquire(blocking=False):
            return False
        retained = json.loads(row['review'] or '[]')
        try:
            payload = json.loads(row['review_input'])
            old_steps = {item['step'] for item in retained}
            payload['answers'] = [item for item in payload['answers'] if item['step'] not in old_steps]
            total = payload.get('format') == self.rubric.TOTAL_VERSION
            blank = [{'step': item['step'], 'span': '', 'source': payload['sources'][0],
                      'points': 0, 'reason': '未提交本项对应的文字。'} for item in payload['answers'] if not item['answer']] if total else []
            supplied = [item for item in payload['answers'] if item['answer']]
            advice = self.evaluate({**payload, 'answers': supplied}) if supplied else []
            if total:
                advice = [*(advice if isinstance(advice, list) else []), *blank]
            accepted = self.validate_review(payload, advice)
            if total:
                reviewed_steps = {item['step'] for item in accepted}
                missing = [item for item in supplied if item['step'] not in reviewed_steps]
                if missing:
                    follow_up = {**payload, 'answers': missing}
                    accepted.extend(self.validate_review(follow_up, self.evaluate(follow_up)))
            checked = sorted([*retained, *accepted], key=lambda item: item['step'])
            expected = len(self.rubric.WRITTEN) if total else 1
            state = 'reviewed' if len(checked) >= expected else 'needs-review'
        except Exception:
            checked, state = retained, 'needs-review'
        finally:
            self.slots.release()
        with closing(self.database()) as db, db:
            db.execute('INSERT OR IGNORE INTO course_grade_reviews VALUES (?,?,?,?,?,?)',
                (row['run_id'], row['review_hash'], row['review_input'], canonical(checked), state, int(time.time())))
            db.execute('UPDATE course_grades SET review=?,review_state=? WHERE run_id=? AND review_hash=?',
                       (canonical(checked), state, row['run_id'], row['review_hash']))
        return True

    @staticmethod
    def validate_review(payload, advice):
        if not isinstance(advice, list):
            return []
        answers = {item['step']: item for item in payload['answers']}
        verified = []
        for row in advice:
            if not isinstance(row, dict): continue
            step, span, source = row.get('step'), clean_text(row.get('span'), 240), row.get('source')
            if type(step) is not int or step not in answers or any(item['step'] == step for item in verified): continue
            item = answers[step]
            if item['group'] == 'written':
                points, reason = row.get('points'), clean_text(row.get('reason'), 200)
                if (type(points) is not int or not 0 <= points <= item['max'] or not reason
                    or (points > 0 and not span) or (span and span not in item['answer'])):
                    continue
                source = (item.get('reading') or {}).get('source') or payload['sources'][0]
                verified.append({'step': step, 'title': item['title'], 'span': span, 'source': source, 'location': item['location'],
                                 'max': item['max'], 'suggested': points, 'group': 'written', 'reason': reason})
                continue
            if not span or span not in item['answer'] or source not in payload['sources']: continue
            status = row.get('status')
            if status not in ('supported', 'partial', 'check'): continue
            points = item['max'] if status == 'supported' else 1 if status == 'partial' and item['max'] == 2 else None
            verified.append({'step': step, 'span': span, 'source': source, 'location': item.get('location', payload['location']), 'status': status,
                'max': item['max'], 'suggested': points if item['group'] == 'foundation' else None, 'group': item['group'],
                'reason': clean_text(row.get('reason'), 200)})
        return sorted(verified, key=lambda item: item['step'])
