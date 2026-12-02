# 实验台与液体可视化修复验收

日期：2026-11-09。远程项目：/home/lyw/isoquercitrin-lab，基线 42517ef。
本阶段修改展示与渲染链路，未改业务 Store、SOP、账本、时间轴、样品协议、校准、持久化格式或文献配置。src/lab、src/teaching、src/config 共40个既有文件经 SHA-256 逐一核对未变；没有触碰 :87 / :8766。

## 诊断与处理
1. 主台、操作垫、地面和设备原有颜色接近，叠加强主光、环境光和高透射壳体，实际画面发白。保留原场景，调整明暗层级：主台 #334955、操作垫 #42666B、背景 #B8C5CE、设备外壳 #C2CDD3、底座 #263C46；下调曝光与光照，在真实截图中复核。
2. R1 Store 初始容量200 μL；sop.enroll后标准体系目标100 μL、容量仍200 μL，补料体系目标1000 μL、容量2000 μL。旧模型却固定标注1.5mL。选择保留既有容量守卫，将模型容量标签绑定当前账本，删除不相符的固定规格，没有把历史实验容量偷偷改成1500 μL。
3. 原微量管长径比超过8，轮廓过细。将管高从0.10调为0.045，保留原64段车削内腔、锥底、盖和命名，长径比约3.66；没有重建场景。
4. 原液体 transmission=.08 又 opacity=.88，管壁也高透射。按项目安装的 Three.js r187 源码核对，透射和普通透明进入不同渲染列表，透射预渲染不会等价包含普通透明内液。不能靠更大的 renderOrder补救。
5. 关键反应管、实际样品管、摇瓶、发酵罐默认采用教学清晰模式：普通透明PBR壳体、灰蓝边缘、不写深度；保留外部普通玻璃的物理透射方案。液体保留原实体/表面/弯月面组件，transmission=0、正常深度测试与深度写入，不用发光掩盖遮挡。没有给实际容器增加第二套液体。
6. 原visualFill把已知0返回成null，还会在配制期借累计输入推算未知余额。现仅接受当前已知、有限、合法体积；0返回0，未知返回null。删除“未知恢复为已知时先从0升起”的补丁，避免假空管；连续新目标沿用原Tween当前值。
7. 保留原内腔体积积分与反求高度，不按高度线性缩放锥底。液体底部固定；表面有轻微弯月面，满管时也由独立表面封顶。裁切平面在onBeforeRender按实际世界矩阵更新，覆盖拖拽、设备振动与迟到的父级变换。
8. 原样品模型落点z=±0.035，但架孔z=±0.045。校正到真实架孔位置。低液面还会被架板遮住，因此“液面近看”对器材前半部进行明确标注的教学剖视：只克隆遮挡器材材质、裁掉前部，不裁液体、不提起样品、不改样品身份或账本。恢复操作、步骤/路线切换与dispose时还原原材质。拾取也尊重裁切，避免看见样品却选中已剖开的架板。
9. 发酵罐原下法兰进入内腔底部，搅拌轴的位置又把其中心误作底部，向下穿出了罐体。修正下法兰、螺栓与轴的位置，不用隐藏轴或改变液体体积来规避。
10. 标签移至管体上部/瓶肩/罐体上部，不再大面积遮挡工作液面。近远质量切换不替换关键容器的清晰壳体；轮廓线不可拾取，避免Three.js默认线拾取阈值误选远处容器。
11. 累计试剂示意色容易混成灰色，增加显示色饱和度约束；始终标“教学示意配色，非实测浓度与颜色”。这不是化学混色模型、真实颜色或转化率。未知库存瓶容量不再画固定55%液位。

物理透射材质仍遵守 transmission>0 时 opacity=1；教学透明壳体是单独配置，不混用这两个方案。参见[Three.js官方说明](https://threejs.org/docs/pages/MeshPhysicalMaterial.html#transmission)，以及项目 node_modules/three/src/renderers/WebGLRenderer.js / webgl/WebGLRenderLists.js。

## 容量与标定边界
|容器|现有账本容量|对应体系/用途|
|---|---:|---|
|R1标准|200 μL|目标100 μL|
|R1补料|2000 μL|初始目标1000 μL|
|R2水解|20000 μL|目标10000 μL|
|R3摇瓶|20000 μL|本课程目标10000 μL|
|R3发酵罐|1300000 μL|初始目标700000 μL|
|本次实际样品管|500 μL|10/50/100 μL样品及100+400 μL终止|

容量来自当前既有Store/SOP配置，不表示文献报告或厂家认证了这些容器规格。尤其摇瓶装液量与容量仍为明确的教学配置，不冒充Niu原文参数。
场景模型采用教学展示尺度；内腔体积积分归一化后，以绑定capacityUl标定体积分数。世界空间尺寸不是实物容积计量值。10 μL在200 μL管中是5%体积，在1.3 L罐中约为0.000769%体积，不能为了显眼画成半管。
“液面近看”只调整既有相机；0/10/50/100 μL使用相同下部内腔取景区、方向与距离，微小体积保持微小。较大工作体积另有完整实体截图。

## 只读诊断
仅开发环境暴露 window.labDebug.getLiquidDiagnostics(containerId)：
- binding / boundIds：实际容器、run、group；
- capacity、volume、fraction、displayedFraction、targetFraction；
- empty / unknown / contains_liquid；
- mesh/surface/祖先visible、drawEligible；
- 内腔profile、worldHeight、worldTop/worldBottom、世界裁切平面及表面距离；
- materialMode、modelCapacityUl、modelFormat、液体材质配置；
- render.webgl、renderer、frames、相机与画布尺寸。

返回脱离内部对象并递归冻结，不暴露可改Object3D或dispatch。rendered指是否绑定了当前模型，不等于像素可见性，pixelVisibility明确要求真实WebGL截图；不能用这个布尔值代替视觉验收。

## 真实WebGL验收
环境：Windows Chrome 157，1366×768，WebGL 2.0，ANGLE / Intel Iris Xe / Direct3D11。
实际检查了远程5173的生产场景代码，不是DOM占位卡，也不是只渲染孤立测试几何体。

28个状态，每个状态保存完整页面PNG和中央画布PNG，共56张：
- R1反应管、R2反应管、实际样品管、摇瓶、发酵罐，各0/10/50/100 μL，共20个状态；
- R1运行100 μL与成功取样后0 μL；
- 合法R1终止：100 μL样品+400 μL甲醇，500 μL；
- 甲醇参数缺失，样品总体积未知：不绘制精确液面；
- R2 10000 μL、摇瓶10000 μL、发酵罐700000 μL工作体积；
- R1补料1000 μL。

每组0/10/50/100 μL自动核对相同相机偏移，体积分数和高度单调。逐张检查了轮廓、实体、表面、标签、架板和法兰遮挡，并据截图作过修正。样品组画面中心为当前选中样品，旁边管中的液体属于其他真实样品，不应一起清空。

额外在真实WebGL帧中通过原HUD命令执行：
- 第一次加样0→10 μL，36帧记录；
- 第二次加样10→20 μL，30帧记录，没有归零；
- 成功取样100→0 μL，10帧记录；
- 实际切换组别、R1→R2→R1、保存与刷新，恢复20 μL且没有重复投料。

这些为显式teaching_fixture回归数据。测试准备器在独立Node测试进程调用原Store/inSceneSession，所有操作都检查accepted，再由原serialize/restore校验加载到页面原有唯一Store；不手改余额、历史时点、校准或观测。空样品管来自合法全部分样后的父管，不把未知样品伪装成空管。28次捕获未发现未处理JavaScript异常。

本机文件：
D:/FlavoGlycoLab-main (2)/artifacts/liquid-visibility/index.html
D:/FlavoGlycoLab-main (2)/artifacts/liquid-visibility/webgl-capture-report.json
同目录保留全部未加工PNG和修复前基线图。
服务器Firefox没有WebGL，只承担备用界面业务回归。本次已完成上述Chrome真实WebGL视觉检查；其他显卡、Safari和移动端真实GPU视觉未验证，不承诺60fps。

## 自动化验证与复现
npm run build通过，保留既有Vite大包提示。
npm test：395项通过，含新增14项：权威体积/未知/空、五种模式容量绑定、唯一网格、质量切换、连续Tween和取样、世界裁切、弯月面、组别隔离、只读诊断释放、固定取景、样品上下液面、法兰/轴边界、私有剖视材质与裁切后的拾取。
npm run test:browser：5个既有脚本通过；这些服务器Firefox脚本不是GPU视觉证据。

复现步骤：
1. 远程运行 node --experimental-strip-types tests/create-liquid-visual-fixtures.mjs，生成node_modules/.cache中的测试快照。
2. 在有GPU的电脑启动独立Chrome/Edge调试会话（默认端口9225）。
3. 运行 tests/browser-liquid-visual.mjs，设置LAB_CHROME_DEBUG_URL、LAB_PROJECT_URL、LAB_CAPTURE_DIR；LAB_VISUAL_LIVE=1会执行真实加样/取样、切换和刷新检查。
4. 不支持WebGL时脚本报“视觉验收未完成”，不会用DOM卡替代。

既有断言调整：
- 空体积null→0；未知配制余额借累计投料画液面→继续null。保留取样/反应后不假造余额的覆盖。
- 管体长径比≥8→3.3–4.5；保留64段、原内腔与示意刻线检查。
- 关键PP管要求物理折射率1.49→要求独立教学透明壳体、roughness=.38；外部物理玻璃参数的既有测试未删。
- 演示原本从封顶几何体截取profile，开口体调整后改成按单调y提取完整profile；原“演示不计账、取消恢复”测试保留并通过。
没有删门禁、原子性、幂等、样品身份、时钟或校准测试，没有使用ts-ignore。

## 文件
新增：
- src/scene/liquidDiagnostics.ts
- tests/liquid-visibility.test.mjs
- tests/create-liquid-visual-fixtures.mjs
- tests/browser-liquid-visual.mjs
- 本文档。

主要修改：
- main.ts / app.ts：灯光、曝光入口、仅DEV只读诊断；
- renderAssets / renderQuality / modelPrimitives / commonAssets / analysisEquipment：分离材质、明暗层级、标签、清晰壳体；
- r1Equipment / r2Equipment / r3ShakeFlask / r3Fermenter / labModels / workstationPlan：原模型最小调整、容量绑定、名称、遮挡修复；
- liquidMesh / visualFill：原液体实体、表面、裁切、0与未知；
- practicalScene / inSceneTypes / sampleModels：事实投影、同一液体、样品Tween及落点；
- guidedScene：复用相机进行液面近看、明确剖视与恢复；
- scenePicking：尊重剖视裁切，不截获已裁掉的架板；
- liquidPalette：明确示意且不易混成灰色的显示色；
- actionChoreography：兼容原液体开口几何，不新增业务记账；
- practicalHud / practicalHud.css：小范围图例、液面近看与明确空/未知提示；
- tests/C-model-quality、F3-F4、scene-modules：对应上述展示规则更新断言。

未改：src/lab/*、src/teaching/*、src/config/*、vesselGeometry.ts、liquidTween.ts、interaction/presets.ts、package.json及依赖。
