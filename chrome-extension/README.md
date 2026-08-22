# 职申助手 Chrome Extension

## 本地加载

1. 打开 Chrome，进入 `chrome://extensions/`。
2. 开启右上角“开发者模式”。
3. 点击“加载已解压的扩展程序”。
4. 选择本项目的 `chrome-extension` 文件夹。
5. 刷新 `http://127.0.0.1:4173/application-ready`。

页面显示“浏览器插件已连接”后，即可粘贴网申 URL 并执行填写。

扩展不会填写密码、文件上传字段或点击最终提交按钮。每次填写任务只暂存在 `chrome.storage.session`，完成后删除。
