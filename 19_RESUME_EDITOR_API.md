# Resume Editor API 接入

本轮把 Resume Editor 的关键写路径接入既有 Revision / Evidence 模型，不新增产品范围。

## 已实现

- `GET /api/resumes/{resume_id}`：读取简历及当前不可变 Revision。
- `POST /api/tailoring-proposals/{proposal_id}/apply`：提交显式修改决策，复用 Runtime 的证据校验与 Revision 事务。
- `POST /api/resumes/{resume_id}/validations`：校验当前 Revision 中可见 Bullet Version 的证据状态。
- Web 端增加共享的 `resumeApi` 客户端契约。

## 保持的产品边界

- `BLOCKED` 修改不能被接受，由 Runtime 和数据库双重约束。
- Proposal 应用不会覆盖原 Revision，而是创建新的 Resume Revision。
- `FAILED` 的 Bullet Version 计入 unsupported claim，并阻止导出。
- `PENDING` 与真实技能缺口只形成 review / warning，不等同于 unsupported claim。

## Demo 与真实资源

`/resumes/demo/editor` 继续使用内置演示数据，便于无数据库运行和视觉验收。真实 UUID 页面将在完成种子数据与认证会话后，通过同一 `resumeApi` 加载和提交。
