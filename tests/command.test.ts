import { describe, expect, it } from "vitest";

import {
  adviseCompletions,
  adviseEveryCompletions,
  ADVISE_EVERY_USAGE,
  ADVISE_USAGE,
  parseAdvise,
  parseAdviseEvery,
} from "../src/command.js";

describe("parseAdvise", () => {
  it("bare advise is valid and tool-free", () => {
    expect(parseAdvise("")).toEqual({
      kind: "advise",
      tools: false,
      stop: false,
      context: "",
    });
    expect(parseAdvise("   ")).toEqual({
      kind: "advise",
      tools: false,
      stop: false,
      context: "",
    });
  });

  it("treats plain text as additional context", () => {
    expect(parseAdvise("focus on correctness")).toEqual({
      kind: "advise",
      tools: false,
      stop: false,
      context: "focus on correctness",
    });
  });

  it("accepts --tools and its -t alias", () => {
    expect(parseAdvise("--tools")).toEqual({
      kind: "advise",
      tools: true,
      stop: false,
      context: "",
    });
    expect(parseAdvise("-t inspect first")).toEqual({
      kind: "advise",
      tools: true,
      stop: false,
      context: "inspect first",
    });
    expect(parseAdvise("--tools inspect first")).toEqual({
      kind: "advise",
      tools: true,
      stop: false,
      context: "inspect first",
    });
  });

  it("rejects an unknown leading option with usage", () => {
    const result = parseAdvise("--verbose something");
    expect(result.kind).toBe("usage");
    expect(result).toEqual({
      kind: "usage",
      error: ADVISE_USAGE,
    });
  });

  it("accepts --stop and its -s alias", () => {
    expect(parseAdvise("-s inspect first")).toEqual({
      kind: "advise",
      tools: false,
      stop: true,
      context: "inspect first",
    });
    expect(parseAdvise("--tools -s inspect first")).toEqual({
      kind: "advise",
      tools: true,
      stop: true,
      context: "inspect first",
    });
    expect(parseAdvise("--stop --tools inspect first")).toEqual({
      kind: "advise",
      tools: true,
      stop: true,
      context: "inspect first",
    });
  });

  it("does not treat a later --tools as an option", () => {
    const result = parseAdvise("focus --tools");
    expect(result).toEqual({
      kind: "advise",
      tools: false,
      stop: false,
      context: "focus --tools",
    });
  });

  it("rejects duplicate and unknown leading options", () => {
    expect(parseAdvise("--tools --tools")).toEqual({
      kind: "usage",
      error: ADVISE_USAGE,
    });
    expect(parseAdvise("-s --stop")).toEqual({
      kind: "usage",
      error: ADVISE_USAGE,
    });
    expect(parseAdvise("-t --tools")).toEqual({
      kind: "usage",
      error: ADVISE_USAGE,
    });
    expect(parseAdvise("--verbose something")).toEqual({
      kind: "usage",
      error: ADVISE_USAGE,
    });
  });
});

describe("parseAdviseEvery", () => {
  it("requires arguments", () => {
    expect(parseAdviseEvery("").kind).toBe("usage");
  });

  it("parses a positive integer interval", () => {
    expect(parseAdviseEvery("50")).toEqual({
      kind: "schedule",
      every: 50,
      tools: false,
      stop: false,
      context: "",
    });
  });

  it("parses interval with context", () => {
    expect(
      parseAdviseEvery("50 focus on correctness and overlooked risks"),
    ).toEqual({
      kind: "schedule",
      every: 50,
      tools: false,
      stop: false,
      context: "focus on correctness and overlooked risks",
    });
  });

  it("parses interval with --tools and its -t alias", () => {
    expect(parseAdviseEvery("50 --tools")).toEqual({
      kind: "schedule",
      every: 50,
      tools: true,
      stop: false,
      context: "",
    });
    expect(parseAdviseEvery("50 -t inspect first")).toEqual({
      kind: "schedule",
      every: 50,
      tools: true,
      stop: false,
      context: "inspect first",
    });
    expect(
      parseAdviseEvery("50 --tools inspect the relevant implementation first"),
    ).toEqual({
      kind: "schedule",
      every: 50,
      tools: true,
      stop: false,
      context: "inspect the relevant implementation first",
    });
  });

  it("accepts --stop and its -s alias", () => {
    expect(parseAdviseEvery("50 -s inspect first")).toEqual({
      kind: "schedule",
      every: 50,
      tools: false,
      stop: true,
      context: "inspect first",
    });
    expect(parseAdviseEvery("50 --tools -s inspect first")).toEqual({
      kind: "schedule",
      every: 50,
      tools: true,
      stop: true,
      context: "inspect first",
    });
    expect(parseAdviseEvery("50 --stop --tools inspect first")).toEqual({
      kind: "schedule",
      every: 50,
      tools: true,
      stop: true,
      context: "inspect first",
    });
  });

  it("parses off", () => {
    expect(parseAdviseEvery("off")).toEqual({ kind: "off" });
  });

  it("rejects off with trailing arguments", () => {
    const result = parseAdviseEvery("off 50");
    expect(result.kind).toBe("usage");
    expect(result).toEqual({
      kind: "usage",
      error: "/advise-every off takes no arguments.\n\n" + ADVISE_EVERY_USAGE,
    });
  });

  it.each(["0", "-1", "1.5", "abc", "3.0", "1e3", "0x5"])(
    "rejects invalid interval %s",
    (arg) => {
      const result = parseAdviseEvery(arg);
      expect(result.kind).toBe("usage");
      expect(result).toEqual({
        kind: "usage",
        error: ADVISE_EVERY_USAGE,
      });
    },
  );

  it("rejects an unsafe integer", () => {
    const result = parseAdviseEvery(`${Number.MAX_SAFE_INTEGER + 1}`);
    expect(result.kind).toBe("usage");
    expect(result).toEqual({
      kind: "usage",
      error: ADVISE_EVERY_USAGE,
    });
  });

  it("rejects an unknown leading option after the interval", () => {
    const result = parseAdviseEvery("5 --verbose");
    expect(result.kind).toBe("usage");
    expect(result).toEqual({
      kind: "usage",
      error: ADVISE_EVERY_USAGE,
    });
  });
});

describe("adviseCompletions", () => {
  it("offers all options at the initial position", () => {
    expect(adviseCompletions("")?.map((item) => item.value)).toEqual([
      "-t",
      "--tools",
      "-s",
      "--stop",
    ]);
  });

  it("offers each option while typing it", () => {
    expect(adviseCompletions("--t")?.map((item) => item.value)).toEqual([
      "--tools",
    ]);
    expect(adviseCompletions("-t")?.map((item) => item.value)).toEqual([
      "-t -s",
      "-t --stop",
    ]);
    expect(adviseCompletions("--s")?.map((item) => item.value)).toEqual([
      "--stop",
    ]);
    expect(adviseCompletions("-s")?.map((item) => item.value)).toEqual([
      "-s -t",
      "-s --tools",
    ]);
  });

  it("chains the remaining option with the full prefix", () => {
    expect(adviseCompletions("--tools ")?.map((item) => item.value)).toEqual([
      "--tools -s",
      "--tools --stop",
    ]);
    expect(adviseCompletions("-t ")?.map((item) => item.value)).toEqual([
      "-t -s",
      "-t --stop",
    ]);
    expect(adviseCompletions("--tools")?.map((item) => item.value)).toEqual([
      "--tools -s",
      "--tools --stop",
    ]);
    expect(adviseCompletions("--stop --t")).toEqual([
      expect.objectContaining({ value: "--stop --tools", label: "--tools" }),
    ]);
    expect(adviseCompletions("--tools --stop ")).toBeNull();
    expect(adviseCompletions("--tools -s ")).toBeNull();
  });

  it("returns null for plain context or unrelated option typing", () => {
    expect(adviseCompletions("focus")).toBeNull();
    expect(adviseCompletions("--x")).toBeNull();
    expect(adviseCompletions("--tools focus")).toBeNull();
  });
});

describe("adviseEveryCompletions", () => {
  it("offers off at the first argument position", () => {
    expect(adviseEveryCompletions("")).toEqual([
      expect.objectContaining({ value: "off" }),
    ]);
    expect(adviseEveryCompletions("of")).toEqual([
      expect.objectContaining({ value: "off" }),
    ]);
  });

  it("offers all options after a valid interval and whitespace", () => {
    expect(adviseEveryCompletions("50 ")?.map((item) => item.value)).toEqual([
      "50 -t",
      "50 --tools",
      "50 -s",
      "50 --stop",
    ]);
    expect(adviseEveryCompletions("50 --t")?.map((item) => item.value)).toEqual(
      ["50 --tools"],
    );
    expect(adviseEveryCompletions("50 -t")?.map((item) => item.value)).toEqual([
      "50 -t -s",
      "50 -t --stop",
    ]);
  });

  it("chains the remaining option with the full interval prefix", () => {
    expect(
      adviseEveryCompletions("50 --tools ")?.map((item) => item.value),
    ).toEqual(["50 --tools -s", "50 --tools --stop"]);
    expect(
      adviseEveryCompletions("50 --tools")?.map((item) => item.value),
    ).toEqual(["50 --tools -s", "50 --tools --stop"]);
    expect(adviseEveryCompletions("50 -t ")?.map((item) => item.value)).toEqual(
      ["50 -t -s", "50 -t --stop"],
    );
    expect(adviseEveryCompletions("50 --stop --t")).toEqual([
      expect.objectContaining({ value: "50 --stop --tools", label: "--tools" }),
    ]);
    expect(adviseEveryCompletions("50 --tools --stop ")).toBeNull();
    expect(adviseEveryCompletions("50 --tools -s ")).toBeNull();
  });

  it("returns null while typing the interval number or context", () => {
    expect(adviseEveryCompletions("5")).toBeNull();
    expect(adviseEveryCompletions("50 focus")).toBeNull();
  });

  it("returns null for an unrelated option after the interval", () => {
    expect(adviseEveryCompletions("50 --x")).toBeNull();
  });
});
