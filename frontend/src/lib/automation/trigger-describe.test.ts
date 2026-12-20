import { describe, expect, it } from "vitest";
import { describeTrigger } from "@/components/automation/triggers";

describe("describeTrigger", () => {
  it("names the pipeline an event trigger is narrowed to", () => {
    expect(describeTrigger({ type: "event", config: { event: "pipeline.run_succeeded", filter: { pipeline_id: "p1" }, filter_label: "Churn - append" } })).toBe(
      "A pipeline run succeeded: Churn - append",
    );
  });
  it("says when an event trigger fires for any resource", () => {
    expect(describeTrigger({ type: "event", config: { event: "pipeline.run_succeeded" } })).toBe("A pipeline run succeeded (any pipeline)");
    expect(describeTrigger({ type: "event", config: { event: "dataset.ingest_finished", filter: { ok: true } } })).toBe(
      "A dataset finished ingesting (any dataset)",
    );
  });
  it("falls back to the id when no label was saved", () => {
    expect(describeTrigger({ type: "event", config: { event: "model.drift_detected", filter: { model_id: "m1" } } })).toBe("A model's data drifted: m1");
  });
});
