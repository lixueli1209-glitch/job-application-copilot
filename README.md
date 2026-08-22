# 职申助手（Job Application Copilot）

一套以真实职业资料为证据底座的求职申请工作台，覆盖个人档案、经历库、岗位 JD 分析、简历定制、申请资料确认和 Chrome 自动填写。

## 当前能力

- 个人档案与 Experience Bank
- 岗位 JD 列表、版本化编辑、分析与经历匹配
- PDF 简历解析与分段确认
- Resume Editor 模块增删改、排序和版本历史
- 证据验证、预览与 PDF 导出
- Application Ready Profile
- Chrome Extension 网申字段识别与填写
- 本地磁盘数据库，重启后保留数据

## 本地运行

```bash
pnpm install
pnpm run build
node dist/app/demo-api-main.js
```

另开终端启动 Web：

```bash
pnpm run web:dev
```

访问 `http://127.0.0.1:4173`。本地数据库保存在 `.local-data/job-copilot`，不会提交到 Git。

## 验证

```bash
pnpm run typecheck
pnpm test -- --run
pnpm run web:build
pnpm run build
```
