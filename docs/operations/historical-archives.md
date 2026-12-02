# 历史证据冷归档

从 Vue 仓库根目录使用 `data/private/archives/temp-cold-20261121/`。其中的 21 份 TASK-124 归档与原文件级校验清单按原字节迁入，属本地受限资料。

## 核验与恢复

先核对下表对应的压缩包 SHA-256。用独立的空目录还原并核对文件级清单，再按需要交接证据。以 TASK-110 为例，从仓库根目录执行：

```bash
archive_dir="$PWD/data/private/archives/temp-cold-20261121"
task=task-110
mkdir -p temp/archive-restore
sha256sum "$archive_dir/$task.tar.zst"
tar --zstd -xf "$archive_dir/$task.tar.zst" -C temp/archive-restore
(cd "temp/archive-restore/$task" && sha256sum -c "$archive_dir/manifests/$task.sha256")
```

早期归档的 manifest 条目以 `task-xxx/` 开头，执行文件级核验时进入 `temp/archive-restore`。后期条目以 `./` 开头，进入归档解出的任务子目录。符号链接另见同目录对应清单。

## 已归档目录
| 任务目录 | 归档文件 | 归档 SHA256 | 原 REPORT 引用 |
| --- | --- | --- | --- |
| task-095 | task-095.tar.zst | c0cae6c125626cfdb1f0cf5831a216d479ccc93dff1393bf7af9002e6f06c696 | ../reports/REPORT-095-route-map-immersive-refinement.md |
| task-096-charter-before | task-096-charter-before.tar.zst | cca0732963ee90779f79da726b749de9dcd654e17760735cb30931ee93c96ef3 | ../reports/REPORT-096-five-route-defect-repair.md（合同变更前快照） |
| task-097 | task-097.tar.zst | ec839dbb0eab3e4eaf713caf1a902f62f88d6b774df25c1dee16ebaf31487120 | ../reports/REPORT-097-flavoretro-course-entry.md |
| task-098 | task-098.tar.zst | 83b0b12dbe8ab450e89127244dbfedfbeb585e1247d521aaf4c9be8ecede8574 | ../reports/REPORT-098-retrosynthesis-in-learning-journey.md |
| task-099 | task-099.tar.zst | 6434a6f5804efebc8ec0c6c9bfa49100a7461fb9bbf4652212c29a36318b64c8 | ../reports/REPORT-099-cover-layout.md |
| task-100 | task-100.tar.zst | 2295493f6c811e03e4b53a0547f0643b770500cd007985a24370e5ad0729a26f | ../reports/REPORT-100-unified-course-shell.md |
| task-101 | task-101.tar.zst | 22783f7cf5132e36656e7e8ecbde4c9ae9255fd97558fdb4092184df6e47fa2e | ../reports/REPORT-101-cover-content-and-insets.md |
| task-102 | task-102.tar.zst | da79e846befc9a97b5fe55c2daf634ea2c87e51424d91234b3a5461a65b435d2 | ../reports/REPORT-102-cover-insets-only.md |
| task-103 | task-103.tar.zst | 50636d03114b150d23cd7367c3909366057258a93eec78385ca38b54da35f856 | ../reports/REPORT-103-full-viewport-3d-bench.md |
| task-104 | task-104.tar.zst | 98697d40655d10dda2896415a8b3165a1ccc8a86d6c80736f046201fe681c710 | ../reports/REPORT-104-cover-inline-content.md |
| task-096 | task-096.tar.zst | 063f189d82e03df6a35ca852c28320ad84a0eb6d16a2e31daf51e91efd12de7a | ../reports/REPORT-096-five-route-defect-repair.md |
| task-105 | task-105.tar.zst | 4946f24d018b49fb7bd8440f45b1c443bf41ee6fc5b2cdafaa3c8cd06b58e523 | ../reports/REPORT-105-current-course-notebook.md |
| task-107 | task-107.tar.zst | 469744004698650f28954759dbd392a270c6c448d54a446880dcfc35f4561136 | ../reports/REPORT-107-homepage-title.md |
| task-108 | task-108.tar.zst | 94ec9312ca7864b9c915aa37f8731b7388ca5f91b99931aa3381c052331fc2b0 | ../reports/REPORT-108-retro-8766-edge-routing.md |
| task-110 | task-110.tar.zst | 290968ea25c600acbbd36c41e30c83addb91bb071e8c5d6277e642f2275caee3 | ../reports/REPORT-110-course-notebook-review.md |
| task-111 | task-111.tar.zst | be8e4f6457b54187b8ceee798b27d8898717f9aba245d0e30e54325439c9bdc5 | ../reports/REPORT-111-guided-notebook-teacher-view.md |
| task-112 | task-112.tar.zst | e8a1a6adf6e0074b64372ea99869eb3d0280fcd385931c4baecc4ca6998aace1 | ../reports/REPORT-112-r1-reader-teaching-guide.md |
| task-113 | task-113.tar.zst | 99af9897ea4dd413a15a97ec4fced1121f5e1e6b17f695171dd8f73964286c23 | ../reports/REPORT-113-serving-capacity.md |
| task-114 | task-114.tar.zst | 15fe27144abf17bea10b97ff1fdae12ed7c0848059ae859ba5cf19817292899a | ../reports/REPORT-114-r1-fulltext.md |
| task-115 | task-115.tar.zst | 21096d9848296ccafdfe5c82b6881a66aeb4a1e6f46ceb3a4b37000a392efd47 | ../reports/REPORT-115-enable-local-strata-tutor.md |
| task-116 | task-116.tar.zst | fc7542ad8ecfcdd8ac2c489f7896d4d8c176dd88aa20dce2e59718129b39a6eb | ../reports/REPORT-116-literature-question-notes.md |

## task-096 特别说明
- **STATE/REPORT-096 明令留存证据**（rollback-a8-to-a7.json、before-rollback-a8-to-a7-20261118-203313.tgz、before-*.tgz、before-a4/a5/a6 等）已完整随归档保存，特别标注清单（含逐项 SHA）：`manifests/task-096.preserved-evidence.sha256`（163 项）。
- **未归档保留项**：`temp/task-096/qa/keyword-regression/`（近24h有写入，是 portal/tests/keyword-tips.browser.mjs 关键词回归的活跃输出路径，并行会话使用）原样保留在原路径。归档内 stage/temp/… 与 stage-a6/temp/… 下的同名历史快照副本不受影响、已归档。
- **handoff 冗余副本**：a9-lab/handoff、h2-lab/handoff、stage/platforms/lab3d-source/handoff（各约49M，与主本字节级相同）随归档保存；主本 `platforms/lab3d-source/handoff` 保留不动。
- 归档内 26 个符号链接按链接原样保存（指向 live 工作区的 node_modules/data/docs 等，见 manifests/task-096.symlinks.txt）；恢复后链接仍指向原绝对路径。

## 未归档（最终状态）
已全部归档完毕（一期 11 目录＋二期 10 目录，2026-11-21）。**未归档保留项**：temp/task-096/qa/keyword-regression/（关键词回归活跃输出路径，原样保留）；temp/task-094（范围外，未在合同范围）；temp/task-120~124（活跃任务工件）；temp/ 根下非 task 文件、data/raw|private、其它工作区。
二期说明：task-105/107/108/110~116 经 ctime 核实其"新 mtime"为证据生成时间戳（最新文件年龄 ≥16h，无 6h 内活动），按同一协议归档（manifest＋tar 列表一致＋抽样解包＋符号链接单独登记 .symlinks）。
