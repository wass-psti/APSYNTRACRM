// Adapted from wass-psti/Project-Leads-Pre-Design-Engineering@0bddf9e00b3038f471d5ad5f09d8a466973957fb apps/api/src/modules/engineering/photo-scanner.ts (blob 3109515fa69594c192734be92ed56e5d23946476).
// Framework imports/decorators only removed; processing behavior retained.
import { createConnection } from "node:net";
import { BadRequestException, ServiceUnavailableException } from "./errors.mjs";

export class PhotoScanner {
  // ClamD INSTREAM scans the actual bytes before they enter storage.
  async scan(bytes: Buffer): Promise<void> {
    const host = process.env.CLAMD_HOST;
    const port = Number(process.env.CLAMD_PORT || "3310");
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new ServiceUnavailableException("Photo scanning is not configured.");
    const result = await new Promise<string>((resolve, reject) => {
      const socket = createConnection({ host, port });
      let response = "";
      const finish = (error?: Error) => {
        clearTimeout(timer);
        socket.destroy();
        if (error) reject(error);
        else resolve(response.replace(/\0/g, "").trim());
      };
      const timer = setTimeout(() => finish(new Error("Scanner timeout")), 15000);
      socket.once("error", finish);
      socket.once("close", () => { if (!response.includes("\0")) finish(new Error("Incomplete scan response")); });
      socket.on("data", (data: Buffer) => {
        response += data.toString("utf8");
        if (response.length > 4096) finish(new Error("Invalid scan response"));
        else if (response.includes("\0")) finish();
      });
      socket.once("connect", () => {
        const length = Buffer.alloc(4);
        length.writeUInt32BE(bytes.length);
        socket.write(Buffer.concat([Buffer.from("zINSTREAM\0"), length, bytes, Buffer.alloc(4)]));
      });
    }).catch(() => { throw new ServiceUnavailableException("Photo scanning could not be completed. Try again later."); });
    if (result.endsWith(" FOUND")) throw new BadRequestException("Photo rejected by malware scanning.");
    if (result !== "stream: OK") throw new ServiceUnavailableException("Photo scanning did not return a clean result.");
  }
}
