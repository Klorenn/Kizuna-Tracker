const { withMainActivity } = require("expo/config-plugins");

const METHOD = `
  // A link that reopens the app after Android dropped it from memory arrives before JavaScript runs: kept as the
  // activity's intent, so Linking.getInitialURL() finds it instead of the old launch.
  override fun onNewIntent(intent: android.content.Intent) {
    setIntent(intent)
    super.onNewIntent(intent)
  }
`;

// Coming back from recents, the link that first opened the app is old news: it must not win over a newer one.
const RESTORED = `if (savedInstanceState != null) setIntent(android.content.Intent(android.content.Intent.ACTION_MAIN))
    super.onCreate(null)`;

module.exports = (config) =>
  withMainActivity(config, (c) => {
    if (c.modResults.contents.includes("fun onNewIntent")) return c;
    const head = /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/;
    if (!head.test(c.modResults.contents) || !c.modResults.contents.includes("super.onCreate(null)")) throw new Error("with-latest-intent: MainActivity changed shape");
    c.modResults.contents = c.modResults.contents.replace(head, (m) => m + METHOD).replace("super.onCreate(null)", RESTORED);
    return c;
  });
