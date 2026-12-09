import Foundation
import AppKit
import CoreGraphics

// Read-only check for the one pre-identified isolated acceptance process.
// No activation, accessibility request, event input, or other app data output.
guard CommandLine.arguments.count == 4,
 let pid = Int32(CommandLine.arguments[1]), pid > 0,
 let ms = Int(CommandLine.arguments[3]), ms == 0 || ms == 3000 else { exit(64) }
let expected = URL(fileURLWithPath: CommandLine.arguments[2]).standardizedFileURL.path
let requiredExe = expected + "/Contents/MacOS/WillYou"
let iso = ISO8601DateFormatter(); iso.formatOptions = [.withInternetDateTime,.withFractionalSeconds]
func now() -> String { iso.string(from: Date()) }
func state() -> [String: Any] {
 let own = NSRunningApplication(processIdentifier: pid)
 let bundle = own?.bundleURL?.standardizedFileURL.path ?? ""
 let exe = own?.executableURL?.standardizedFileURL.path ?? ""
 let exact = (bundle == expected && exe == requiredExe && own?.isTerminated == false)
 let front = NSWorkspace.shared.frontmostApplication?.processIdentifier == pid
 let ownWindows = (CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? [])
   .filter { ($0[kCGWindowOwnerPID as String] as? Int32) == pid && ($0[kCGWindowLayer as String] as? Int) == 0 }
 let summary = ownWindows.map { row -> [String: Any] in
   let title = row[kCGWindowName as String] as? String ?? ""
   let num = row[kCGWindowNumber as String] as? Int ?? -1
   return ["id":num,"title":title,"bounds":row[kCGWindowBounds as String] ?? [:]]
 }
 return ["at":now(),"exact":exact,"frontmost":front,"active":own?.isActive ?? false,"windowCount":ownWindows.count,"windows":summary]
}
let start = Date()
var observations = [[String:Any]]()
var passed = false
while true {
 let s = state(); observations.append(s)
 if s["exact"] as? Bool != true || s["frontmost"] as? Bool != true || s["active"] as? Bool != true || (s["windowCount"] as? Int ?? 0) == 0 { break }
 if ms == 0 || Date().timeIntervalSince(start)*1000 >= Double(ms) { passed = true;break }
 Thread.sleep(forTimeInterval:0.15)
}
do {
 let data=try JSONSerialization.data(withJSONObject:["pid":pid,"expectedBundle":expected,"requiredStableMs":ms,"passed":passed,"observations":observations],options:[.prettyPrinted,.sortedKeys])
 FileHandle.standardOutput.write(data)
} catch { exit(65) }
exit(passed ? 0 : 5)
