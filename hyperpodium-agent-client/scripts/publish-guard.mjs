// Publication guard: `npm publish` runs this first (prepublishOnly). A release needs the maintainers' explicit approval
// of the exact package, version and file list; whoever publishes after that approval sets HYPERPODIUM_PUBLISH_OK=1 for
// that one command. Anything else stops here, before a byte leaves the machine.
if (process.env.HYPERPODIUM_PUBLISH_OK !== "1") {
  process.stderr.write("Refused: publishing this package needs the maintainers' explicit approval. Set HYPERPODIUM_PUBLISH_OK=1 only for an approved release.\n");
  process.exit(1);
}
