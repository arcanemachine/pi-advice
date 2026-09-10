/**
 * Command parsing, usage text, and autocomplete for `/advise` and `/advise-every`.
 *
 * Parsing is pure so it can be tested exhaustively without a Pi context. The
 * rules enforce the approved command forms and surface concise usage for
 * malformed input rather than silently treating options as context.
 */

/** Structural shape of a Pi autocomplete item, kept local so the package stays standalone. */
export interface CommandCompletion {
  value: string;
  label: string;
  description?: string;
}

/** Options that change how a cycle runs. Options must precede free-form context. */
const TOOLS_OPTION = "--tools";
const TOOLS_ALIAS = "-t";
const STOP_OPTION = "--stop";
const STOP_ALIAS = "-s";
const CYCLE_OPTIONS = [
  TOOLS_ALIAS,
  TOOLS_OPTION,
  STOP_ALIAS,
  STOP_OPTION,
] as const;
type CycleOption = (typeof CYCLE_OPTIONS)[number];
type CycleOptionKind = "tools" | "stop";

/** Representative forms shown for malformed `/advise-every` input. */
export const ADVISE_EVERY_USAGE = [
  "Usage:",
  "  /advise-every 50",
  "  /advise-every 50 focus on correctness and overlooked risks",
  "  /advise-every 50 -t",
  "  /advise-every 50 --tools",
  "  /advise-every 50 -s",
  "  /advise-every 50 --stop",
  "  /advise-every 50 -t -s inspect the relevant implementation first",
  "  /advise-every off",
].join("\n");

/** Representative forms shown for malformed `/advise` input. */
export const ADVISE_USAGE = [
  "Usage:",
  "  /advise",
  "  /advise focus on whether the current approach matches the plan",
  "  /advise -t",
  "  /advise --tools",
  "  /advise -s",
  "  /advise --stop",
  "  /advise -t -s inspect the relevant implementation before reconsidering",
].join("\n");

export interface AdviseCommand {
  kind: "advise";
  tools: boolean;
  stop: boolean;
  context: string;
}

export interface AdviseEveryOff {
  kind: "off";
}

export interface AdviseEverySchedule {
  kind: "schedule";
  every: number;
  tools: boolean;
  stop: boolean;
  context: string;
}

export interface CommandUsage {
  kind: "usage";
  error: string;
}

export type AdviseParseResult = AdviseCommand | CommandUsage;
export type AdviseEveryParseResult =
  | AdviseEverySchedule
  | AdviseEveryOff
  | CommandUsage;

/** Parse the leading cycle options and return the remaining context. */
function parseCycleOptions(
  args: string,
): { tools: boolean; stop: boolean; context: string } | null {
  let remaining = args.trim();
  let tools = false;
  let stop = false;

  while (remaining.startsWith("-")) {
    const match = /^(\S+)(?:\s+|$)/.exec(remaining);
    const option = match?.[1] as CycleOption | undefined;
    if (!match || !option || !CYCLE_OPTIONS.includes(option)) return null;
    if (cycleOptionKind(option) === "tools") {
      if (tools) return null;
      tools = true;
    } else {
      if (stop) return null;
      stop = true;
    }
    remaining = remaining.slice(match[0].length).trimStart();
  }

  return { tools, stop, context: remaining };
}

/** Parse `/advise` arguments. */
export function parseAdvise(args: string): AdviseParseResult {
  const parsed = parseCycleOptions(args);
  if (!parsed) return { kind: "usage", error: ADVISE_USAGE };
  return { kind: "advise", ...parsed };
}

/**
 * Parse `/advise-every` arguments.
 *
 * The first token is either `off` (with no trailing args) or a positive safe
 * integer. After the interval, cycle options may appear in either order;
 * remaining text is opaque context. Options must precede that context.
 */
export function parseAdviseEvery(args: string): AdviseEveryParseResult {
  const trimmed = args.trim();
  if (trimmed === "") {
    return { kind: "usage", error: ADVISE_EVERY_USAGE };
  }

  const firstToken = trimmed.split(/\s+/)[0] ?? "";
  if (firstToken === "off") {
    if (/\S/.test(trimmed.slice(firstToken.length))) {
      return {
        kind: "usage",
        error: "/advise-every off takes no arguments.\n\n" + ADVISE_EVERY_USAGE,
      };
    }
    return { kind: "off" };
  }

  if (!/^\d+$/.test(firstToken)) {
    return { kind: "usage", error: ADVISE_EVERY_USAGE };
  }
  const every = Number(firstToken);
  if (firstToken === "0" || !Number.isSafeInteger(every) || every < 1) {
    return { kind: "usage", error: ADVISE_EVERY_USAGE };
  }

  return parseAfterInterval(every, trimmed.slice(firstToken.length));
}

function parseAfterInterval(
  every: number,
  rest: string,
): AdviseEveryParseResult {
  const parsed = parseCycleOptions(rest);
  if (!parsed) return { kind: "usage", error: ADVISE_EVERY_USAGE };
  return { kind: "schedule", every, ...parsed };
}

function cycleOptionKind(option: CycleOption): CycleOptionKind {
  return option === TOOLS_OPTION || option === TOOLS_ALIAS ? "tools" : "stop";
}

const OPTION_COMPLETIONS: Record<CycleOption, CommandCompletion> = {
  [TOOLS_ALIAS]: {
    value: TOOLS_ALIAS,
    label: TOOLS_ALIAS,
    description: "Alias for --tools",
  },
  [TOOLS_OPTION]: {
    value: TOOLS_OPTION,
    label: TOOLS_OPTION,
    description:
      "Let the reconsidering model investigate with the active tools",
  },
  [STOP_OPTION]: {
    value: STOP_OPTION,
    label: STOP_OPTION,
    description: "Give advice without continuing the current work",
  },
  [STOP_ALIAS]: {
    value: STOP_ALIAS,
    label: STOP_ALIAS,
    description: "Alias for --stop",
  },
};

const OFF_COMPLETION: CommandCompletion = {
  value: "off",
  label: "off",
  description: "Disable the automatic advise schedule",
};

/**
 * Complete a leading option chain. Pi replaces the full argument prefix with
 * the completion value, so each completion preserves all already-entered
 * options before replacing the current token.
 */
function completeCycleOptions(
  optionInput: string,
  valuePrefix = "",
): CommandCompletion[] | null {
  const trimmedStart = optionInput.trimStart();
  const leadingWhitespace = optionInput.slice(
    0,
    optionInput.length - trimmedStart.length,
  );
  const trailingSpace = /\s$/.test(optionInput);
  const tokens = trimmedStart === "" ? [] : trimmedStart.trim().split(/\s+/);
  const current = trailingSpace ? "" : (tokens.at(-1) ?? "");
  const currentIsComplete = CYCLE_OPTIONS.includes(current as CycleOption);
  const previous = trailingSpace ? tokens : tokens.slice(0, -1);
  const used = new Set<CycleOptionKind>();

  for (const token of previous) {
    if (!CYCLE_OPTIONS.includes(token as CycleOption)) return null;
    const option = token as CycleOption;
    const kind = cycleOptionKind(option);
    if (used.has(kind)) return null;
    used.add(kind);
  }
  if (currentIsComplete) {
    const option = current as CycleOption;
    const kind = cycleOptionKind(option);
    if (used.has(kind)) return null;
    used.add(kind);
  }

  if (current !== "" && !currentIsComplete && !current.startsWith("-")) {
    return null;
  }
  const currentPrefix = currentIsComplete ? "" : current;
  const matches = CYCLE_OPTIONS.filter(
    (option) =>
      !used.has(cycleOptionKind(option)) && option.startsWith(currentPrefix),
  );
  if (matches.length === 0) return null;

  const beforeCurrent = trailingSpace
    ? optionInput
    : currentIsComplete
      ? `${optionInput} `
      : `${leadingWhitespace}${optionInput.slice(
          leadingWhitespace.length,
          optionInput.length - current.length,
        )}`;
  return matches.map((option) => ({
    ...OPTION_COMPLETIONS[option],
    value: `${valuePrefix}${beforeCurrent}${option}`,
  }));
}

/** Completions for `/advise`, including chained leading cycle options. */
export function adviseCompletions(prefix: string): CommandCompletion[] | null {
  return completeCycleOptions(prefix);
}

/**
 * Completions for `/advise-every`. Offers `off` at the first argument position
 * and chained cycle options after a valid interval.
 */
export function adviseEveryCompletions(
  prefix: string,
): CommandCompletion[] | null {
  const interval = /^(\d+)(\s+.*)?$/s.exec(prefix);
  if (interval) {
    const intervalText = interval[1] ?? "";
    const optionInput = prefix.slice(intervalText.length);
    if (!/\s/.test(optionInput)) return null;
    return completeCycleOptions(optionInput, intervalText);
  }

  if (prefix.startsWith("-")) return null;
  if (/\d/.test(prefix.charAt(0))) return null;
  if (prefix === "" || "off".startsWith(prefix)) return [OFF_COMPLETION];
  return null;
}
