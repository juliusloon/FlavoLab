# REPORT-144：同步 FlavoLab 至 GitHub

## 对应任务
- TASK文件：[TASK-144](../tasks/TASK-144-github-sync.md)
- 状态：Completed
- 基线提交与分支：本地 `main` `67a56a806f87082659617a3d0344c58e24d90355`；远端预同步 `main` `85b9b68e9dcd15ce123b83877756930e6a299c4f`。
- 结果提交：项目快照 `8cc1e0c6c6f656cccdf4e1893473f406d3236bff`；合并并推送 `a85ea03df6c19e82302e5ee20f0dc2de4c749cd2`。任务报告及状态更新随后作为其后代提交推送。
- 授权来源：human_direct，用户要求将项目同步到改名后的 FlavoLab GitHub 仓库。

## 改动文件与职责
| 所在目录与职责 | 文件 | 实际改动及用途 |
| --- | --- | --- |
| 项目代码、运行配置、工程守卫 | 根目录登记文件、`docs/operations/lan-site.md`、`package.json`、`platforms/lab3d-source/`、`portal/`、`scripts/`、`src/`、`tests/` 中的既有变更 | 390路径快照提交；精确逐文件差异由 `git show --stat 8cc1e0c6c6f656cccdf4e1893473f406d3236bff` 提供，20,315行新增、14,729行删除 |
| 既有任务合同与报告 | `docs/tasks/TASK-132`—`TASK-143`、`docs/reports/REPORT-132`—`REPORT-143` | 纳入此前未提交的项目记录 |
| 本次同步合同 | `docs/tasks/TASK-144-github-sync.md` | 记录同步范围、远端历史处理和验收门槛 |
| 本次同步记录 | `docs/reports/REPORT-144-github-sync.md` | 记录远端身份、提交与推送结果 |
| 当前事实/里程碑 | `STATE.md`、`PROGRESS.md` | 登记GitHub同步事实，三门状态不变 |
| 本地Git配置 | `.git/config`、`.git/info/exclude` | 配置 `origin` 与 `main` 上游；仅本机排除 `.qwen/`，不纳入项目提交 |

## 实际操作与观察
1. 确认公开仓库为 `https://github.com/juliusloon/FlavoLab`，默认分支是 `main`；此前本地未配置remote。
2. 远端历史与本地历史没有共同祖先。预检显示远端有27个本地分支没有的提交、本地有4个远端没有的提交。远端在操作期间保持 `85b9b68`。
3. 创建 `origin` 后，以 `8cc1e0c` 提交合同前已有的390个工作区路径变更。该提交包含此前的任务/报告和本TASK，不包含 `.qwen/`。
4. 用 `--allow-unrelated-histories -s ours` 创建合并提交 `a85ea03`：保留原远端历史为第二父提交，并让当前项目树采用本地已记录状态。没有强推或重写历史。同步前远端与最终项目树相比有1,007个路径差异（888新增、45修改、28删除、46重命名）；这些旧文件的提交历史仍保留在合并父历史中。
5. 普通推送成功：GitHub `main` 从 `85b9b68` 前进至 `a85ea03`，远端查询SHA与本地合并提交一致。最终任务记录随之后的普通推送提交并入同一主线。
6. 初次Git fetch遇到TLS连接中断，HTTP/1.1重试成功；没有改动远端或本地项目文件来绕过该问题。
7. Git缺少提交者配置，按本地现有提交惯例仅在仓库级设为 `Cano <cano@localhost>` 后提交；未修改全局Git身份。

## 验证
| 执行命令/检查 | 分母、结果和证据 |
| --- | --- |
| `gh repo view juliusloon/FlavoLab --json nameWithOwner,url,isPrivate,defaultBranchRef` | 仓库名、公开属性与默认分支均符合目标 |
| `git diff --check`、`git diff --cached --check` | 均退出码0；未发现空白错误。Git提示部分工作副本CRLF在后续触及时将归一为LF |
| 暂存路径边界与密钥模式审计 | 390路径；`.qwen/`、`data/derived/`、`data/private/`、`temp/`、本地版权/汇报材料均未暂存；4类字面凭据模式命中0；密钥文件名命中0 |
| `git merge-base --is-ancestor 85b9b68... HEAD` 与本地基线祖先检查 | 两项均通过；远端旧提交和本地旧基线均可从合并后 `main` 到达 |
| `git push -u origin main` 和 `git ls-remote origin refs/heads/main` | 普通推送成功，SHA与本地同步合并提交相同；报告/状态提交推送后再次核对主线一致 |
| `git status --short --branch` | 最终工作区干净，`main` 跟踪 `origin/main` |
| 产品测试 / GitHub CI | 本TASK未手动运行产品测试，也未核验CI状态；本任务只验收Git同步 |

## 与任务合同的偏差
无。远端差异没有共同祖先，按TASK约定使用保留双方历史的非强制合并。TLS首次读取失败及重试过程如上记录。

## 数据、许可与审核门
- `research_evaluation`：状态未改变；同步不代表研究来源得到独立化学实验验证。
- `teaching_case_review`：未改变历史状态；教师/导师审核仍不作为使用流程门槛，也未伪造已审核。
- `public_teaching_release`：状态未改变；本次Git推送不等于完成许可、数据再分发、权限/安全或平台部署验收。
- TASK-008登记的三份公开PDF仍受精确路径/SHA范围约束；本次未新增来源PDF或私有数据。

## 已发现但未改的问题
- Git报告部分工作副本文件为CRLF，提交时按属性归一为LF；本TASK未做全仓EOL重写。
- GitHub Actions状态未查询；需要时可单独按授权检查CI。

## 遗留风险、仓库与CI
- 仓库：`https://github.com/juliusloon/FlavoLab`；分支：`main`；合并提交：`a85ea03`，最终报告/状态提交位于其后。
- 本地remote `origin` 和上游跟踪已设置；`.qwen/` 只在本机 `.git/info/exclude` 排除，其他成员不会自动继承此规则。
- 远端旧树与当前项目树差异较大；原始提交未删除，但旧文件不会出现在当前HEAD工作树，需从历史提交查阅。
- 工作区最终干净。未运行产品测试，未确认GitHub CI结论。

## 建议的下一TASK
无。本任务完成后等待新的明确授权。
