const fs = require("node:fs");
require("node:http")
  .createServer((req, res) => {
    const path = req.url.split("?")[0];
    const file = path === "/" ? "/index.html" : path;
    if (
      !/^\/(car\.glb|asphalt\.jpg|index\.html|assets\/[\w.-]+\.js)$/.test(
        file,
      ) ||
      !fs.existsSync("dist" + file)
    ) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      file.endsWith("glb")
        ? "model/gltf-binary"
        : file.endsWith("jpg")
          ? "image/jpeg"
          : file.endsWith("js")
            ? "text/javascript"
            : "text/html; charset=utf-8",
    );
    res.setHeader("Cache-Control", "no-cache");
    fs.createReadStream("dist" + file).pipe(res);
  })
  .listen(4173, "0.0.0.0");
