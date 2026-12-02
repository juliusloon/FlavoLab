# REPORT-106：FlavoRetro 入口公网同源化

日期：2026-11-20
授权：human_direct（所有者 ljx 对话指令"修掉。修完之后,你要保证 flc.zju.edu.cn 在公网能够正常打开"）
合同：docs/tasks/TASK-106-retro-public-same-origin.md
基线：分支 codex/vue-integration,仓库无提交历史（全部文件 untracked）,无法记录基线提交哈希;改动前文件内容以对话中 Read 记录为准。

## 实际改动
1. portal/src/services/retroCourse.js：`retroCourseUrl()` 由写死 `url.port='8877'` 改为返回同源相对路径 `/retro/?course=isoquercitrin`。
2. portal/src/components/home/HomeBottom.vue：FlavoRetro 卡片链接改为 `/retro/?course=isoquercitrin`（公网可用）,删除 localHost 判定与"仅限服务器本机访问"文案。
3. portal/dist：`npm run build` 重新构建（vite,2.16s,新入口 index-Bgg1O5lq.js / engine-B1cslEta.js）。
4. /home/ljx/flc-proxy/default.conf（仓库外运维配置）：新增 `location /retro/` 反代至 127.0.0.1:8877,sub_filter 重写上游绝对路径（href/src、'/api/、"/api/、`/api/、/teaching-examples.json）及两处回跳门户的写死端口（lab.port='8769'、lab.port='8766' → ''）;proxy_redirect / /retro/;清空上游 Accept-Encoding。未改 FlavoRetro 仓库任何文件。
5. 同日前置运维事实（非本 TASK 代码改动）：flc-proxy nginx 上游由 8769 改为所有者指定的 8766;学校网关 210.32.132.45:80 → 10.70.160.64:80 转发已生效（nginx 日志见外部客户端 10.196.237.165）。

## 验证（真实执行）
- `npm test`：179 项,176 通过,3 失败。失败项为 test_case_page.mjs:79、test_data_query.mjs:62、test_data_query.mjs:78,均断言 legacy case.html 旧结构,而该文件现为 course-entry 重定向 stub;三处失败输入均为 case.html 磁盘内容,与本 TASK 改动路径（retroCourse.js、HomeBottom.vue）无交集,判定为先前已存在的过时测试,未在本 TASK 内修复（不越范围）。
- 经域名 curl（--noproxy）：
  - /retro/ HTML：href/src 全部重写为 /retro/…（style.css、app.js、textbook）。
  - /retro/app.js：/api/* 全部重写为 /retro/api/*;两处 lab.port 置空;残留检查 `'/api/`、8769、8766、8877、127.0.0.1 计数为 0。
  - /retro/textbook 及其 app.js：同样重写,残留 0。
  - /retro/api/status、/retro/api/targets 返回真实 JSON;/retro/api/molecule?smiles=CCO 返回 200 图像;/retro/style.css、/retro/app.js、/retro/teaching-examples.json 均 200。
  - 门户 / 返回 200 且服务新构建 bundle;/api/health 经域名 200。
- CSP：课程页 iframe 现为同源 /retro/,serve_lab.py 既有 frame-src 'self' 覆盖,未改 serve_lab.py。

## 未完成 / 待所有者确认
- 公网（国内）浏览器端实测：首页"打开逆合成工作台"、课程页逆合成演练 iframe、一次真实搜索与"进入对应虚拟实验"回跳,需所有者手机流量确认（海外探测节点被学校网关屏蔽,不能作为公网判据）。
- HTTPS（443）未配置,待学校网关 TLS 卸载方式确认。
- 3 项过时测试未修复（超出本 TASK 范围）。

## 边界声明
本任务为所有者指令的访问链路工程。research_evaluation、teaching_case_review、public_teaching_release 三门状态不变;不声称公开发布验收通过。FlavoRetro 源码未动,其绝对路径与写死端口由 nginx sub_filter 在边缘层适配;若 FlavoRetro 未来更新前端,需同步复核重写规则。
