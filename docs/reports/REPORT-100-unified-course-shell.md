# REPORT-100 统一课程与三维实验台界面

## 对应任务

[任务合同](../tasks/TASK-100-unified-course-shell.md)。2026-11-19，human_direct。基线为 `codex/vue-integration` 无 HEAD 工作树及 8769 的 TASK-099 门户、TASK-096 A9 三维入口。

状态 Completed。未暂存、提交或推送。

## 实际改动

| 工件 | 职责 |
| --- | --- |
| `portal/src/components/shell/LabShell.vue`、`SiteControls.vue`、`portal/src/course-shell.css` | 首页、引导与当前课程共用左侧学习进展、左下设置、右下文献及 AI 导师。窄屏将进展收进页首的折叠面板。 |
| `CourseProgress.vue`、`CoursePage.vue`、`dock.js` | 显示当前课程环节。三维模式将实验地图及保存返回并入侧栏，在同一页面内保留操作提示、原理和全屏。 |
| `CourseLiterature.vue`、`CourseLiteratureDialog.vue`、`courseJourney.js` | 五条路线的文献卡与完整资料页共用同一课程目录。阅读原文链接新开标签页。 |
| `engine.js`、`TutorPanel.vue` | 文献及导师在引导和操作期间原位打开。导师使用当前课程环节和实验任务的文案作为上下文。 |
| `platforms/lab3d-source/src/student/app.ts`、`courseBridge.ts` | 门户嵌入三维向宿主声明导航能力。通过原 protocol 3 的同源、窗口及会话校验调用原来的地图、保存与退出方法。独立台保留原导航。 |

活动入口变化记录于 `temp/task-100/live-receipt.json`。期间 TASK-099 更新了门户基线。部署前以 TASK-099 回执及当前 SPA 源码重新对账，更新了备份与部署前指纹。先增量安装 6 个哈希资源，再替换两个活动入口。三维实验目录和参考数据字节相同。

## 验证

| 检查 | 实际结果 |
| --- | --- |
| 门户 Vite 构建、三维 TypeScript 与 Vite 构建 | 两项通过，三维沿用既有大包大小提醒。 |
| `npm test`、`npm --prefix platforms/lab3d-source test` | 门户 179/179，三维 547/547。 |
| TASK-094/095 历史专项 | 12/16。同一基线重复出现 4 个失败，涉及 R1 旧测试结果构造、比较测试夹具、course-4 版本断言和旧管架几何断言。 |
| 隔离 Playwright | 1440×950、390×844 共 35 项通过。包含五条路线启动、三个区域、视图保持、全屏、实际操作后刷新及保存返回。使用本地模拟导师响应验证当前操作上下文。 |
| 8769 在线 Playwright | 桌面、手机同样 35/35。使用比较任务的真实准备链接进入 3D，验证浏览器全屏内可打开设置，页面与相关资源无控制台错误。 |
| 更新前存档 | 1/1。用旧版创建并完成首个实际操作后导出本机浏览器记录，在新版以同编号恢复相同计划和下一操作，保存返回可用。 |
| 在线资源校验 | 两个入口、六个哈希资源和课程目录共 9/9。 |

验收日志和入口指纹在 `temp/task-100/`，截图取自 8769 在线浏览器。

## 偏差与遗留

第一次隔离路由替换触发 Chromium 本地网络检查。隔离运行使用本地网络测试参数，线上复核直接访问 8769。旧档比对首次把 JavaScript 的 `undefined` 字段与 JSON 存档直接深比，改用存档序列化形式复核。浏览器插件未启用，本轮使用项目已有的 Chromium Playwright。

8769 导师服务健康检查为 `configured:false`。界面可打开，实时模型答复需服务配置。本轮验证核心导航、首个实际动作和恢复，保留原课程、镜头、物理和结果模块的独立验证职责。

## 数据、许可与审核门

研究来源与实验观测状态沿用基线。历史教师审定状态沿用已有登记。此次更新局域网运行入口，公众教学发布门仍未验收。未提交或推送。
