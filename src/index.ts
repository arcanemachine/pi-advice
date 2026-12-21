import type {
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";

import {
  AdviceController,
  type AdviceDeps,
  type AdvisorModel,
} from "./advice-controller.js";
import { adviseCompletions, adviseEveryCompletions } from "./command.js";
import { loadConfig } from "./config.js";
import { appendToolFreeRequestPatch } from "./tool-hiding.js";

export default function piAdvice(pi: ExtensionAPI): void {
  let ctxRef: ExtensionContext | undefined;
  const ctx = (): ExtensionContext => {
    if (!ctxRef) throw new Error("pi-advice: no extension context available");
    return ctxRef;
  };

  const deps: AdviceDeps = {
    loadConfig: () => loadConfig(ctx().cwd, ctx().isProjectTrusted()),
    findAdvisor: (provider, model) => ctx().modelRegistry.find(provider, model),
    hasAuth: (model: AdvisorModel) =>
      ctx().modelRegistry.hasConfiguredAuth(model),
    getAdviseeModel: () => ctx().model,
    getThinking: () => pi.getThinkingLevel(),
    setModel: (model) => pi.setModel(model),
    setThinking: (level) => pi.setThinkingLevel(level),
    sendMessage: (message, options) => pi.sendMessage(message, options),
    isIdle: () => ctx().isIdle(),
    hasPendingMessages: () => ctx().hasPendingMessages(),
    notify: (message, level) => ctx().ui.notify(message, level),
    setWorkingMessage: (message) => ctx().ui.setWorkingMessage(message),
    getSessionId: () => ctx().sessionManager.getSessionId(),
  };

  const controller = new AdviceController(deps);
  const setCtx = (next: ExtensionContext): void => {
    ctxRef = next;
  };

  pi.registerCommand("advise", {
    description:
      "Reconsider current work; -t/--tools enables investigation, -s/--stop skips continuation, trailing text sets focus",
    getArgumentCompletions: adviseCompletions,
    handler: async (args, commandContext: ExtensionCommandContext) => {
      setCtx(commandContext);
      await controller.handleAdvise(args);
    },
  });

  pi.registerCommand("advise-every", {
    description:
      "Schedule periodic reconsideration; -t/--tools enables investigation, -s/--stop skips continuation, trailing text sets focus, off disables",
    getArgumentCompletions: adviseEveryCompletions,
    handler: async (args, commandContext: ExtensionCommandContext) => {
      setCtx(commandContext);
      controller.handleAdviseEvery(args);
    },
  });

  pi.on("message_start", async (event, context) => {
    setCtx(context);
    await controller.onMessageStart(event);
  });

  pi.on("context_with_system", async (event) => {
    if (!controller.isToolFreeReviewActive()) return;
    const messages = appendToolFreeRequestPatch(
      event.messages,
      pi.getAllTools(),
    );
    if (messages) return { messages };
  });

  pi.on("tool_call", async () => {
    if (!controller.isToolFreeReviewActive()) return;
    return {
      block: true,
      reason: "Tools are unavailable during a tool-free reconsideration.",
    };
  });

  pi.on("turn_end", async (event, context) => {
    setCtx(context);
    await controller.onTurnEnd(event);
  });

  pi.on("session_start", async (event, context) => {
    setCtx(context);
    controller.onSessionStart(event);
  });

  pi.on("session_shutdown", async (event, context) => {
    setCtx(context);
    await controller.onSessionShutdown(event);
  });
}
