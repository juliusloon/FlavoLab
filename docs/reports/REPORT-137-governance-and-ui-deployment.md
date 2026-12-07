# REPORT-137：修复报告配对并部署界面更新

## 对应任务
- TASK文件：[TASK-137](../tasks/TASK-137-governance-and-ui-deployment.md)。状态：Completed。
- 基线：main，67a56a806f87082659617a3d0344c58e24d90355；结果提交：pending，未暂存/提交/推送。
- 授权来源：用户human_direct要求解决全仓报告配对失败并部署到现有网页。
- 执行者：Cano。部署与最终核验日期：2026-12-03。

## 改动文件与职责
| 职责 | 文件/目录 | 实际改动 |
| --- | --- | --- |
| 治理阶段事实 | `docs/reports/REPORT-136-copyright-docx-refresh.md` | 补记Partial阶段报告；只确认合同、现行DOCX与观察清单，页数/渲染验收不虚填。原TASK-136仍In Progress。 |
| 原界面任务闭合 | TASK-134、REPORT-134 | 全仓检查通过后闭合原剩余验收，保留先前失败和当时未部署的历史事实，部署指向本报告。 |
| 运行产物 | `portal/dist/`、`platforms/lab3d-source/dist/` | 发布本轮暂存构建的148个文件，包含新界面、原导航注入及gzip兄弟。保留476个旧assets文件且SHA不变。 |
| 任务与现行事实 | TASK/REPORT-137、STATE、PROGRESS、`docs/operations/lan-site.md` | 记录批准范围、实测部署及回滚证据入口。 |
| 业务与科学源码 | 无 | 本轮未修改业务源码、科学数据、目录生成源或测试守卫。 |

## 实际操作与观察
证据与回滚根目录为`/tmp/flavolab-task137-85ayzudc/`。先保存Git/文件基线，并复制原部署535个文件及78个既有legacy gzip文件到`deploy-before/`；清单为`deployed-before-manifest.json`及`legacy-gzip-before.json`。

TASK-136原任务仍在制作DOCX。补记的是可核查的阶段报告，未把现存旧Word认定为新成果，也未勾选其分页、行数或渲染验收。默认检查原样通过后，TASK-134剩余治理验收闭合。未移动或删除任何TASK以绕过编号检查。

本轮从当前源码以Vite直接构建到`stage/portal/dist`和`stage/platforms/lab3d-source/dist`，三维另做`tsc --noEmit`。沿用既有`build_lab3d.py`的design/results导航注入，并通过既有预压缩脚本对stage生成gzip。没有重写原科学目录。发布前核对809项代码/测试/脚本/科学资产路径的字节和存在状态；发布时先原子写入资源，最后替换HTML入口及其gzip，保留旧哈希资源。

门户服务按现行流程重启一次以加载TASK-132已验证的兼容服务代码，PID由1378291变为1675109。最终`active/running`，自动重启计数NRestarts=0。未修改Nginx、模型服务、独立FlavoRetro、真实评分库、评阅码文件或学生持久存储。

当前入口：<http://flc.zju.edu.cn:8766/>，另有<http://10.70.160.64:8766/>、<http://10.70.194.126:8766/>；80与8769继续服务同一版本。域名直连浏览器在本机校园网解析到10.70.160.64，不把此核验扩称为校外网络验收。

## 验证
| 命令/检查 | 分母、真实结果和证据 |
| --- | --- |
| `python scripts/dev.py check` | 115项Python：112通过、3项按public配置跳过；随后177/177门户单元通过。`public-check.log`。 |
| 三维类型及两次构建 | `tsc --noEmit`通过；门户196模块、三维82模块构建成功。`3d-tsc.log`、`portal-build.log`、`lab-build.log`。保留原大chunk提示。 |
| 既有三维单元依据 | TASK-134已运行545/545；本轮源码无变化，以809项字节核对沿用该结果，没有冒称再次运行。 |
| 发布字节 | 148/148新发布文件与stage SHA一致；476/476旧assets保留原SHA；24项既有删除保持。`publication.json`、`final-integrity.json`。 |
| 入口版本 | 门户index SHA：`86ff25e756f6bb9fb3456bc0fa7974f80a5ce9802fbf2fb162806e5407a7abbc`；三维index SHA：`0767428c83ffb565c486c415670d05eed33e8cbd276f0140bbdb8378789ae623`。学校域名返回的门户字节与stage相同。 |
| 六地址HTTP | 后端8767、边缘8766/80/8769、两校园网地址，各检查门户入口、三维入口、课程目录与健康，共24/24通过。`http-check.json`。 |
| gzip与缓存 | 新门户和三维主要JS共2/2请求gzip解压后与部署文件相同；immutable/Vary正常。所有stage gzip在发布预检逐文件验证。 |
| 兼容与独立服务 | 5个旧入口、`/retro/`及`/retro/api/health`共7/7返回200。`compatibility-http.json`。 |
| 校园网真实页面专项 | 1440×900、390×844两视口，各5种分子切换/复位、文本/引用/单选刷新保存、R4文献入口与AI模拟、正常R4拿取至吸液提示、记录/文献页签、保存返回与同run续接通过；另走正常R3 P20数字输入10μL、滚动命中与确认进入drop。页面异常和HTTP错误均0。`verify-ui.json`、`live-ui.log`。 |
| 学校域名浏览器 | 去除本次浏览器进程继承的代理变量后，1440/390两视口首页标题、分子就绪、无横向溢出、准备依据通过；五篇PDF同源HEAD均200且类型正确。`domain-browser.json`、`domain-browser-direct.log`。 |
| 真实写入隔离 | 校园网专项4次评分注册、2次AI请求全部由Playwright模拟，未知写请求禁止且实际0次；域名冒烟只允许GET/HEAD。未使用真实评分写接口、模型调用或学生会话。 |
| 差异检查 | `git diff --check`通过；既有CRLF提示保留。没有应用源码或测试变更。 |

Browser插件未提供，沿用已安装Playwright。已目视核对线上桌面首页、吸液操作卡、手机数字输入，以及域名截图；与TASK-134成图一致。截图、脚本和网络记录位于上述临时证据根目录。

## 与任务合同的偏差、失败与纠正
1. 首次临时部署预检将门户既有空favicon `data:,`当作远程入口资产拒绝，尚未复制产物。命令编排在此失败后仍提前运行了原预压缩及一次门户重启：预压缩0文件改变，原静态入口尚未替换，重启后健康正常。核对完整入口后，预检只允许这个既有非网络图标，继续拒绝其它远程脚本，重新预检通过并发布；没有修改应用源码或测试守卫。见`preflight-retry.txt`。
2. 域名浏览器最初502，响应serverAddr实际为本机127.0.0.1:1080代理，空响应；不经过代理的curl已200且SHA一致。仅在本次浏览器子进程移除HTTP_PROXY/HTTPS_PROXY/ALL_PROXY并设置NO_PROXY后复验通过，未修改系统代理或站点配置。原失败及定位保留在`domain-browser.log`和`domain-probe.json`。
3. TASK-136只补如实阶段记录，没有替代并行DOCX制作。其原验收仍由原执行流程完成。

## 数据、许可与审核门
- research_evaluation：历史候选状态保留，未进行或声称独立化学实验验证。
- teaching_case_review：历史审核状态保留，不新增教师/导师使用门槛。
- public_teaching_release：专项许可/安全/平台验收状态不提升。本轮仅按所有者指令维护已存在网页。

## 已发现但未改的问题
TASK-136的DOCX生成、实际分页、行数与Office渲染仍按原任务执行。既有三维大chunk提示保留；手机长操作卡继续使用内部滚动，已验证输入及确认可达。

## 遗留风险、仓库与CI
工作区原TASK-132—136改动和既有删除保留，未Git暂存/提交/推送；未运行远程CI。回滚副本是/tmp下的本机临时保留，不承诺永久归档。需要回滚时从`deploy-before/`按原相对路径恢复两个dist的文件，先资源、最后HTML及对应gzip，恢复入口时给HTML及gzip同步设置新的修改时间以刷新条件请求；额外新哈希文件可保留，不删除学生数据或恢复业务源码。Nginx和学生/模型配置无变更。

## 建议的下一TASK
无；不自动开展。
