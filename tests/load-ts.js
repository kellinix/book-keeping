const fs = require("fs"),
  path = require("path"),
  ts = require("typescript");
module.exports = function load(relative, mocks = {}) {
  const filename = path.resolve(__dirname, "..", relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const m = { exports: {} };
  const resolve = (name) =>
    Object.prototype.hasOwnProperty.call(mocks, name)
      ? mocks[name]
      : name.startsWith(".")
      ? module.exports(
          path.relative(
            path.resolve(__dirname, ".."),
            path.resolve(path.dirname(filename), name + ".ts")
          ),
          mocks
        )
      : require(name);
  new Function("exports", "require", "module", compiled)(m.exports, resolve, m);
  return m.exports;
};
