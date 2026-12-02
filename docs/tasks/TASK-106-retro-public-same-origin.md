# TASK-106：FlavoRetro 入口公网同源化

## 合同元数据
- 任务ID：TASK-106
- 状态：In Progress
- 基线分支：当前工作区
- 基线提交：执行时 git rev-parse HEAD 记录于 REPORT
- 授权来源：human_direct（所有者 ljx 2026-11-20 对话指令"修掉。修完之后,你要保证 flc.zju.edu.cn 在公网能够正常打开"）
- 人工负责人：ljx
- 执行者：Kimi Code agent
- 修改预算（逐路径允许清单）：
  - portal/src/services/retroCourse.js
  - portal/src/components/home/HomeBottom.vue
  - portal/dist/**（仅 npm run build 产物）
  - /home/ljx/flc-proxy/default.conf（仓库外运维配置,nginx 反代）
  - docs/reports/REPORT-106-retro-public-same-origin.md、STATE.md
- 关联ADR：无（运维反代决定记录于 REPORT）

## 目标
flc.zju.edu.cn 公网访问时,首页与课程页的 FlavoRetro 逆合成工作台入口可用:入口改为同源相对路径 `/retro/`,由网关 nginx 反代到本机 127.0.0.1:8877,消除写死的 8877/8769/8766 端口与 127.0.0.1 内网地址。

## 背景与已核实事实
- 学校网关将 flc.zju.edu.cn 公网解析 210.32.132.45 的 80 转发至 10.70.160.64:80;本机 nginx（Docker host 网络,flc-proxy）反代至 10.70.160.64:8766（dev.py serve,所有者指定端口）。公网页面与 /api/health 已实测 200。
- retroCourse.js 写死 url.port='8877';HomeBottom.vue 写死 http://127.0.0.1:8877 且仅本机可见;CoursePage.vue iframe 使用 retroCourseUrl()。
- FlavoRetro（/home/ljx/FlavoRetro,127.0.0.1:8877）前端资源全部绝对路径:/style.css、/app.js、/textbook、/api/*、/teaching-examples.json;app.js 另有 lab.port='8769'（已过时）与 lab.port='8766' 两处回跳门户的写死端口。无 WebSocket。
- 网关仅转发 80/443,无法直接暴露 8877。

## 范围
### 允许项
- 上述预算清单内的入口路径改写与 nginx /retro/ 子路径反代（sub_filter 重写上游绝对路径与两处回跳端口）。
- portal 重新构建。
### 禁止项
- 不改 FlavoRetro 仓库任何文件（其 AGENTS.md 要求独立 TASK 批准）。
- 不改 scripts/serve_lab.py、科学内容、数据、许可登记。
- 不声称 public_teaching_release 门通过;本任务仅为所有者指令的访问链路工程,发布验收独立。
### 涉及目录及文件职责
| 目录职责 | 文件 | 当前状态与拟改动 |
| --- | --- | --- |
| 门户服务层 | portal/src/services/retroCourse.js | 写死 8877 → 同源 /retro/ |
| 首页组件 | portal/src/components/home/HomeBottom.vue | 本机限定链接 → 公网同源链接 |
| 运维反代 | /home/ljx/flc-proxy/default.conf | 新增 /retro/ location |

## 非目标
- AI 辅导模型配置、HTTPS 证书、8877 以外的其它子服务公网化、FlavoRetro 源码改造。

## 必须执行的操作
1. retroCourse.js 返回 `/retro/?course=isoquercitrin`。
2. HomeBottom.vue 链接改 `/retro/?course=isoquercitrin`,移除 localHost 限定与过时文案。
3. nginx 增加 /retro/ 反代:proxy_pass http://127.0.0.1:8877/;sub_filter 重写 href/src 绝对路径、'/api/、"/api/、`/api/、/teaching-examples.json、lab.port='8769'/'8766' → '';proxy_redirect / /retro/;清空上游 Accept-Encoding。
4. portal npm run build;nginx -t && reload。
5. 验证:根目录 npm test;经域名 curl /retro/、/retro/app.js、/retro/api/status、/retro/textbook、/retro/style.css、/retro/teaching-examples.json,确认重写生效且无残留绝对内网引用;公网视角由所有者手机流量实测。

## 验收标准
- [ ] 代码/文档/数据路径与工件责任匹配。
- [ ] npm test 通过;域名访问 /retro/ 全链路 200 且资源路径同源。
- [ ] 公网（国内）浏览器首页与课程页可打开 FlavoRetro 并完成一次搜索;由所有者实测确认。
- [ ] 科学、教学、公开三个门不越权:本任务不改变三门状态。

## 验证
    cd /home/ljx/FlavoGlycoLab-Vue && npm test
    curl -s http://flc.zju.edu.cn/retro/ | grep -o 'src="[^"]*"'
    curl -s -o /dev/null -w '%{http_code}' http://flc.zju.edu.cn/retro/api/status

## 停止条件
- sub_filter 无法覆盖上游某类绝对引用导致功能损坏且无法在 nginx 层修复 → 停止,报告,另议 FlavoRetro 源码 TASK。
- 构建或测试失败 → 停止,不降级绕过。

## 报告要求
生成 docs/reports/REPORT-106-retro-public-same-origin.md,更新 STATE.md。不自动执行下一 TASK。
