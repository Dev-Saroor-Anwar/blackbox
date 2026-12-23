import { expect, it } from "vitest";
import { parseReport, splitCitations } from "./report";

it("reads the parts of a report", () => {
  const report = "# Title\n\n## Summary\n\nIt failed. [1]\n\n- One\n- Two\n";
  expect(parseReport(report)).toEqual([
    { kind: "title", text: "Title" },
    { kind: "heading", text: "Summary" },
    { kind: "paragraph", text: "It failed. [1]" },
    { kind: "list", items: ["One", "Two"] },
  ]);
});

it("finds source numbers", () => {
  expect(splitCitations("It failed. [1] [2] Then it [x] stopped. [12]")).toEqual([
    "It failed.", 1, 2, " Then it [x] stopped.", 12,
  ]);
});
