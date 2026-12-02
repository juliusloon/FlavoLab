#!/usr/bin/env python3
"""TASK-121: 构建期为静态资产生成 gzip -9 .gz 兄弟文件，供 serve_lab 协商直供。

范围：portal/dist/assets（递归）、platforms/lab3d-source/dist 的 assets/、models/
与根文件、portal/legacy/student（递归）。仅 {.js,.css,.json,.svg,.html,.glb}；
png/webp/pdf/ico 等已压缩类型不处理。原资产字节不改。

新鲜度约定：.gz 的 mtime 复制为源文件 mtime；serve_lab 以
.gz mtime >= 源 mtime 且非空判定新鲜，过期/缺失自动回退 identity。
幂等：新鲜 .gz 跳过；写入经临时文件原子替换，可重复运行。
"""
from __future__ import annotations

import argparse
import gzip
import os
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
EXTENSIONS = {'.js', '.css', '.json', '.svg', '.html', '.glb'}


def _eligible(path: Path) -> bool:
    return path.is_file() and path.suffix in EXTENSIONS


def collect_targets(root: Path):
    """ Yield (label, path) for every compressible asset under the serving roots."""
    portal_assets = root / 'portal/dist/assets'
    if portal_assets.is_dir():
        for p in sorted(portal_assets.rglob('*')):
            if _eligible(p):
                yield 'portal/dist/assets', p
    lab = root / 'platforms/lab3d-source/dist'
    for sub in ('assets', 'models'):
        d = lab / sub
        if d.is_dir():
            for p in sorted(d.rglob('*')):
                if _eligible(p):
                    yield f'lab3d/{sub}', p
    if lab.is_dir():
        for p in sorted(lab.iterdir()):
            if _eligible(p):
                yield 'lab3d/root', p
    student = root / 'portal/legacy/student'
    if student.is_dir():
        for p in sorted(student.rglob('*')):
            if any(part.startswith('.') for part in p.relative_to(student).parts):
                continue
            if _eligible(p):
                yield 'legacy/student', p


def compress_one(src: Path) -> str:
    """Return 'skipped' when a fresh nonempty .gz exists, else 'compressed'."""
    gz = src.with_name(src.name + '.gz')
    src_stat = src.stat()
    try:
        gz_stat = gz.stat()
        if gz_stat.st_size > 0 and gz_stat.st_mtime_ns >= src_stat.st_mtime_ns:
            return 'skipped'
    except OSError:
        pass
    tmp = gz.with_name(gz.name + '.tmp')
    try:
        with src.open('rb') as fi, tmp.open('wb') as raw:
            with gzip.GzipFile(filename='', mode='wb', fileobj=raw,
                               compresslevel=9, mtime=0) as fo:
                shutil.copyfileobj(fi, fo, 1024 * 1024)
        os.replace(tmp, gz)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    os.utime(gz, ns=(src_stat.st_atime_ns, src_stat.st_mtime_ns))
    return 'compressed'


def precompress(root: Path, verbose: bool = True) -> dict:
    stats = {}
    for label, path in collect_targets(root):
        entry = stats.setdefault(label, {'compressed': 0, 'skipped': 0,
                                         'source_bytes': 0, 'gz_bytes': 0})
        action = compress_one(path)
        entry[action] += 1
        entry['source_bytes'] += path.stat().st_size
        entry['gz_bytes'] += path.with_name(path.name + '.gz').stat().st_size
    if verbose:
        total_c = sum(e['compressed'] for e in stats.values())
        total_s = sum(e['skipped'] for e in stats.values())
        for label, e in stats.items():
            ratio = e['gz_bytes'] / e['source_bytes'] if e['source_bytes'] else 0
            print(f"[precompress] {label}: compressed={e['compressed']} skipped={e['skipped']} "
                  f"source={e['source_bytes']}B gz={e['gz_bytes']}B ratio={ratio:.3f}")
        print(f'[precompress] total: compressed={total_c} skipped={total_s}')
    return stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT,
                        help='项目根（默认脚本所在仓库根）')
    parser.add_argument('--quiet', action='store_true')
    args = parser.parse_args()
    precompress(args.root, verbose=not args.quiet)


if __name__ == '__main__':
    main()
