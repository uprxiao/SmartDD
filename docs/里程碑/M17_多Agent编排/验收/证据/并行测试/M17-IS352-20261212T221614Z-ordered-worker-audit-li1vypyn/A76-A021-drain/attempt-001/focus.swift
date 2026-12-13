import AppKit
import ApplicationServices
import Foundation

let args = CommandLine.arguments
let expectedPID: pid_t = 14357
let expectedBundle = "/private/tmp/willyou-ordered-base-build.4czt_dhr/package/mac-arm64/WillYou.app"
let output = "/private/tmp/willyou-ordered-worker-audit.li1vypyn/confirmed-quit.json"
let perform = args.dropFirst().elementsEqual(["--confirm"])
var facts: [String: Any] = ["pid": Int(expectedPID), "confirmRequested": perform]
func end(_ state: String, _ code: Int32) -> Never {
    facts["state"] = state
    facts["at"] = ISO8601DateFormatter().string(from: Date())
    let body = try! JSONSerialization.data(withJSONObject: facts, options: [.prettyPrinted, .sortedKeys])
    print(String(decoding: body, as: UTF8.self))
    if perform { try! body.write(to: URL(fileURLWithPath: output), options: [.withoutOverwriting]) }
    exit(code)
}
func physical(_ url: URL?) -> String? {
    guard let url = url, let c = realpath(url.path, nil) else {return nil}
    defer { free(c) }
    return String(cString: c)
}
func exact() -> NSRunningApplication? {
    guard let running = NSRunningApplication(processIdentifier: expectedPID), !running.isTerminated,
          physical(running.bundleURL) == expectedBundle,
          physical(running.executableURL) == expectedBundle + "/Contents/MacOS/WillYou" else { return nil }
    return running
}
func attr(_ element: AXUIElement, _ key: String) -> AnyObject? {
    var result: AnyObject?
    guard AXUIElementCopyAttributeValue(element, key as CFString, &result) == .success else { return nil }
    return result
}
func tree(_ root: AXUIElement) -> [AXUIElement] {
    var tree = [root]
    var next = 0
    while next < tree.count && tree.count < 60 {
        tree.append(contentsOf: (attr(tree[next], kAXChildrenAttribute) as? [AXUIElement] ?? []).prefix(60 - tree.count))
        next += 1
    }
    return tree
}
func quitTarget() -> (AXUIElement, AXUIElement)? {
    let app = AXUIElementCreateApplication(expectedPID)
    let windows = (attr(app, kAXWindowsAttribute) as? [AXUIElement]) ?? []
    let matches = windows.compactMap { window -> (AXUIElement, AXUIElement)? in
        guard attr(window, kAXSubroleAttribute) as? String == "AXDialog" else { return nil }
        let nodes = tree(window)
        let values = nodes.compactMap { attr($0, kAXValueAttribute) as? String }
        guard values.contains("有 1 个 Agent 任务正在运行"),
              values.contains("退出 WillYou 会结束这些运行。重新打开后可在侧栏中查看任务和历史。") else { return nil }
        let buttons = nodes.filter { attr($0, kAXRoleAttribute) as? String == "AXButton" }
        guard buttons.count == 2, let quit = buttons.first(where: { attr($0, kAXTitleAttribute) as? String == "退出" }),
              buttons.contains(where: { attr($0, kAXTitleAttribute) as? String == "取消" }),
              attr(quit, kAXEnabledAttribute) as? Bool == true else { return nil }
        return (window, quit)
    }
    return matches.count == 1 ? matches[0] : nil
}

guard let running = exact() else { end("not-original-isolated-app", 3) }
guard AXIsProcessTrusted() else { end("accessibility-unavailable", 4) }
guard let session = CGSessionCopyCurrentDictionary() as? [String:Any], session["CGSSessionScreenIsLocked"] as? Bool != true, session[kCGSessionOnConsoleKey as String] as? Bool == true else { end("desktop-unavailable",7) }
if args.dropFirst().elementsEqual(["--check"]) {end("exact-isolated-app-available",0)}
if args.dropFirst().elementsEqual(["--locate"]) {
    let list=CGWindowListCopyWindowInfo([.optionAll],kCGNullWindowID) as? [[String:Any]] ?? []
    let windows=list.filter {($0[kCGWindowOwnerPID as String] as? Int32) == expectedPID && ($0[kCGWindowLayer as String] as? Int)==0}
    let bounds=windows.compactMap {$0[kCGWindowBounds as String] as? [String:Int]}
    guard windows.count==2, bounds.count==2, bounds.contains(where:{$0["Width"]==1400 && $0["Height"]==900}),bounds.contains(where:{$0["Width"]==260 && $0["Height"]==218}) else {end("window-set-changed",11)}
    guard running.activate(options: []) else {end("cannot-focus-native-dialog",8)}
    let until=ProcessInfo.processInfo.systemUptime+4
    while ProcessInfo.processInfo.systemUptime < until {
        guard exact() != nil else {end("target-gone",10)}
        if NSWorkspace.shared.frontmostApplication?.processIdentifier==expectedPID && quitTarget() != nil {end("found-owned-quit-dialog",0)}
        usleep(100000)
    }
    end("dialog-not-verified",9)
}
guard let (window, quit) = quitTarget() else { end("exact-quit-dialog-missing", 5) }
facts["originalQuitDialogMatched"] = true
guard perform else { end("observed-only", 0) }
if NSWorkspace.shared.frontmostApplication?.processIdentifier != expectedPID {
    guard running.activate(options: []) else { end("could-not-activate-owned-dialog", 5) }
}
let initialDeadline = ProcessInfo.processInfo.systemUptime + 3
while NSWorkspace.shared.frontmostApplication?.processIdentifier != expectedPID {
    guard exact() != nil, ProcessInfo.processInfo.systemUptime < initialDeadline else { end("owned-dialog-never-frontmost", 5) }
    usleep(100_000)
}
let stableSince = ProcessInfo.processInfo.systemUptime
func exactStableTarget() -> Bool {
    guard exact() != nil, NSWorkspace.shared.frontmostApplication?.processIdentifier == expectedPID,
          let (observedWindow, observedQuit) = quitTarget(), CFEqual(window, observedWindow), CFEqual(quit, observedQuit) else { return false }
    let app = AXUIElementCreateApplication(expectedPID)
    guard let focused = attr(app, kAXFocusedWindowAttribute), CFEqual(focused, window) else { return false }
    return true
}
repeat {
    guard exactStableTarget() else { end("initial-focus-lost", 5) }
    usleep(100_000)
} while ProcessInfo.processInfo.systemUptime - stableSince < 3
guard exactStableTarget() else { end("focus-changed-before-confirmation", 5) }
facts["stableSeconds"] = ProcessInfo.processInfo.systemUptime - stableSince
let result = AXUIElementPerformAction(quit, kAXPressAction as CFString)
facts["confirmationResult"] = Int(result.rawValue)
end(result == .success ? "confirmed-original-normal-quit" : "normal-quit-button-press-rejected", result == .success ? 0 : 6)
