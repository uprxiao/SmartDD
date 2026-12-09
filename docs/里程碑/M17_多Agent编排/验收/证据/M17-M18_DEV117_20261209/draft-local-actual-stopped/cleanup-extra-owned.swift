import AppKit
import Darwin
let target: pid_t = 6542
let bundle = "/private/tmp/willyou-bot-development.g3HVpS/DEV116-release/mac-arm64/WillYou.app"
let path = bundle + "/Contents/MacOS/WillYou"
guard let app = NSRunningApplication(processIdentifier: target), app.processIdentifier == target,
      app.bundleURL?.resolvingSymlinksInPath().path == bundle, app.executableURL?.resolvingSymlinksInPath().path == path else { print("exact extra process no longer available; no action"); exit(2) }
let accepted = app.terminate()
print("exact extra test bundle graceful terminate requested: \(accepted)")
exit(accepted ? 0 : 3)
