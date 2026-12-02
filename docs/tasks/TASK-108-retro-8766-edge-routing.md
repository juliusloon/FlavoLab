# TASK-108：8766 入口逆合成引擎可达性修复

## 合同元数据
- 任务ID：TASK-108
- 状态：Done（见 REPORT-108）
- 基线分支：当前工作区
- 基线提交：执行时 git rev-parse HEAD 记录于 REPORT
- 授权来源：human_direct（所有者 ljx 2026-11-20 对话指令"http://flc.zju.edu.cn:8766/#/experiments?view=retro&from=intro 内的逆合成引擎現在不能正常訪問，解決問題"）
- 人工负责人：ljx
- 执行者：Kimi Code agent
- 修改预算（逐路径允许清单）：
  - /home/ljx/flc-proxy/default.conf（仓库外运维配置，nginx 反代）
  - 运行进程调整：dev.py serve 由 10.70.160.64:8766 迁至 127.0.0.1:8767（不改代码）
  - docs/reports/REPORT-108-retro-8766-edge-routing.md、STATE.md、docs/operations/lan-site.md（仅入口拓扑描述）
- 关联ADR：无（运维拓扑决定记录于 REPORT）

## 目标
凡能到达本机 8766 端口的入口（校园网直连 http://10.70.160.64:8766、http://10.70.194.126:8766，以及域名解析到本机的 flc.zju.edu.cn:8766），实验页 `#/experiments?view=retro` 内嵌的同源 `/retro/` 逆合成工作台可正常加载，与既有 :80/:8769 入口行为一致。

## 背景与已核实事实（Phase 1 证据）
- 课程页 retro iframe 使用同源 `/retro/?course=isoquercitrin`（portal/src/services/retroCourse.js，TASK-106 设计）。
- `/retro/` 仅由 flc-proxy nginx（Docker host 网络）反代 127.0.0.1:8877；nginx 现监听 80 与 8769。
- 8766 当前由 dev.py serve（pid 4081681，nohup，bind 10.70.160.64）直接监听，无 `/retro/` 路由：`curl http://10.70.160.64:8766/retro/` → 404，iframe 加载失败即用户所见故障。
- FlavoRetro 引擎本体健康：127.0.0.1:8877 `/api/health` 200；经 nginx :80 的 `/retro/` 页面与 API 今日多次外部实测 200（nginx 日志）。
- 学校网关仅转发 80/443（TASK-106 核实）；公网 :8766 是否可达取决于网关，不在本任务控制范围。公网正式入口为 http://flc.zju.edu.cn/（80）。
- dev.py 默认端口即 8767，当前空闲；8768 为另一仓库 FlavoGlycoLab-final 服务，不受影响。

## 范围
### 允许项
- nginx 增加 `listen 8766;`，`location /` 上游改为 127.0.0.1:8767；nginx -t && reload。
- dev.py serve 以 `--bind 127.0.0.1 --port 8767` 重启（同一仓库、同一 dist、同一 profile=public）。
### 禁止项
- 不改本仓库与 FlavoRetro 仓库任何源码、科学内容、数据、许可登记。
- 不改 8768/8877/8878 等其它服务。
- 不声称 public_teaching_release 门通过；三门状态不变。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 运维反代 | /home/ljx/flc-proxy/default.conf | listen 80/8769 → 增加 8766；上游 10.70.160.64:8766 → 127.0.0.1:8767 |
| 门户服务进程 | dev.py serve（运行态） | bind 10.70.160.64:8766 → 127.0.0.1:8767 |

## 非目标
- 学校网关端口转发变更、HTTPS、公网 :8766 可达性保证、AI 导师配置。

## 必须执行的操作
1. 启动新 dev.py 实例于 127.0.0.1:8767，验证 `/` 与 `/api/health` 200。
2. 停止旧 8766 实例；更新 nginx 配置并 reload（nginx -t 先行）。
3. 验证：10.70.160.64:8766 与 127.0.0.1:8766 的 `/`、`/retro/?course=isoquercitrin`、`/retro/api/status`、`/retro/app.js` 均 200；:80 与 :8769 回归不变；`/retro/app.js` 无内网地址/端口残留。
4. 浏览器实测 `http://10.70.160.64:8766/#/experiments?view=retro&from=intro`：iframe 加载成功、无页面报错。
5. 公网视角（域名 :8766 与 :80）由所有者实测确认；本机公网不可达为既知限制。

## 验收标准
- [x] 8766 入口 `/retro/` 全链路 200，iframe 浏览器实测可加载。
- [x] :80/:8769 入口行为回归不变。
- [x] 未改任何仓库源码；三门状态不变。

## 验证
    curl -s -o /dev/null -w '%{http_code}' http://10.70.160.64:8766/retro/?course=isoquercitrin
    curl -s -o /dev/null -w '%{http_code}' http://10.70.160.64:8766/retro/api/status
    curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8769/retro/

## 停止条件
- nginx -t 失败或 reload 后既有入口损坏 → 立即回滚配置并恢复旧 dev.py 监听，报告。
- 8767 端口被占或新实例 doctor 失败 → 停止，不降级绕过。

## 报告要求
生成 docs/reports/REPORT-108-retro-8766-edge-routing.md，更新 STATE.md 与 docs/operations/lan-site.md 拓扑描述。不自动执行下一 TASK。