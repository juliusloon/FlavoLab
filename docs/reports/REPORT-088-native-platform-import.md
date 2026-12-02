# REPORT-088：lyw 平台原生移植与教学方案创新优化

## 对应任务
- [TASK-088](../tasks/TASK-088-native-platform-import.md)；状态：Completed；授权：human_direct，2026-11-15。
- 附件依据：《逆向分子设计平台教学流程与异槲皮素案例设计方案.docx》（2026-11-14，所有者提供）。

## 实际改动
### 1. lyw 平台原生移植
- `platforms/lab3d-source`：`/home/lyw/flavo5177-course-20261114` 只读复制（tar over ssh，排除 node_modules，707 文件）；`platforms/lab3d-dist-reference`：`dist-immersive-v2` 发布基线（参考保留，未服役）。来源与组合 SHA 登记于 `metadata/platform_imports.json`。
- `scripts/serve_lab.py` 新增同源路由 `/lab3d/`（服务 lab3d-source/dist，相对基址构建可直接前缀挂载；扩展名缺失回退 index.html）；该子树 CSP 放行 `style-src 'unsafe-inline'`（3D 应用以内联样式定位 DOM 节点，逐请求标志位生效，其余路径策略不变）。
- 主页 3D 卡由外链 `10.70.160.64:5177` 改为同源原生入口 `./lab3d/`（非 iframe，顶级同源导航，存储/网络同源）。
- 3D 实验室 dist 的 index.html / design.html 注入“← FlavoGlycoLab 平台”返回链接（沉浸式 embed 页由应用整体接管 body，使用其自带“保存并返回”退出，已如实记录）。

### 2. FlavoRetro 服务与链接
- 服务已在 127.0.0.1:8877 运行（HTTP 200，/home/ljx/FlavoRetro），保持 loopback 绑定（其研究 API 按 REPORT-083 不直接对 LAN 开放）；本仓库主页保留其跳转链接。

### 3. 创新优化（依据附件，允许改变 UI）
主页（Vue 组件，不再受冻结 parity 约束）重设计为附件的教学主线：
- `SearchPaths.vue`（附件二/四/八.2）：目标搜索默认展示**五条制备路径**（R1-A/R1-B/R2/R2 拓展/R3，含方法分类标签、起始原料、操作、需要确认什么）；“查看反应过程”按需展开（含酸水解进一步水解警示、设计结构≠已鉴定产物边界）；按钮统一 查看反应过程/加入比较/进入实验（进入实验 → `/lab3d/?embed=1&route=<r1-a|r1-b|r2|r2-extension|r3>`）；起始物不同的比较给出附件原文提示；其他分子搜索给出诚实的“数据库暂无已登记路径”空态并指引 FlavoRetro。
- `CompareStudio.vue`（附件四/五/七）：三个推荐比较（化学法vs酶法、酸水解vs酶水解、双酶vs工程菌）；比较工作区并列保留两条路径；比较重点二选一（结果都保留）；初步判断表单“我的判断—判断理由—准备查看的证据”，草稿存本机 localStorage（`flavoglycolab.homeCompare.v1`）跨刷新保留。
- 教学主线 strip 改为五步（搜索目标→比较路径→标准实验→证据推荐→路线内探究）；样式 `home-innovation.css` 全部复用全局设计令牌。
- 搜索提交改为显式 click/enter 触发（引擎的全局 submit 委托与表单提交存在冲突，已规避）。

## 验证
| 检查 | 结果 |
| --- | --- |
| 3D 实验室同源 | `/lab3d/`（实验准备页）、`/lab3d/?embed=1&route=r1-a/r2`（沉浸式：canvas + #immersive-shell + 右侧操作面板 + 左侧路线导航）零 CSP/页面错误；线上 5177 对照行为一致。 |
| 主页创新验收 `tests/test_task088_home.mjs` | 21/21：五路径卡、方法标签、卡片三问、R1-B 警示、原生实验链接、详情展开、未知分子空态、加入比较+起始物提示、推荐比较预设、判断草稿跨刷新、教学主线五步、FlavoRetro/3D 链接、移动端无横向溢出、3D 同源可达。 |
| parity 回归 | 085 36/36（home 案例更新为结构冒烟——有意重设计，records/papers 与 /lab/ parity 保持）；086 全套 papers 34、notebook 14、intro 13、routeselect 19、bench 14、stage 24、analysis 16、components 6 全绿。 |
| 服务 | LAN 8769 与测试 8789 均 200；FlavoRetro 8877 = 200。 |

## 偏差与事实
- 沉浸式 embed 页无注入返回链接（body 被应用接管），用自带退出；home 与 /lab/ 镜像的 parity 有意终止（TASK-088 human_direct 覆盖冻结约束，/lab/ 保持冻结作历史对照）。
- lab3d 源码未在本仓库重建（其构建链依赖 Blender 导出模型；服役产物为源码自带 dist，含 models/）。后续若需源码级改动，需先验证构建链。
- 创新为首轮大胆改版：附件中的“结果页四方向推荐”“批量操作台细节”等深层流程部分由 lab3d 自身承载，本仓库侧的比较工作区可继续扩展（如与 lab3d 探究数据打通）。

## 尚未解决（继承）
仓库未提交；公众发布未验收；lyw 源目录保持只读、未回写。
