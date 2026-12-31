import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

// Cloudflare Workers has its own DNS and sockets; the fallback below is for local machines.
export const onWorkers = globalThis.navigator?.userAgent === "Cloudflare-Workers";

const fallbackResolver = onWorkers ? null : new dns.Resolver();
fallbackResolver?.setServers(["1.1.1.1", "8.8.8.8"]);

/**
 * Resolve hostnames via OS DNS first, falling back to public resolvers when
 * local ISP/router DNS refuses queries (e.g. *.neon.tech behind JioFiber DNS).
 */
export function lookupWithDnsFallback(hostname, options, callback) {
  let opts = options;
  let cb = callback;
  if (typeof opts === "function") {
    cb = opts;
    opts = {};
  }
  dns.lookup(hostname, opts, (err, address, family) => {
    if (!err) {
      cb(null, address, family);
      return;
    }
    fallbackResolver.resolve4(hostname, (rErr, addresses) => {
      if (rErr || !addresses?.length) {
        cb(err);
        return;
      }
      if (opts?.all) {
        cb(null, addresses.map((a) => ({ address: a, family: 4 })));
      } else {
        cb(null, addresses[0], 4);
      }
    });
  });
}

export function createPgPoolConfig(connectionString, extra = {}) {
  const isLocal =
    connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
  return {
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    stream: onWorkers ? undefined : () => {
      const socket = new net.Socket();
      const origConnect = socket.connect.bind(socket);
      socket.connect = (...args) => {
        if (typeof args[0] === "number") {
          const [port, host, connectCb] = args;
          return origConnect({ port, host, lookup: lookupWithDnsFallback }, connectCb);
        }
        if (args[0] && typeof args[0] === "object") {
          return origConnect(
            { ...args[0], lookup: args[0].lookup || lookupWithDnsFallback },
            args[1]
          );
        }
        return origConnect(...args);
      };
      return socket;
    },
    ...extra,
  };
}

/**
 * Load `.env.local` and `.env` into process.env without overriding already-set vars.
 */
export function loadLocalEnv(repoRoot) {
  for (const fileName of [".env.local", ".env"]) {
    const envPath = path.join(repoRoot, fileName);
    if (!fs.existsSync(envPath)) continue;
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    }
  }
}
