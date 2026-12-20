import { describe, expect, it } from "vitest";
import { mergeCatalog } from "./catalog";

describe("mergeCatalog labels", () => {
  it("keeps the friendly label when the server only echoes the kind", () => {
    const cat = mergeCatalog({ items: [{ kind: "pipelines.run", label: "pipelines.run", description: "", impact: "low", schema: { type: "object", properties: {} } }] });
    expect(cat.find((k) => k.kind === "pipelines.run")?.label).toBe("Run pipeline");
  });
  it("uses a real server label", () => {
    const cat = mergeCatalog({ items: [{ kind: "bi.saved_query", label: "Run saved query", impact: "low", schema: { type: "object", properties: {} } }] });
    expect(cat.find((k) => k.kind === "bi.saved_query")?.label).toBe("Run saved query");
  });
});
