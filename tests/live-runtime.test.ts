import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAgentSessionFromServices,
  createAgentSessionRuntime,
  createAgentSessionServices,
  SessionManager,
} from "@earendil-works/pi-coding-agent";
import {
  createAssistantMessageEventStream,
  type AssistantMessage,
} from "@earendil-works/pi-ai";
import { afterEach, describe, expect, it } from "vitest";

import piAdvice from "../src/index.js";
import { resetProcessState } from "../src/process-state.js";

const BASE_MODEL = {
  baseUrl: "http://127.0.0.1:1",
  api: "scripted-api",
  provider: "scripted",
  input: ["text"],
  reasoning: false,
  contextWindow: 10_000,
  maxTokens: 1_000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
};

const ADVISEE_MODEL = {
  ...BASE_MODEL,
  id: "advisee",
  name: "Advisee",
};

const ADVISOR_MODEL = {
  ...BASE_MODEL,
  id: "advisor",
  name: "Advisor",
};

interface RecordedRequest {
  model: string;
  tools: string[];
  lastRole?: string;
  lastText?: string;
}

function messageText(message: any): string {
  const content = message?.content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((part: any) => part?.type === "text")
    .map((part: any) => part.text)
    .join("");
}

function effectiveTools(messages: readonly any[]): string[] {
  const active = new Set<string>();
  for (const message of messages) {
    if (message.role !== "system") continue;
    for (const tool of message.toolsRemoved ?? []) active.delete(tool.name);
    for (const tool of message.toolsAdded ?? []) active.add(tool.name);
  }
  return [...active];
}

afterEach(() => resetProcessState());

describe("live advice runtime", () => {
  it("hides tools only for the review request and preserves them across tree navigation", async () => {
    const root = await mkdtemp(join(tmpdir(), "pi-advice-live-test-"));
    const agentDir = join(root, "agent");
    const cwd = join(root, "project");
    await mkdir(agentDir, { recursive: true });
    await mkdir(cwd, { recursive: true });
    await writeFile(
      join(agentDir, "settings.json"),
      JSON.stringify({
        "pi-advice": {
          provider: "scripted",
          model: "advisor",
          thinkingLevel: "off",
        },
      }),
    );
    const previousAgentDir = process.env.PI_CODING_AGENT_DIR;
    process.env.PI_CODING_AGENT_DIR = agentDir;

    const requests: RecordedRequest[] = [];
    const provider = (pi: any) =>
      pi.registerProvider("scripted", {
        name: "Scripted",
        baseUrl: BASE_MODEL.baseUrl,
        api: BASE_MODEL.api,
        apiKey: "dummy",
        models: [ADVISEE_MODEL, ADVISOR_MODEL],
        streamSimple(model: any, context: any) {
          const nonSystem = context.messages.filter(
            (message: any) => message.role !== "system",
          );
          const last = nonSystem.at(-1);
          requests.push({
            model: model.id,
            tools: effectiveTools(context.messages),
            lastRole: last?.role,
            lastText: messageText(last),
          });
          const stream = createAssistantMessageEventStream();
          const message: AssistantMessage = {
            role: "assistant",
            content: [],
            api: model.api,
            provider: model.provider,
            model: model.id,
            usage: {
              input: 1,
              output: 1,
              cacheRead: 0,
              cacheWrite: 0,
              totalTokens: 2,
              cost: {
                input: 0,
                output: 0,
                cacheRead: 0,
                cacheWrite: 0,
                total: 0,
              },
            },
            stopReason: "stop",
            timestamp: Date.now(),
          };
          queueMicrotask(() => {
            const text = {
              type: "text",
              text: model.id === "advisor" ? "Advice." : "Done.",
            } as const;
            message.content.push(text);
            stream.push({ type: "start", partial: message });
            stream.push({
              type: "text_start",
              contentIndex: 0,
              partial: message,
            });
            stream.push({
              type: "text_end",
              contentIndex: 0,
              content: text.text,
              partial: message,
            });
            stream.push({ type: "done", reason: "stop", message });
            stream.end();
          });
          return stream;
        },
      });

    const runtime = await createAgentSessionRuntime(
      async ({ sessionManager }) => {
        const services = await createAgentSessionServices({
          cwd,
          agentDir,
          resourceLoaderOptions: {
            extensionFactories: [provider, piAdvice],
            noExtensions: true,
          },
        });
        const result = await createAgentSessionFromServices({
          services,
          sessionManager,
          model: ADVISEE_MODEL as any,
          tools: ["read"],
        });
        return { ...result, services, diagnostics: services.diagnostics };
      },
      { cwd, agentDir, sessionManager: SessionManager.create(cwd) },
    );

    await runtime.session.bindExtensions({
      commandContextActions: {
        waitForIdle: () => runtime.session.waitForIdle(),
        switchSession: (path: string, options: any) =>
          runtime.switchSession(path, options),
        newSession: (options: any) => runtime.newSession(options),
        fork: (entryId: string, options: any) => runtime.fork(entryId, options),
        navigateTree: (targetId: string, options: any) =>
          runtime.session.navigateTree(targetId, options),
        reload: () => runtime.session.reload(),
      },
    });

    try {
      await runtime.session.prompt("work");
      await runtime.session.waitForIdle();

      const beforeAdviceEntry = runtime.session.sessionManager
        .getEntries()
        .find(
          (entry: any) =>
            entry.type === "message" && entry.message?.role === "assistant",
        ) as { id: string } | undefined;
      expect(beforeAdviceEntry).toBeDefined();

      await runtime.session.prompt("/advise");
      await runtime.session.waitForIdle();

      expect(requests).toHaveLength(3);
      expect(requests[0]).toMatchObject({
        model: "advisee",
        tools: ["read"],
        lastRole: "user",
      });
      expect(requests[1]).toMatchObject({
        model: "advisor",
        tools: [],
        lastRole: "user",
      });
      expect(requests[1]?.lastText).toContain(
        "Pause and take a fresh, sharper look",
      );
      expect(requests[2]).toMatchObject({
        model: "advisee",
        tools: ["read"],
        lastRole: "user",
      });
      expect(requests[2]?.lastText).toContain(
        "Continue now based on the realization",
      );

      await runtime.session.prompt("next");
      await runtime.session.waitForIdle();
      expect(requests[3]).toMatchObject({
        model: "advisee",
        tools: ["read"],
        lastRole: "user",
      });

      await runtime.session.navigateTree(beforeAdviceEntry!.id);
      await runtime.session.prompt("after branch");
      await runtime.session.waitForIdle();
      expect(requests[4]).toMatchObject({
        model: "advisee",
        tools: ["read"],
        lastRole: "user",
      });

      const entries = runtime.session.sessionManager.getEntries();
      const persistedToolRemoval = entries.some(
        (entry: any) =>
          entry.type === "message" &&
          entry.message?.role === "system" &&
          (entry.message.toolsRemoved?.length ?? 0) > 0,
      );
      expect(persistedToolRemoval).toBe(false);
    } finally {
      await runtime.dispose();
      if (previousAgentDir === undefined)
        delete process.env.PI_CODING_AGENT_DIR;
      else process.env.PI_CODING_AGENT_DIR = previousAgentDir;
      await rm(root, { recursive: true, force: true });
    }
  }, 20_000);
});
