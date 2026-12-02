# REPORT-084：启用 8769 内网入口

## 对应任务
- [TASK-084](../tasks/TASK-084-lan-8769.md)；状态：Completed；授权：human_direct，2026-11-15。
- 仓库尚无提交；本次未提交、推送或修改产品代码及原始资料。

## 实际操作与观察
- 原服务 PID 2435535 的工作目录为本仓库，只监听 `127.0.0.1:8769`，原内网连接失败。
- 新建 systemd 用户临时服务 `flavoglycolab-vue-8769-lan.service`，工作目录为本仓库，运行 `/usr/bin/python3 scripts/dev.py serve --bind 10.70.160.64 --port 8769`。它只绑定指定内网地址，与原本机服务并行，不修改 FlavoRetro 或 3D 服务。
- 单元为临时服务，随当前用户 systemd 会话运行，不构成开机自启配置；需要停止时可运行 `systemctl --user stop flavoglycolab-vue-8769-lan.service`。

## 验证
| 检查 | 实际结果 |
| --- | --- |
| `systemctl --user is-active flavoglycolab-vue-8769-lan` | active；MainPID 2439661，工作目录为本仓库。 |
| `ss -ltnp 'sport = :8769'` | 同时监听 `10.70.160.64:8769` 与 `127.0.0.1:8769`。 |
| 内网地址 HTTP 请求 | `/`、`/lab/`、`/lab/api/health`、分子结构 SVG：4/4 返回 200；原 loopback 首页 200。 |
| Playwright Chromium | 从本机以 `http://10.70.160.64:8769/` 访问，标题和主标题正确，五条路线存在，页面错误为 0。 |

## 边界与未测项
上述网络与浏览器检查均在服务所在主机执行，未从另一台设备验证防火墙或网络路由。FlavoRetro 仍为服务器本机独立服务；3D 平台仍通过外链访问，原科研和发布状态不变。
