# 协作成员本地运行与数据使用

## 获取代码与启动

当前源码基线在服务器 `/home/ljx/FlavoLab` 的本地 Git。对于已有此服务器路径访问权限的开发者，可将代码克隆到新的工作位置。

```bash
git clone --no-local /home/ljx/FlavoLab
cd FlavoLab
```

其他环境使用同一 Git 基线的获准交接副本。按 [README 的本机运行步骤](../../README.md#本机运行)安装和构建门户、3D。使用 Python 3.10+ 和 Node.js 22.12+。本地构建使用自带的模型、图片和文献导读。线上已授权的 R1 全文教学副本在部署机本地保留；干净克隆可用教学导读。

公开配置 `public` 是日常开发和测试的默认值。它读取登记元数据、22 条待审案例和三篇精确登记的 PDF。缺失研究数据时仍可完成日常课程操作。模型服务未配置时显示对应状态。

## 本地检查

在仓库根目录执行：

```bash
python scripts/dev.py doctor
python scripts/dev.py check
npm --prefix platforms/lab3d-source test
```

如需安装证据查询命令，执行 `python -m pip install -e .`，再使用 `flavolab-evidence --workspace . --verify-sources`。

`doctor` 核对已登记的公开文献和运行源码。`check` 运行默认回归，明确跳过三项可选研究检查。全量研究资产的验证见下节。

浏览器回归先启动已构建的站点，再执行 `npx playwright install chromium` 和 `npm run test:browser`。默认地址是 `http://127.0.0.1:8767/`。可通过 `FRONTEND_URL` 指向本机其他端口。桌面与手机首页、课程模式、同源 3D 和历史跳转均可在无模型配置的副本中验证。

## 可选研究包

服务器本地受限包位于 `data/private/research/flavolab-research-v3.tar.gz`。同目录的 `.sha256` 保存原提供方校验值。获得权限的协作者通过内部渠道得到包和校验值后，在自己的仓库根目录显式执行：

```bash
python scripts/research_bundle.py import data/private/research/flavolab-research-v3.tar.gz --sha256 <提供方的SHA256>
python scripts/dev.py evidence --profile research
python scripts/dev.py check --profile research
```

导入器先核验全部 **117 项证据及 4 项派生文件**，再写入本工作区的 `data/raw/legacy/` 和 `data/derived/v3/`。相同文件跳过，目标字节冲突时停止。分发包排除五项旧外部模型、密钥和 private 数据。拥有研究资产的工作区可用 `python scripts/research_bundle.py export` 生成新的内部交接包。

## 本机配置与历史证据

实时 AI 使用 `data/private/runtime/tutor.json`，字段为 `base_url`、`model` 和 `api_key`。评分数据库和评阅码校验材料也由当前服务器保存于 `data/private/runtime/`。这些本地资料、全量研究包和冷归档均由 Git 忽略。恢复历史证据见[冷归档索引](historical-archives.md)。线上独立服务及代理见[部署说明](lan-site.md)。
