type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const REDACTED_KEYS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "apikey",
  "api_key",
  "privatekey",
  "private_key",
  "database_url",
  "connectionstring",
  "uri",
];

function shouldRedactKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return REDACTED_KEYS.some((sensitive) => normalized.includes(sensitive));
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5) return "[Truncated]";
  if (value === null || value === undefined) return value;

  if (typeof value === "string") {
    if (value.startsWith("postgres://") || value.startsWith("postgresql://")) {
      return "[REDACTED_POSTGRES_URL]";
    }
    if (value.startsWith("mongodb://") || value.startsWith("mongodb+srv://")) {
      return "[REDACTED_LEGACY_URI]";
    }
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      output[key] = shouldRedactKey(key) ? "[REDACTED]" : redactSensitiveData(val, depth + 1);
    }
    return output;
  }

  return value;
}

function getConfiguredLevel(): LogLevel {
  const raw = process.env.LOG_LEVEL;
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  return "info";
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[getConfiguredLevel()]) {
    return;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...(context ? { context: redactSensitiveData(context) } : {}),
  };

  const serialized = JSON.stringify(entry);

  if (level === "error") {
    console.error(serialized);
  } else if (level === "warn") {
    console.warn(serialized);
  } else {
    process.stdout.write(`${serialized}\n`);
  }
}

export const logger = {
  debug: (message: string, context?: Record<string, unknown>) => emit("debug", message, context),
  info: (message: string, context?: Record<string, unknown>) => emit("info", message, context),
  warn: (message: string, context?: Record<string, unknown>) => emit("warn", message, context),
  error: (message: string, context?: Record<string, unknown>) => emit("error", message, context),
};
