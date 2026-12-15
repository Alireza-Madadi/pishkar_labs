import { request } from "node:http";

export type Designer = (subject: string) => Promise<{ atlas: unknown; model: string; reference?: string }>;
export function atlasClient(socketPath: string): Designer {
  return (subject) => new Promise((resolve, reject) => {
    const req = request({ socketPath, path: "/atlas", method: "POST", signal: AbortSignal.timeout(100000),
      headers: { "content-type": "application/json" } }, (response) => {
      let data = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        data += chunk;
        if (data.length > 50000) response.destroy(Error("Oversized response"));
      });
      response.on("error", reject);
      response.on("end", () => {
        if (response.statusCode !== 200) return reject(Error("Designer unavailable"));
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on("error", reject);
    req.end(JSON.stringify({ subject }));
  });
}
