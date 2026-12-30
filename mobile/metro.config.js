const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const sharedSrc = path.resolve(projectRoot, "../src");

const config = getDefaultConfig(projectRoot);

// Shared code lives in ../src (the Next app). It is NOT an npm workspace: the root node_modules ships React 19.1 for
// Next, so every package must resolve from mobile/node_modules only.
config.watchFolders = [...(config.watchFolders ?? []), sharedSrc];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];
config.resolver.disableHierarchicalLookup = true;

// The web's data loaders run on the phone with the phone's own Supabase client: these server modules are swapped.
const shims = Object.fromEntries(Object.entries(require("./shims.json")).map(([name, file]) => [name, path.resolve(projectRoot, file)]));
const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, name, platform) => {
  if (Object.hasOwn(shims, name)) return { type: "sourceFile", filePath: shims[name] };
  return (resolveRequest ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
