/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testMatch: ["<rootDir>/__tests__/**/*.test.{ts,tsx}", "<rootDir>/src/**/*.test.{ts,tsx}"],
  modulePaths: ["<rootDir>/node_modules"], // so shared ../src files resolve packages from here, never from the root
  moduleNameMapper: {
    "^react-native-mmkv$": "<rootDir>/src/testing/mmkv.ts",
    ...Object.fromEntries(Object.entries(require("./shims.json")).map(([name, file]) => [`^${name}$`, `<rootDir>/${file}`])),
    "^@/(.*)$": "<rootDir>/../src/$1",
    "^~/(.*)$": "<rootDir>/src/$1",
  },
};
