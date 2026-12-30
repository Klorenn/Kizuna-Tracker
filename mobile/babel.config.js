// The web's data loaders say `import "server-only"`. Expo's preset refuses it in app code before Metro can swap the
// module (shims.json), so it goes away first: here those loaders run on the phone, with the phone's own session.
const dropServerOnly = () => ({
  visitor: {
    Program: {
      enter(program) {
        for (const p of program.get("body")) if (p.isImportDeclaration() && p.node.source.value === "server-only") p.remove();
      },
    },
  },
});

module.exports = (api) => {
  api.cache(true);
  return { presets: [require.resolve("babel-preset-expo", { paths: [require.resolve("expo/package.json")] })], plugins: [dropServerOnly] };
};
