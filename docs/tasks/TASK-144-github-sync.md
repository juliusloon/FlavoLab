# TASK-144：同步 FlavoLab 至 GitHub

## 合同元数据
- 任务ID：TASK-144；状态：In Progress。
- 基线分支：本地 `main`。
- 基线提交：`67a56a806f87082659617a3d0344c58e24d90355`；预检远端 `main`：`85b9b68e9dcd15ce123b83877756930e6a299c4f`。
- 授权来源：human_direct，用户要求将项目同步到改名后的 FlavoLab GitHub 仓库。
- 人工负责人：项目所有者；执行者：Cano。
- 修改预算：仅包含合同创建前工作区中已有的 Git 变更（预检为356个已跟踪路径差异、24个删除、34个未跟踪文件）和本TASK/REPORT及STATE/PROGRESS的必要登记。既有变更限定为根目录登记文件、`docs/operations/lan-site.md`、`package.json`、`platforms/lab3d-source/`、`portal/`、`scripts/`、`src/`、`tests/`，以及 `docs/tasks/TASK-132`—`TASK-143`、`docs/reports/REPORT-132`—`REPORT-143`；不纳入合同后新生路径。`.qwen/` 本机工作流记录明确排除。
- 远端：`https://github.com/juliusloon/FlavoLab`，公开仓库，默认分支 `main`。
- 关联ADR：无。

## 目标
将当前 FlavoLab 项目工作区及已记录任务同步到改名后的 GitHub 仓库 `juliusloon/FlavoLab`，保留本地与远端已有提交历史，并使远端 `main` 指向同步后的项目树。工程同步不改变科学证据、教学验收或公众发布状态。

## 背景与已核实事实
- 当前本地 `main` 与 GitHub `main` 没有共同祖先；远端在预检时为 `85b9b68`（27个远端独有提交），本地为 `67a56a8`（4个本地独有提交）。
- 首次远端读取发生TLS中断；HTTP/1.1重试已成功获取远端对象。正式推送前必须复核远端分支SHA未变化。
- 工作区有大量既有改动，包含TASK-132—143的源码、合同和报告，STATE已登记到TASK-143。
- `.qwen/` 含权限为私有的本机流程快照、运行日志和工具记录，不属于项目交付物。
- 按TASK-008，`metadata/public_sources.json`登记的三份公开PDF可随其精确路径和SHA保留；其余raw/derived/private、旧模型、凭据和本机材料不得进入Git。

## 范围
### 允许项
- 添加 GitHub remote `origin` 指向 `https://github.com/juliusloon/FlavoLab.git`。
- 提交合同前已有且处于工作区Git状态中的项目改动；完整状态清单由本TASK授权路径及同步提交记录界定。
- 新建本TASK与对应REPORT，并按治理要求最小更新 `STATE.md`、`PROGRESS.md`。
- 以非强制合并提交保留远端历史，再将本地 `main` 推送到远端 `main`。

### 禁止项
- 不使用 `--force`/`--force-with-lease`，不重写或删除远端历史。
- 不纳入 `.qwen/`、被忽略的本机材料、`temp/`、私有来源、凭据或未登记数据。
- 不修改科学事实、证据状态、教学验收或公众发布门。
- 不部署生产服务、不启动下一个TASK、不运行与本同步无关的测试。

### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| GitHub项目远端 | `origin`、`main` | 当前未配置remote；新增指向改名后的公开仓库，非强制更新主线 |
| 当前代码与任务记录 | 上述既有Git工作区变更 | 按已存在的工作区状态提交；不扩展到合同后的新路径 |
| TASK合同 | `docs/tasks/TASK-144-github-sync.md` | 本文件记录事前范围与同步门槛 |
| 事后记录 | `docs/reports/REPORT-144-github-sync.md` | 记录实际提交、推送SHA及验证分母 |
| 当前事实/里程碑 | `STATE.md`、`PROGRESS.md` | 只登记同步完成事实；保留三门状态 |
| 本机流程资料 | `.qwen/` | 私有本地快照，禁止入Git |

## 非目标
- 不在本轮补做或重审既有TASK-132—143的业务验收。
- 不改变本地项目相对远端历史中删减文件的当前工作树状态；远端旧提交通过合并父历史保留。
- 不因公开GitHub存在或同步成功而宣称项目可公开教学发布。

## 必须执行的操作
1. 确认仓库身份、默认分支、当前远端SHA及分支分歧；远端有新提交时重新审阅后再继续。
2. 明确排除 `.qwen/`，检查待提交清单、忽略规则与科学/许可边界。
3. 运行 `git diff --check`；不运行产品测试。
4. 提交合同允许的既有工作树改动。
5. 用保留两个历史的非强制合并方案整合远端主线；同步前再次核验远端SHA。
6. 普通推送到 `origin/main`，核验远端SHA与本地目标提交一致。
7. 写REPORT并更新STATE/PROGRESS，再提交和推送记录。

## 验收标准
- [ ] remote URL和目标仓库确认无误，远端 `main` 更新不使用强推。
- [ ] 远端原有27个提交及本地提交历史均可从合并后 `main` 到达。
- [ ] 同步提交只包含授权变更，不包含 `.qwen/`、凭据或受限数据。
- [ ] `git diff --check`通过；同步后工作区干净。
- [ ] GitHub `main` SHA与本地最终提交SHA一致。
- [ ] REPORT/STATE/PROGRESS记录实际结果；科学、教学、公众发布门均保持原状态。

## 验证
    git diff --check
    git status --short
    git log --oneline --graph --decorate --all
    git ls-remote origin refs/heads/main
    git merge-base --is-ancestor <远端预同步SHA> HEAD
    git merge-base --is-ancestor <原本地HEAD> HEAD

## 停止条件
- 远端主线在复核时前进或出现身份/仓库不符。
- 发现待同步材料违反登记许可、隐私或数据边界。
- 需要强推、删除远端历史，或GitHub拒绝普通推送。
- Git合并后无法证明本地工作树为获授权的同步目标。

## 报告要求
生成 `docs/reports/REPORT-144-github-sync.md`，记录提交数、文件分母、两段历史保留验证、远端最终SHA、失败/偏差；更新STATE/PROGRESS。不得自动启动下一TASK。
