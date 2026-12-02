# P0回归修复报告

范围：/home/lyw/isoquercitrin-lab；基线5763803。P1-G/P1-H未实施，8766与ljx仓库未操作。

## 分项提交与处理

| 子项 | 提交 | 处理结果 |
| --- | --- | --- |
| P0-A | 5d1a73f | 飞行时跳过OrbitControls逐帧更新，取消/结束恢复阻尼；pointerdown/wheel立即暂停自动跟随；按包围盒对角线设置至少max(0.18m,1.6×对角线)距离，保护相同近景不重复飞；彻底取消非目标材质弱化/克隆替换 |
| P0-B | ca3f5c3 | 删除绿色BoxHelper；包装层默认压制旧黄色框和圆锥箭头；只保留水平自适应光圈，标签为名称/用途文字与推荐圆点 |
| P0-D | cb6d779 | 任务卡提供批次/量程chips和吸排液/弃液；未enroll只提示新建练习，历史记录不升级；跨批次重选量程，pending拒绝重复吸液，库存/账本变化禁排液；加入18–38屏幕像素的有界候选磁吸，最终仍执行原守卫 |
| P0-E | 6f60971 | 共享additionGuide投影供任务卡和气泡使用，主区显示试剂、教学计划值、已加量/目标量及建议档位；缺母液参数时保留null/未知，未另造母液配方 |
| P0-C | 3853bcb | 引导模式只保留任务卡，旧动作区清空并hidden/inert；自由模式恢复；等价按钮默认折叠；右侧只显示完成清单/日志/保存导出；移除210px/235px行高覆盖，桌面任务区96–120px，移动端纵向堆叠，场景最小高度280/240px |
| P0-F | f0777c4 | 复用原420ms液面Tween，按accepted操作编号触发吸液轻反馈、加样波纹和混匀轻摇；去重/上下文隔离；设备运行震动和R3转子保留，增加教学示意·非实测读数标注 |

所有新增操作按钮仍使用既有volume/command等意图进入inSceneSession，没有UI直接增加余额。取景、量程预选、波纹、轻摇均不写Store，不参与完成判定。

## 修改文件清单

新增：
- src/interaction/dropMagnet.ts
- src/teaching/additionGuide.ts
- src/scene/operationFeedback.ts
- tests/p0-regressions.test.mjs
- tests/browser-p0-regression.mjs
- 本报告

修改：
- src/main.ts
- src/scene/guidedCamera.ts、guidedScene.ts、teachingHighlight.ts
- src/interaction/inSceneSession.ts、practicalScene.ts、presentationPort.ts、sceneDragging.ts
- src/teaching/steps.ts
- src/ui/language.ts、practicalHud.ts、practicalHud.css、taskCard.ts
- tests/guided-presentation.test.mjs、tests/insitu.test.mjs

未修改：src/scene/liquidTween.ts、liquidMesh.ts与instrumentMotion.ts的原算法；通过现有更新入口核验与连接，不重写已经存在的链路。src/advisor、package.json、package-lock.json及原浏览器探针保持指纹一致。

## src/lab逐条冻结核对

以下30个文件均按实施前SHA256核对一致：

| 文件 | 状态 |
| --- | --- |
| src/lab/actionCodec.ts | 未改动 |
| src/lab/analysis.md | 未改动 |
| src/lab/analysis.ts | 未改动 |
| src/lab/analysisStore.ts | 未改动 |
| src/lab/calibration.ts | 未改动 |
| src/lab/ids.ts | 未改动 |
| src/lab/integration.md | 未改动 |
| src/lab/interactionProtocol.ts | 未改动 |
| src/lab/ledger.md | 未改动 |
| src/lab/ledger.ts | 未改动 |
| src/lab/localPersistence.ts | 未改动 |
| src/lab/persistence.ts | 未改动 |
| src/lab/persistenceSchema.ts | 未改动 |
| src/lab/reagents.ts | 未改动 |
| src/lab/reset.ts | 未改动 |
| src/lab/sampleProtocols.ts | 未改动 |
| src/lab/sampleStore.ts | 未改动 |
| src/lab/samples.md | 未改动 |
| src/lab/samples.ts | 未改动 |
| src/lab/sceneAdapter.ts | 未改动 |
| src/lab/sop.ts | 未改动 |
| src/lab/sopDefinitions.ts | 未改动 |
| src/lab/stateMachine.ts | 未改动 |
| src/lab/store.ts | 未改动 |
| src/lab/summary.ts | 未改动 |
| src/lab/timeline.md | 未改动 |
| src/lab/timeline.ts | 未改动 |
| src/lab/timelineScheduler.ts | 未改动 |
| src/lab/timelineStore.ts | 未改动 |
| src/lab/types.ts | 未改动 |

没有需要放宽冻结层才能继续的P0卡点。历史已投料实验原地升级协议不在本轮范围内，未enroll时新吸排液入口保持关闭。

## 实际验证

- 基线npm test：248项通过。
- 每个子项均执行npm run build；最终构建通过。
- 最终npm test：262项全部通过，新增14项。覆盖相机更新控制权/最小距离/重复飞行、原材质与玻璃自然透明属性、完整文字吸排液、未enroll门禁、跨批次量程重选、pending重复操作、库存变化导致排液拒绝、弃液原子性、preset来源、未知剂量、单动作区、真实加样液面中间帧、反馈去重与隔离、未知液面隐藏。
- 实际运行node tests/browser-p0-regression.mjs：原生指针走通任务卡选批次→10μL量程→吸液→排液，源/库存一致；再吸液后弃液不扣库存；引导单动作区与自由模式恢复正常；390×844视口场景高度468px、无横向溢出；JavaScript错误0。
- 远程Firefox没有WebGL2，上述浏览器验证为无WebGL文字兜底，不是GPU材质、镜头、拖拽观感、液面动画或帧率验收。
- 原五组浏览器探针未修改、未重跑；不宣称完整浏览器套件通过。它们的旧界面选择器后续若需适配，应保留原覆盖意图。
- Vite仍提示大包体积；本轮未增加依赖或调整打包范围。

## 既有测试断言调整

| 原测试/旧断言 | 新断言/操作 | 原因与保留的覆盖 |
| --- | --- | --- |
| guided-presentation：非目标材质不等于共享原材质 | 非目标材质始终等于原材质 | P0明确取消材质替换；保留跨对象隔离、释放后恢复与多帧引用不变检查 |
| guided-presentation：非目标a/b透明度0.35 | 透明度保持原值1 | P0取消额外透明弱化；不是把自然玻璃/液体改成1 |
| guided-presentation：嵌套冰盒外壳透明度0.35 | 外壳保持原材质和透明度1 | 保留嵌套目标不被祖先弱化的覆盖 |
| insitu：沿用前一次UDP的5μL档位直接尝试另一批酶液 | 显式选择本批UGT酶液并重新选择5μL，再验证冷源拒绝和取酶后成功 | P0要求跨批次不能沿用历史量程；原冷源、库存不变、pending证明和旧revision拒绝断言全部保留 |

没有删除旧测试或业务断言。不存在通过删除绿色框断言或旧动作可达断言来使测试通过的操作；新增测试检查引导/自由模式互斥、折叠入口与文字操作能力。测试代码中无ts-ignore。

## 人工浏览器点验顺序

1. 新建R1标准原位练习。历史未enroll记录应显示新建入口，不能默默开通吸排液。跳过讲解后确认无竖直框、非目标不发灰。
2. 选择缓冲液。主区应显示教学计划值、可用档位、已加0μL/目标100μL；选择10μL不增加revision或扣库存。切换批次应要求重新选量程。
3. 点击“吸液10μL”。提示已吸10μL、请排液；库存和容器不变，重复吸液不可用，显示排液与弃液入口。移液器屏幕不应出现undefined。
4. 点击排液。提示已加入10μL、当前总量10μL；库存只减少10μL，液面在约0.42s平滑上升。若手势可用，靠近当前合法落点应吸附，错放回弹不计账。
5. 按任务继续各组配制、补足体积。点击混匀，应有独立轻摇/波纹示意，账本完成只依据成功提交。用labDebug只读快照核对。
6. 放入设备、设置并确认条件，完成另一组和启动审核后启动。应显示运行中·非传感器实测，托盘轻动而外壳稳定；R3原转子反馈保留。
7. 测试待排液期间另一组消耗同批库存：回到原组应拒绝旧依据排液，提示先弃液并重选批次/量程，不能强行成功。
8. 切换自由复习，原操作组/路线入口可恢复；切回引导不出现双套按钮。窄屏场景不被挤扁，等价文字按钮展开后可滚动和键盘访问。
9. 检查pointerdown/wheel取消飞行后不抢镜头、相同近景不重飞，小管不贴脸。单击空白/器材的新增聚焦语义仍留待P1，不以本轮验收。

P0完成后停在本报告，等待确认；未开始P1-G/P1-H。
