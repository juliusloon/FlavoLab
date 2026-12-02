# 只读教学导师前端

默认不连接模型、不发网络请求，显示“规则提示”。主入口为工作台的“给我一句提示”；规则失败、证据缺口的提示也使用同一面板。

## 文件与边界

- types.ts：请求、回复、代理信封、只读Store接口和触发策略。
- context.ts：从冻结快照提取当前实验组的事实、规则、允许导航入口和程序依据；不转发原始操作payload、导入资料的自由文本或来源指令。
- client.ts：确定性规则提示、可选同源代理、固定指令、超时回退、版本与回复校验。
- triggers.ts：纯计算触发器，时间由调用方以performance.now()注入；默认同规则连续失败两次、同问题冷却30秒，停滞邀请默认关闭。
- ../ui/advisorPanel.ts：只持有getSnapshot/subscribe/subscribeActions的只读门面、设备高亮回调和页面导航回调，不持有dispatch。

建议按钮只展开/聚焦允许的页面入口；确认加液、取样和事件完成仍使用各自的Store业务流程。打开导师或查看提示不会完成时间轴事件。到期通知继续由现有程序时间轴生成。请求不阻塞实验，切换实验/组别、版本或相关事实变化时取消或丢弃旧提示，并移除导师拥有的旧高亮。页面卸载/HMR时取消请求、定时器、监听和订阅。

## 可选现有服务端代理

本任务没有建立后端，也没有配置真实模型服务。若部署方已经提供同源服务端代理，可设置公开地址VITE_ADVISOR_PROXY_URL=/api/advisor/hint，再重启开发服务器或重新构建。仅接受同源http(s)地址，不接受跨域、URL账户、查询参数或fragment；未配置或配置无效时继续规则模式。

模型密钥只由现有服务端管理，不能放入浏览器代码、VITE变量或代理URL。前端不发送Authorization密钥。

POST JSON请求字段：requestId、runId、runRevision、instruction（固定指令）、context（AdvisorContext）。代理必须把学生问题和所有上下文字段作为数据处理，保留固定指令；固定指令要求一句简短提示、仅基于已验证事实、只建议允许动作、不编造数值、不绕过约束、不误判合法对照、指出缺项。

响应JSON结构：

```json
{
  "requestId": "原请求requestId",
  "runId": "原请求runId",
  "runRevision": 1,
  "reply": {
    "hintText": "先补充同方法的校准依据，缺少已审核标曲时浓度应保持未知。",
    "focusTargetId": "HPLC_machine",
    "suggestedActionId": "analysis.calibration",
    "relatedRuleIds": ["calibration.missing"],
    "evidenceIds": ["rule:calibration.missing"],
    "responseType": "evidence_gap"
  }
}
```

示例编号和版本仅示意结构，实际必须使用请求中的值；所有动作、目标、规则和证据ID必须来自该请求的允许列表，不能照抄不存在的ID。responseType只接受question/action_hint/evidence_gap；无需定位时两个ID可为null。reply不得包含delivery等额外字段，AI/规则来源由程序标记。

默认5秒超时；网络/HTTP错误、无效JSON、超长/多句文本、未验证数值、非法编号或不匹配的请求信封均回退为确定性规则提示。版本已过期时直接丢弃，不为旧上下文返回回退提示。学生问题不是权限来源，模型回复不能新增允许动作。前端校验与Store约束共同限制行为；没有把自然语言回复当作实验事实保存。

## 验证

远程执行：

```sh
npm run build
node --experimental-strip-types --test tests/*.test.mjs
node tests/browser-startup-probe.mjs
```

advisor.test.mjs使用显式测试代理模拟响应，不代表部署环境已经接通模型。浏览器探针访问实际开发页面，验证规则来源、缺标曲、合法无酶对照、连续失败提示、只读导航、旧提示清理及原有加样/路线切换；远程无头Firefox缺少WebGL2，因此不覆盖GPU场景视觉质量。
