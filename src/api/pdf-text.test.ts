import { describe, expect, it } from "vitest";
import { groupImportedResumeLines } from "./workspace-service.js";

describe("groupImportedResumeLines", () => {
  it("groups a complete internship or job into one editable block", () => {
    const blocks = groupImportedResumeLines([
      "工作经历",
      "Skyworth 创维显示科技公司 电商内容营销 2025.12 — 2026.03",
      "负责小红书内容规划与执行。",
      "基于数据复盘优化内容方向。",
      "HomeFacial 广州蛋壳科技公司 新媒体运营实习生 2025.05 — 2025.08",
      "独立完成物料拍摄与文案撰写。",
    ]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({
      company: "Skyworth 创维显示科技公司",
      role: "电商内容营销",
      date_text: "2025.12 — 2026.03",
    });
    expect(blocks[0]?.bullets).toHaveLength(2);
    expect(blocks[1]).toMatchObject({
      company: "HomeFacial 广州蛋壳科技公司",
      role: "新媒体运营实习生",
      section_title: "实习经历",
    });
  });
});
