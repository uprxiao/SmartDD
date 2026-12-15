// Adapted from ../yoda/electron-builder.config.ts (Apache-2.0); see NOTICE.
const signed = process.env.SMARTDD_SIGN === '1';

module.exports = {
  appId: 'com.smartdd.desktop',
  productName: 'WillYou',
  directories: { output: 'release' },
  artifactName: 'WillYou-${version}-${os}-${arch}.${ext}',
  files: ['out/**', '!out/native/**', '!out/plugins/**', '!out/agent-browser/**', '!out/agent-browser-build/**', '!out/capability-bundles/**', '!out/capability-bundles-compatibility-v1/**', 'NOTICE', 'licenses/**'],
  asarUnpack: ['node_modules/better-sqlite3/**', 'node_modules/node-pty/**', '**/*.node'],
  // Rebuild these two modules explicitly, using the target Electron ABI.
  npmRebuild: false,
  forceCodeSigning: signed,
  publish: null,
  afterPack: require('./scripts/release/mac-bundle-metadata.cjs'),
  mac: {
    icon: 'build/icons/icon.icns',
    extraResources: [
    { from: 'resources/application-upstreams', to: 'application-upstreams' },
      { from: 'out/native/smartdd-voice', to: 'native/smartdd-voice' },
      { from: 'out/native/willyou-files', to: 'native/willyou-files' },
      { from: 'out/native/willyou-foxmail', to: 'native/willyou-foxmail' },
      { from: 'out/native/willyou-process-identity', to: 'native/willyou-process-identity' },
      { from: 'out/native/willyou-writer-supervisor', to: 'native/willyou-writer-supervisor' },
      { from: 'out/native/willyou-app', to: 'native/willyou-app' },
      { from: 'out/agent-browser', to: 'agent-browser', filter: ['SOURCE.json', 'LICENSE', '${arch}/agent-browser'] },
      { from: 'resources/browser-runner', to: 'browser-runner', filter: ['worker.mjs'] },
      { from: 'out/capability-bundles', to: 'capability-bundles' },
      { from: 'out/plugins', to: 'plugins' },
      { from: 'out/native/tex', to: 'native/tex' },
      { from: 'out/native/office', to: 'native/office' },
      { from: 'out/native/libreoffice', to: 'native/libreoffice' },
      { from: 'out/native/software-node', to: 'native/software-node', filter: ['${arch}/node', '${arch}/LICENSE'] },
    ],
    binaries: ['Contents/Resources/native/smartdd-voice', 'Contents/Resources/native/willyou-files', 'Contents/Resources/native/willyou-foxmail', 'Contents/Resources/native/willyou-process-identity', 'Contents/Resources/native/willyou-writer-supervisor', 'Contents/Resources/native/willyou-app', 'Contents/Resources/native/tex/tectonic', 'Contents/Resources/native/office/jre/bin/java'],
    // Preserve the complete vendor-signed LibreOffice bundle, including its
    // nested launch constraints. The enclosing WillYou signature still seals
    // this resource, and runtime verification checks both seals and file hashes.
    // Preserve the verified source-built helper's existing ad-hoc signature and byte hash.
    // The enclosing application signature seals its binary and SOURCE metadata.
    signIgnore: ['[/\\\\]agent-browser[/\\\\](arm64|x64)[/\\\\]agent-browser$', '[/\\\\]native[/\\\\]libreoffice[/\\\\]LibreOffice\\.app(?:[/\\\\]|$)',
      '[/\\\\]native[/\\\\]software-node[/\\\\](arm64|x64)[/\\\\]node$'],
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    category: 'public.app-category.developer-tools',
    hardenedRuntime: true,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    notarize: signed,
    // Preview has no Developer ID/notarization. Still seal the bundle with an
    // ad-hoc identity so macOS attributes the native key bridge to SmartDD,
    // rather than Electron's unbound linker signature / executable path.
    ...(signed ? {} : { identity: '-', timestamp: 'none' }),
  },
  win: { icon: 'build/icons/icon.ico', target: [{ target: 'nsis', arch: ['x64'] }, { target: 'msi', arch: ['x64'] }] },
  msi: { oneClick: false, perMachine: false },
  nsis: { oneClick: false, perMachine: false, allowToChangeInstallationDirectory: true },
  linux: {
    icon: 'build/icons/png',
    category: 'Development',
    executableName: 'willyou',
    maintainer: 'WillYou contributors',
    target: [
      { target: 'AppImage', arch: ['x64'] },
      { target: 'deb', arch: ['x64'] },
      { target: 'rpm', arch: ['x64'] },
    ],
  },
};
