const SESSION_VARS_KEY = "prompt-atlas-vars:v1";

const VARIABLE_ALIASES: Readonly<Record<string, readonly string[]>> = {
  app_or_module: ["target_module_or_app"],
  target_module_or_app: ["app_or_module"],
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readSessionVariables(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(SESSION_VARS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};
    const result: Record<string, string> = {};
    Object.entries(parsed).forEach(([key, val]) => {
      if (typeof val === "string" && val.length > 0) {
        result[key] = val;
      }
    });
    return result;
  } catch {
    return {};
  }
}

function saveSessionVariables(next: Readonly<Record<string, string>>): void {
  if (typeof window === "undefined") return;
  try {
    const entries = Object.entries(next).filter(([, val]) => val.length > 0);
    if (entries.length === 0) {
      window.sessionStorage.removeItem(SESSION_VARS_KEY);
      return;
    }
    window.sessionStorage.setItem(SESSION_VARS_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    return;
  }
}

export function writeSessionVariable(name: string, value: string): void {
  const current = readSessionVariables();
  const keysToSync = [name, ...(VARIABLE_ALIASES[name] ?? [])];
  keysToSync.forEach((key) => {
    if (value.length > 0) {
      current[key] = value;
    } else {
      delete current[key];
    }
  });
  saveSessionVariables(current);
}

export function clearSessionVariables(names: readonly string[]): void {
  const current = readSessionVariables();
  names.forEach((name) => {
    delete current[name];
    const aliases = VARIABLE_ALIASES[name] ?? [];
    aliases.forEach((alias) => {
      delete current[alias];
    });
  });
  saveSessionVariables(current);
}

export function parseAllowlistedUrlVars(
  params: URLSearchParams,
  allowedNames: readonly string[],
): Record<string, string> {
  if (allowedNames.length === 0) return {};
  const allowed = new Set(allowedNames);
  const result: Record<string, string> = {};
  params.forEach((value, key) => {
    if (!key.startsWith("v.") || value.length === 0) return;
    const varName = key.slice(2);
    if (allowed.has(varName)) {
      result[varName] = value;
    }
  });
  return result;
}

export function resolveInitialVariables(
  declaredNames: readonly string[],
  urlValues: Readonly<Record<string, string>>,
): Record<string, string> {
  const session = readSessionVariables();
  const resolved: Record<string, string> = {};
  declaredNames.forEach((name) => {
    const fromUrl = urlValues[name];
    if (typeof fromUrl === "string" && fromUrl.length > 0) {
      resolved[name] = fromUrl;
      return;
    }
    const direct = session[name];
    if (typeof direct === "string" && direct.length > 0) {
      resolved[name] = direct;
      return;
    }
    const aliases = VARIABLE_ALIASES[name] ?? [];
    const aliasHit = aliases
      .map((alias) => session[alias])
      .find((val): val is string => typeof val === "string" && val.length > 0);
    if (aliasHit) {
      resolved[name] = aliasHit;
    }
  });
  return resolved;
}
