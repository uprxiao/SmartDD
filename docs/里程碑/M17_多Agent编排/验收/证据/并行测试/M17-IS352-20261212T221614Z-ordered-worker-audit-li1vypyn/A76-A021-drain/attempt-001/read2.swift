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
guard let running = exact() else { end("mismatch",3) }
let target=AXUIElementCreateApplication(expectedPID)
let session=CGSessionCopyCurrentDictionary() as? [String:Any]
print("locked",session?["CGSSessionScreenIsLocked"] as? Bool as Any, "console",session?[kCGSessionOnConsoleKey as String] as? Bool as Any, "trusted",AXIsProcessTrusted(), "front", running.isActive,"hidden",running.isHidden)
var a: AnyObject?
print("AX",AXUIElementCopyAttributeValue(target,kAXWindowsAttribute as CFString,&a).rawValue)
let list=CGWindowListCopyWindowInfo([.optionAll],kCGNullWindowID) as? [[String:Any]] ?? []
for row in list where (row[kCGWindowOwnerPID as String] as? Int32) == expectedPID {print("owned window",row[kCGWindowLayer as String] as Any,row[kCGWindowIsOnscreen as String] as Any,row[kCGWindowBounds as String] as Any)}
for win in (attr(target,kAXWindowsAttribute) as? [AXUIElement]) ?? [] {
 let a=tree(win)
 print("window:",attr(win,kAXRoleAttribute) ?? "-" as AnyObject, attr(win,kAXSubroleAttribute) ?? "-" as AnyObject,a.count,running.isActive)
 for item in a where a.count < 45 || attr(item,kAXRoleAttribute) as? String == "AXSheet" {
  let title=attr(item,kAXTitleAttribute) as? String ?? ""
  let v=attr(item,kAXValueAttribute) as? String ?? ""
  print(attr(item,kAXRoleAttribute) ?? "-" as AnyObject,["退出","取消"].contains(title) ? title : "",v.contains("正在运行") || v.contains("退出 WillYou") ? String(v.prefix(120)) : "")
 }
}
