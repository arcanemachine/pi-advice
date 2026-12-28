import { describe, expect, it } from "vitest";

import { buildAdvisePrompt, buildContinuationPrompt } from "../src/prompts.js";

describe("buildAdvisePrompt", () => {
  it("uses self-reconsideration framing and the tool-free rule by default", () => {
    const prompt = buildAdvisePrompt({ tools: false, context: "" });
    expect(prompt).toContain("take a fresh, sharper look at your own work");
    expect(prompt).toContain("Treat this as your own ongoing work");
    expect(prompt).toContain("Recommended next action(s):");
    expect(prompt).toContain("No tools are available");
    expect(prompt).not.toContain("minimal read-only investigation");
    expect(prompt).not.toContain("Focus for this reconsideration:");
    expect(prompt).not.toContain("You are the advisor");
    expect(prompt).not.toContain("You are the advisee");
    expect(prompt).toContain("never mention an advisor");
  });

  it("allows a concise no-change conclusion", () => {
    const prompt = buildAdvisePrompt({ tools: false, context: "" });
    expect(prompt).toContain("Finding no material issue is valid");
    expect(prompt).toContain("without inventing criticism");
    expect(prompt).toContain("Only recommend actions backed by a finding");
    expect(prompt).toContain(
      "if no authorized work remains, do not recommend continuing",
    );
  });

  it("switches to the tool-enabled rules with --tools", () => {
    const prompt = buildAdvisePrompt({ tools: true, context: "" });
    expect(prompt).toContain("minimal read-only investigation");
    expect(prompt).not.toContain("No tools are available");
  });

  it("appends user context under a neutral delimiter", () => {
    const prompt = buildAdvisePrompt({
      tools: false,
      context: "focus on whether the approach matches the plan",
    });
    expect(prompt).toContain(
      "Focus for this reconsideration:\nfocus on whether the approach matches the plan",
    );
  });

  it("trims blank context and omits the focus section", () => {
    const blank = buildAdvisePrompt({ tools: false, context: "   " });
    expect(blank).not.toContain("Focus for this reconsideration:");
  });
});

describe("buildContinuationPrompt", () => {
  it("frames continuation as acting from the model's own realization", () => {
    const prompt = buildContinuationPrompt();
    expect(prompt).toContain("Continue now based on the realization");
    expect(prompt).toContain("That realization is your own");
    expect(prompt).toContain("Take the next concrete action");
  });
});
