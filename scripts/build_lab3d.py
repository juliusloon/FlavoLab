#!/usr/bin/env python3
"""Build the imported 5177 app and add the host's navigation affordance."""
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'platforms' / 'lab3d-source'
npm = shutil.which('npm')
if npm is None:
    sys.exit('3D 构建需要 Node.js 和 npm。')
subprocess.run([npm, 'run', 'build'], cwd=SOURCE, check=True)
link = ('<nav aria-label="主平台导航" style="padding:10px 18px;background:#f2f8f5;'
        'font:14px system-ui,sans-serif"><a href="/#/home" target="_top" '
        'style="color:#176b5b">← 返回 FlavoGlycoLab 平台</a></nav>')
for name in ('design.html', 'results.html'):
    target = SOURCE / 'dist' / name
    html = target.read_text(encoding='utf-8')
    if html.count('<body>') != 1:
        raise RuntimeError(f'{name}: expected one <body>')
    target.write_text(html.replace('<body>', '<body>' + link, 1), encoding='utf-8')
print('3D lab built with host navigation')
# TASK-121: 构建末尾生成 .gz 兄弟（含注入导航后的 HTML），供 serve_lab 协商直供。
subprocess.run([sys.executable, str(ROOT / 'scripts' / 'precompress_assets.py')], check=True)
