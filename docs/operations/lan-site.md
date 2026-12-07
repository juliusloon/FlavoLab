# FlavoLab 站点运行说明

## 服务和访问入口

- `8766` 为现行课程入口，`8769` 和 `80` 使用同一 Vue 后端。校园网入口包括 <http://10.70.160.64:8766/> 与 <http://10.70.194.126:8766/>。可用学校已配置的域名访问 <http://flc.zju.edu.cn:8766/>。
- `flavolab-portal.service` 从 `/home/ljx/FlavoLab` 启动，监听 `127.0.0.1:8767`，由 flc-proxy Nginx 对外服务。模板为 [flavolab-portal.service.in](../../ops/systemd/flavolab-portal.service.in)。
- [Nginx 站点配置](../../ops/nginx/flc-proxy.conf)部署至 `/home/ljx/flc-proxy/default.conf` 的单文件挂载。修改时保留挂载文件 inode，先运行 `docker exec flc-proxy nginx -t`，通过后热重载。
- `/lab3d/` 由同一 Vue 工作区服务。`/retro/` 经 Nginx 访问独立 FlavoRetro `127.0.0.1:8877`，该服务承担搜索、历史、证据与教材。可用 `/retro/api/health` 核对。代理适配见 [REPORT-117](../reports/REPORT-117-full-flavoretro-8766.md)。

## 构建和排障

从 Vue 仓库根目录按 [README](../../README.md#本机运行)构建。线上门户和 3D 构建保留旧哈希静态资产，以便正在使用的浏览器续取。两个构建入口按现有配置预压缩资源。服务源码变化后重启门户进程。

```bash
systemctl --user status flavolab-portal.service
journalctl --user -u flavolab-portal.service -n 50 --no-pager
systemctl --user restart flavolab-portal.service
```

浏览器存储按协议、主机和端口隔离。课内成绩后台使用 Vue 本机 `data/private/runtime/` 下的 SQLite 与评阅码校验文件。冷归档的路径和校验见[现行索引](historical-archives.md)。

当前界面部署、线上复验及回滚副本入口见 [REPORT-137](../reports/REPORT-137-governance-and-ui-deployment.md)。

## 实时导师

本机上游由 `strata-iq3s.service` 单独管理。Vue 从 `data/private/runtime/tutor.json` 读取 `base_url`、`model` 和 `api_key`，当前配置走回环 `127.0.0.1:8080/v1`。`/api/health` 反映配置状态。课堂操作可在模型不可用时继续。复制代码时运行配置、学生记录与密钥随原存储边界保管。

历史托管、缓存与性能核验见 [REPORT-113](../reports/REPORT-113-serving-capacity.md)、[REPORT-115](../reports/REPORT-115-enable-local-strata-tutor.md)和 [REPORT-121](../reports/REPORT-121-precompressed-serving-publicdir.md)。
