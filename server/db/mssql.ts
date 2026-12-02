// Microsoft SQL Server driver (package `mssql`).
//   DB_AUTH=windows → Windows Authentication through ODBC (`msnodesqlv8`), same as clicking Connect in SSMS.
//   DB_AUTH=sql     → SQL Server login (user + password) through `tedious` (needs TCP/IP enabled).
import type { Row, SqlDriver, SqlParam } from "./driver.ts";

export interface MssqlConfig {
  server: string; // exactly what you type in SSMS "Server name", e.g. localhost, localhost\SQLEXPRESS, .\SQLEXPRESS
  database: string;
  auth: "windows" | "sql";
  user?: string;
  password?: string;
  odbcDriver: string; // e.g. "ODBC Driver 17 for SQL Server"
  trustServerCertificate: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MssqlModule = any;

async function loadModule(auth: MssqlConfig["auth"]): Promise<MssqlModule> {
  if (auth === "windows") {
    try {
      const m = await import("mssql/msnodesqlv8.js");
      return m.default ?? m;
    } catch (e) {
      throw new Error(
        "Windows Authentication needs the optional 'msnodesqlv8' package (Windows only). " +
          "Run `npm install msnodesqlv8` or switch to DB_AUTH=sql. Original error: " + (e as Error).message,
      );
    }
  }
  const m = await import("mssql");
  return m.default ?? m;
}

function splitServer(server: string): { host: string; instance?: string; port?: number } {
  const [hostPart, port] = server.split(",");
  const [host, instance] = hostPart.split("\\");
  return { host: host === "." || host === "(local)" ? "localhost" : host, instance, port: port ? Number(port) : undefined };
}

export function windowsConnectionString(cfg: MssqlConfig, database = cfg.database): string {
  const esc = (v: string) => (/[;{}]/.test(v) ? `{${v.replace(/}/g, "}}")}}` : v);
  return [
    `Driver={${cfg.odbcDriver}}`,
    `Server=${esc(cfg.server)}`,
    `Database=${esc(database)}`,
    "Trusted_Connection=Yes",
    cfg.trustServerCertificate ? "TrustServerCertificate=Yes" : "",
  ]
    .filter(Boolean)
    .join(";") + ";";
}

export class MssqlDriver implements SqlDriver {
  readonly dialect = "mssql" as const;
  private constructor(private sql: MssqlModule, private pool: MssqlModule) {}

  static async connect(cfg: MssqlConfig, database = cfg.database): Promise<MssqlDriver> {
    const sql = await loadModule(cfg.auth);
    let config: Record<string, unknown>;
    if (cfg.auth === "windows") {
      config = { connectionString: windowsConnectionString(cfg, database), options: { useUTC: true } };
    } else {
      const { host, instance, port } = splitServer(cfg.server);
      config = {
        server: host,
        port,
        database,
        user: cfg.user,
        password: cfg.password,
        options: { instanceName: instance, trustServerCertificate: cfg.trustServerCertificate, encrypt: true, useUTC: true },
        pool: { max: 10 },
      };
    }
    const pool = new sql.ConnectionPool(config);
    await pool.connect();
    return new MssqlDriver(sql, pool);
  }

  private typed(p: SqlParam): [unknown, unknown] {
    const s = this.sql;
    const v = p.value === undefined ? null : p.value;
    switch (p.type) {
      case "id": return [s.NVarChar(36), v];
      case "string": return [s.NVarChar(450), v];
      case "text":
      case "json": return [s.NVarChar(s.MAX), v === null || typeof v === "string" ? v : JSON.stringify(v)];
      case "int": return [s.Int, v === null ? null : Number(v)];
      case "bool": return [s.Bit, v === null ? null : !!v];
      case "datetime": return [s.DateTime2(3), v === null || v === "" ? null : new Date(v as string)];
      default:
        if (typeof v === "number") return [Number.isInteger(v) ? s.Int : s.Float, v];
        if (typeof v === "boolean") return [s.Bit, v];
        if (v instanceof Date) return [s.DateTime2(3), v];
        return [s.NVarChar(s.MAX), v];
    }
  }

  async query<T extends Row = Row>(text: string, params: SqlParam[] = []): Promise<T[]> {
    const req = this.pool.request();
    params.forEach((p, i) => {
      const [type, value] = this.typed(p);
      req.input(`p${i}`, type, value);
    });
    const res = await req.query(text);
    return (res.recordset ?? []) as T[];
  }

  async execScript(script: string) {
    // Split on lines containing only GO (the SSMS batch separator).
    const batches = script.split(/^\s*GO\s*$/gim).map((b) => b.trim()).filter(Boolean);
    for (const b of batches) await this.pool.request().batch(b);
  }

  async close() {
    await this.pool.close();
  }
}
