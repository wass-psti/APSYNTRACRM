import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  const file = path === "/" ? "index.html" : path.slice(1);
  try {
    if (!/^(index\.html|assets\/[\w.-]+\.(js|css))$/.test(file)) throw Error();
    const bytes = await readFile(new URL("./build/" + file, import.meta.url));
    res.setHeader(
      "Content-Type",
      file.endsWith("js")
        ? "text/javascript"
        : file.endsWith("css")
          ? "text/css"
          : "text/html",
    );
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4327, "127.0.0.1", () => console.log("Open http://127.0.0.1:4327/"));
