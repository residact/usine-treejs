import { createAgentKit as create } from "meta-factory/agent-kit";
import { assetAgents, type AgentSpec } from "asset-factory/agents";
import type { AgentKit as Base } from "meta-factory/agents";
import type { ToolRegistration } from "@earendil-works/pi-durable";
import type { Manifest } from "./manifest.ts";
import type { ToolHost } from "./tools.ts";
import type { ConceptionHost } from "./conception.ts";
import { threeTools } from "./toolpacks/three.ts";
export type { AgentSpec };
export interface AgentKit extends Base {
  toolsFor(role: string, spec?: AgentSpec): ToolRegistration[];
  instructions(role: string, spec?: AgentSpec): string;
}
export async function createAgentKit(m: Manifest, host: ToolHost, chost: ConceptionHost, atelierEnabled = true): Promise<AgentKit> {
  const assets = atelierEnabled ? assetAgents(m, host) : {};
  const three = m.toolpacks.three ? threeTools(m, { supportsVideo: cid => host.conversationSupportsVideo?.(cid) ?? false }) : undefined;
  return create(m, host, chost, {
    ...assets,
    apiSize: three?.api.size,
    tools: [...(assets.tools ?? []), ...(three?.tools ?? [])] as unknown as ToolRegistration[],
    ticketTools: [...(assets.ticketTools ?? []), "three_test", "three_video"],
    captureTools: ["three_video"],
    searchDirs: ["game/tests", "game/src"],
  });
}
