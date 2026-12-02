# REPORT-108：8766 入口逆合成引擎可达性修复

## 合同元数据
- 任务ID：TASK-108（对应 docs/tasks/TASK-108-retro-8766-edge-routing.md）
- 授权来源：human_direct（所有者 ljx 2026-11-20 对话指令）
- 基线提交：分支 codex/vue-integration 尚无任何提交（unborn branch），无 HEAD 可记录；改动以本报告与 Git 状态为准
- 执行者：Kimi Code agent
- 完成时间：2026-11-20

## 故障与根因（事前调查证据）
- 现象：`http://flc.zju.edu.cn:8766/#/experiments?view=retro&from=intro` 页面可开，但内嵌逆合成工作台不可用。
- 课程页 iframe 使用同源 `/retro/?course=isoquercitrin`（TASK-106 设计），该路径仅由 flc-proxy nginx 反代 127.0.0.1:8877。
- 修复前 nginx 只监听 80/8769；8766 由 dev.py serve（bind 10.70.160.64）直接监听，无 `/retro/` 路由。实测 `curl http://10.70.160.64:8766/retro/` → 404，即 iframe 加载失败的直接原因。
- FlavoRetro 引擎本体健康：8877 `/api/health` 200；当日外部用户经 :80 的 `/retro/` 页面与 API 多次 200（nginx 日志）。故障仅在 8766 入口的边缘路由缺失，不是引擎或门户代码缺陷。

## 实际改动（全部为运维态，未改任何仓库源码）
1. 新启动 dev.py serve 实例：`--bind 127.0.0.1 --port 8767`（pid 4141709，日志 /tmp/flavoglycolab-8767.log，profile=public，与原实例同一仓库与 dist）。启动前 doctor 通过；`/` 与 `/api/health` 200，health 响应与旧实例逐字一致（configured:false）。
2. 停止旧 8766 实例（pid 4081681）。
3. /home/ljx/flc-proxy/default.conf（仓库外）：server 块增加 `listen 8766;`；`location /` 上游 `http://10.70.160.64:8766` → `http://127.0.0.1:8767`。`nginx -t` 通过后 reload。
4. 本仓库仅新增/更新文档：TASK-108、本报告、STATE.md、docs/operations/lan-site.md 注记；验证脚本与截图在 temp/task-108/（不入 Git 责任工件）。

## 验证分母与结果
- curl 矩阵：4 入口（10.70.160.64:8766、127.0.0.1:8766、127.0.0.1:80、127.0.0.1:8769）× 5 路径（/、/retro/?course=isoquercitrin、/retro/api/status、/retro/app.js、/api/health）= 20/20 均 200。
- 域名与第二网卡：`http://flc.zju.edu.cn:8766/retro/`（本机校园 DNS 解析 10.70.160.64）200；`http://10.70.194.126:8766/retro/` 200。
- 重写残留：8766 入口 `/retro/app.js` 中 `'/api/`、8877、127.0.0.1、写死 lab.port 计数为 0；两处回跳均为 `lab.port=location.port`。
- 浏览器实测（headless Chromium，temp/task-108/retro-8766-browser.mjs）：3 入口（10.70.160.64:8766、flc.zju.edu.cn:8766、127.0.0.1:80）打开用户原 URL 路径 `#/experiments?view=retro&from=intro`，iframe 均加载出 FlavoRetro 工作台完整界面（路线探索/目标分子/开始异槲皮苷逆合成演练等），同源 `/retro/api/status` 200，页面错误 0。nginx 日志另见工作台 molecule/topology/literature-teaching API 经 8766 全 200。截图 temp/task-108/*.png。
- 回归：npm test 176/179，3 项失败（case/data 页过时断言）与 TASK-106/107 记录的既有基线一致，与本改动无关。8768（FlavoGlycoLab-final）、8877、8878 服务未触碰。

## 偏差与未解决问题
- 本机 shell/浏览器环境带 HTTP 代理（127.0.0.1:1080），代理对 flc.zju.edu.cn:8766 返回 502；验证时以清除代理环境变量的直连方式完成，属本机环境干扰，不是服务端故障。
- 学校网关仅转发 80/443（TASK-106 核实）。公网 `flc.zju.edu.cn:8766` 是否可达取决于网关是否转发 8766，本机无法实测公网（既知限制）；公网正式入口为 `http://flc.zju.edu.cn/`（80）。本次修复保证凡能到达本机 8766 的入口（校园网直连两网卡、域名校园解析）逆合成全链路可用。公网 :8766 与 :80 的最终浏览器确认待所有者实测。
- dev.py 现以 nohup 运行于回环 8767，无 systemd 常驻（与修复前 8766 实例的托管方式一致）；主机重启后需按 TASK-108 拓扑重新启动，常驻化不在本次范围。
- 三门（research_evaluation、teaching_case_review、public_teaching_release）状态不变；本任务不声称公开发布验收通过。

## 回滚方式
恢复 default.conf 原 listen（80/8769）与上游 10.70.160.64:8766，reload nginx；以 `--bind 10.70.160.64 --port 8766` 重启 dev.py 即回到修复前状态（故障亦随之恢复）。

## 补记（2026-11-20 约 16:00 网关开通 8766）
- 来源：所有者转述网关管理员赵云意对话——"8766端口没有申请开通过呀"→"现在开通了8766端口了，测试一下能不能用？"。此前公网 :8766 不可达的网关侧根因由此消除；本任务的服务端修复是其开通后可用的前提。
- 观察事实：16:00:21 nginx 在 :8766 收到 10.196.142.2 的 GET / → 200（Chrome/Windows）；该地址段与 REPORT-106 网关转发客户端一致，疑似开通后首测，但 portlog 格式不含 Host 头，归因未确证。16:08–16:10 客户端 10.197.171.71（warn 日志 Host: 10.70.160.64:8766，校园网直连）经 :8766 完成门户、/retro/ API、lab3d 全链路 200。
- 公网观察点排查（均不可用，不再重试）：两网卡 hairpin 至 210.32.132.45 超时；本地代理 127.0.0.1:1080 对学校公网 IP 的 80/8766 均 502 而对 baidu 200（出口归因不明，不能作公网证据）；tailnet 节点 lightvela-agent 的 ssh/tailscale ssh 无授权；allorigins/codetabs 代抓不可达；aa1 端口检测 API 自身故障；check-host 结果页无法提取 request id；FetchURL 解析器将域名解析为校园私网地址而拒绝。
- 结论：服务端与校园网入口已验证可用；公网 :8766 转发按管理员通知已开通且有疑似首测成功流量，最终确认需校外浏览器（所有者手机流量或赵云意）打开 `http://flc.zju.edu.cn:8766/#/experiments?view=retro&from=intro`。已布 25 分钟 nginx 日志监视（后台任务 bash-jt38eqg4）捕捉实测流量并核对状态码。
- 纠错记录：agent 曾误读所有者附图为"AI 导师 HTTP 502"并沿该方向排查（当时各入口 /api/health 均 configured:false、tutor.json 不存在，本无导师故障）；所有者纠正图内容为网关开通端口对话。未做任何导师相关改动。

## 补记二（2026-11-20 约 16:40 所有者手机流量实测仍失败后的本机 completeness 排查）
- 本机部署 completeness 核查（结论：无缺失）：
  - nginx flc-proxy 监听 0.0.0.0:80/8766/8769；/retro/ 反代 127.0.0.1:8877 含重写；/ 反代 127.0.0.1:8767；配置无 allow/deny 源限制。
  - dev.py（public profile）回环 8767 健康；FlavoRetro 8877 健康；/api/health 各入口一致。
  - 主机防火墙：ufw 服务 active 但**运行时 iptables 无 ufw 链**（*filter INPUT 策略 ACCEPT，仅 tailscale ts-input）；/etc/ufw/user.rules 无 allow 规则。即 ufw 规则未加载进内核，当前不拦截任何入站（经 privileged 容器 nsenter 只读核实）。附带发现：ufw 服务状态与运行时规则不一致，属潜在配置漂移，本次未改。
  - 路由：默认 via 10.70.160.1（ens1f0）；ip rule 仅 tailscale fwmark 规则，无网关回程策略路由。
  - 90 分钟 nginx 日志来源全为 10.x/127.x（校园网段或本机），含 Host=flc.zju.edu.cn:8766 的成功门户会话（16:38，10.197.242.62）与完整 /retro/ 链会话（16:30，10.197.28.60）；**无任何非校园源 IP 的已完成请求**。
- 假设 H3（待抓包判别）：网关仅 DNAT 未 SNAT/回程路由。校外 SYN 可到达本机，但 SYN-ACK 经校园默认路由以私网源 10.70.160.64 回给手机，被手机丢弃 → TCP 永不完成 → nginx access log 零记录。该假设同时解释：手机流量失败、校外出口代理对 80/8766 均 502、历史"公网验证"实为校园源客户端。
- 判别手段：privileged 容器 nsenter 主机 tcpdump（-i any，15 分钟，后台任务 bash-3hl4bzmr，输出 /tmp/pub-probe.txt）：捕获非校园源 SYN（证明网关已转发）与发往非校园目的的回包（暴露回程路径）。若见 SYN 不见完成握手 → H3 成立，修复在网关侧加 SNAT/masquerade（或回程策略路由）；若完全无 SYN → 网关规则未生效/目标错误/边缘 ACL，需管理员核对规则与命中计数。
- 待办：所有者在抓包窗口内用手机流量重试 :8766 与 :80 各一次并记录报错与时刻；赵云意核对网关 full-NAT 配置并从网关设备 curl http://10.70.160.64:8766/retro/ 验证内网侧 200。备选（需所有者批准）：Tailscale Funnel 提供不依赖学校网关的公网 HTTPS 入口。