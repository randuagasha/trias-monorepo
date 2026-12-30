import { createHash } from "node:crypto";

const externalEfforts = ["low", "medium", "high", "xhigh"] as const;
export const reasoningEfforts = ["none", "minimal", ...externalEfforts, "max"] as const;
export type ReasoningEffort = (typeof reasoningEfforts)[number];

const externalPresets = [
  { key: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", cliId: "deepseek/deepseek-v4.1-flash" },
  { key: "glm-5.3-flash", label: "GLM-5.3 Flash", cliId: "z-ai/glm-5.3-flash" },
  { key: "glm-5.3", label: "GLM-5.3", cliId: "zai-org/GLM-5.3" },
  { key: "kimi-k2.7-code", label: "Kimi K2.7 Code", cliId: "moonshotai/Kimi-K2.7-Code" },
  { key: "qwen-3.8-flash", label: "Qwen 3.8 Flash", cliId: "Qwen/Qwen3.8-Flash" },
  { key: "qwen-4-max", label: "Qwen 4 Max", cliId: "Qwen/Qwen4-Max" },
  { key: "minimax-m4", label: "MiniMax M4", cliId: "minimax/minimax-m4" },
] as const;

const apiPresets = [
  ...externalPresets,
  { key: "kimi-k3.2-flash", label: "Kimi K3.2 Flash" },
  { key: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { key: "kimi-k3.1-pro", label: "Kimi K3.1 Pro" },
] as const;

function findApiPreset(id?: string) {
  const name = id?.split("/").pop()?.toLowerCase();
  if (!name) return undefined;
  return apiPresets.find(preset => preset.key === name ||
    ("cliId" in preset && name === preset.cliId.split("/").pop()?.toLowerCase()));
}

type ModelPreset = (typeof externalPresets)[number];
export type InvestigationSelection = { model: string; effort?: ReasoningEffort };

function isReasoningEffort(value: unknown): value is ReasoningEffort {
  return reasoningEfforts.some((effort) => effort === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function configuredModels(raw?: string): Record<string, unknown> {
  if (!raw?.trim()) return {};
  try {
    const data: unknown = JSON.parse(raw);
    return isRecord(data) ? data : {};
  } catch {
    return {};
  }
}

type ApiModel = { key: string; label: string; id: string; efforts: ReasoningEffort[] };

export function parseRouterModels(data: unknown): ApiModel[] {
  if (!Array.isArray(data)) return [];
  const models = new Map<string, ApiModel>();
  for (const row of data) {
    if (!isRecord(row) || typeof row.id !== "string") continue;
    const id = row.id.trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,199}$/.test(id)) continue;
    const caps = isRecord(row.capabilities) ? row.capabilities : {};
    const levels = Array.isArray(row.thinking_levels) ? row.thinking_levels : [];
    const efforts = caps.thinkingEffortSupported === false || caps.reasoning === false
      ? []
      : reasoningEfforts.filter(level => levels.includes(level) &&
          (level !== "none" || caps.thinkingCanDisable !== false));
    const key = createHash("sha256").update(id).digest("hex").slice(0, 24);
    const name = id.split("/").pop() || id;
    const preset = findApiPreset(id);
    const label = (preset?.label ?? name.replaceAll("-", " ")) + " · " + id.split("/")[0];
    models.set(id, { id, key, label, efforts });
  }
  return [...models.values()];
}

let cache: { expires: number; models: Promise<ApiModel[]> } | undefined;

async function fetchCatalog(): Promise<ApiModel[]> {
  const base = process.env.AI_BASE_URL?.trim().replace(/\/+$/, "");
  const token = process.env.AI_API_KEY?.trim();
  if (!base || !token) throw new Error("Koneksi model belum diatur.");
  const response = await fetch(base + "/models", {
    headers: { Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Katalog model tidak tersedia.");
  const payload: unknown = await response.json();
  const models = parseRouterModels(isRecord(payload) ? payload.data : null);
  if (!models.length) throw new Error("Katalog model kosong.");
  return models;
}

export function loadInvestigationModels() {
  const raw = process.env.AI_INVESTIGATION_MODELS;
  if (raw?.trim() !== "router") return automaticModels(raw);
  if (!cache || Date.now() >= cache.expires) {
    cache = { expires: Date.now() + 300_000, models: fetchCatalog().catch(error => {
      cache = undefined;
      throw error;
    }) };
  }
  return cache.models;
}

function automaticModels(raw: string | ApiModel[] | undefined): ApiModel[] {
  if (Array.isArray(raw)) return raw;
  const settings = configuredModels(raw);
  return apiPresets.flatMap(({ key, label }) => {
    const entry = settings[key];
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim()) return [];
    const efforts = Array.isArray(entry.reasoningEfforts) ? entry.reasoningEfforts : [];
    return [{ key, label, id: entry.id.trim(), efforts: reasoningEfforts.filter((effort) => efforts.includes(effort)) }];
  });
}

export function investigationOptions(
  raw: string | ApiModel[] | undefined = process.env.AI_INVESTIGATION_MODELS,
  defaultId = process.env.AI_MODEL?.trim(),
) {
  const models = automaticModels(raw);
  const configured = models.find(({ id }) => id === defaultId);
  const known = findApiPreset(defaultId);
  return {
    defaultLabel: configured?.label ?? known?.label ?? "Model utama",
    defaultKey: configured?.key ?? null,
    automatic: models.map(({ key, label, efforts }) => ({ key, label, efforts })),
    external: externalPresets.map(({ key, label }) => ({ key, label, efforts: externalEfforts })),
  };
}

export function getExternalModel(key?: string): ModelPreset | undefined {
  return externalPresets.find((model) => model.key === key);
}

export function resolveInvestigationSelection(
  mode: "automatic" | "external",
  key: string | undefined,
  effort: string | undefined,
  raw: string | ApiModel[] | undefined = process.env.AI_INVESTIGATION_MODELS,
): { ok: true; selection?: InvestigationSelection } | { ok: false; error: string } {
  if (!key && !effort) return { ok: true };
  if (effort !== undefined && !isReasoningEffort(effort)) {
    return { ok: false, error: "Level reasoning tidak valid." };
  }

  if (mode === "external") {
    const preset = getExternalModel(key);
    if (!preset || (effort && !externalEfforts.some(level => level === effort))) return { ok: false, error: "Pilih model dan reasoning Command Code yang tersedia." };
    return { ok: true, selection: { model: preset.key, effort } };
  }

  const preset = automaticModels(raw).find((model) => model.key === key);
  if (!preset) return { ok: false, error: "Model otomatis ini belum dikonfigurasi." };
  if (effort && !preset.efforts.includes(effort)) {
    return { ok: false, error: "Level reasoning ini belum didukung untuk model tersebut." };
  }
  return { ok: true, selection: { model: preset.id, effort } };
}
