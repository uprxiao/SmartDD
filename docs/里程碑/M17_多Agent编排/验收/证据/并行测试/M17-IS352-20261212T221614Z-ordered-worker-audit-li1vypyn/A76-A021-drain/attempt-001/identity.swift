import AppKit
import ApplicationServices
let pid: pid_t=14357
if let a=NSRunningApplication(processIdentifier:pid){
  print(a.processIdentifier,a.isTerminated,a.bundleURL?.resolvingSymlinksInPath().path ?? "no bundle",a.executableURL?.resolvingSymlinksInPath().path ?? "no exe")
} else { print("not registered") }
let session=CGSessionCopyCurrentDictionary() as? [String:Any]
print(session?["CGSSessionScreenIsLocked"] as? Bool ?? false, session?["kCGSessionOnConsoleKey"] as? Bool ?? false,AXIsProcessTrusted())
