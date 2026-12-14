// The Mac half of backfill-first-frames.mjs: cuts a clip's frame at a moment the way the iPhone app does (the same Apple
// code: AVAssetImageGenerator, exact, turned upright), saves it at the size a cover is sent, and says how far it is from
// the clip's cover. Prints one line of JSON.
//   first-frame <clip> <seconds> <cover, or - for none> <out.jpg>
import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

func say(_ out: [String: Any]) -> Never {
  print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
  exit(out["error"] == nil ? 0 : 1)
}
func drawn(_ image: CGImage, _ w: Int, _ h: Int) -> CGContext {
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  c.interpolationQuality = .high
  c.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
  return c
}

let args = CommandLine.arguments
guard args.count == 5, let clip = URL(string: args[1]), let at = Double(args[2]) else { say(["error": "bad arguments"]) }

let maker = AVAssetImageGenerator(asset: AVURLAsset(url: clip))
maker.appliesPreferredTrackTransform = true
maker.requestedTimeToleranceBefore = .zero
maker.requestedTimeToleranceAfter = .zero
var actual = CMTime.zero
let frame: CGImage
do { frame = try maker.copyCGImage(at: CMTime(seconds: at, preferredTimescale: 1000), actualTime: &actual) } catch { say(["error": "no frame: \(error.localizedDescription)"]) }

// As shrinkPhoto: 1440 on the long edge at most, JPEG.
let long = Double(max(frame.width, frame.height)), k = min(1, 1440 / long)
let w = Int((Double(frame.width) * k).rounded()), h = Int((Double(frame.height) * k).rounded())
let still = drawn(frame, w, h).makeImage()!
guard let file = CGImageDestinationCreateWithURL(URL(fileURLWithPath: args[4]) as CFURL, UTType.jpeg.identifier as CFString, 1, nil) else { say(["error": "cannot write"]) }
CGImageDestinationAddImage(file, still, [kCGImageDestinationLossyCompressionQuality: 0.82] as CFDictionary)
guard CGImageDestinationFinalize(file) else { say(["error": "cannot write"]) }
if args[3] == "-" { say(["width": w, "height": h, "at": actual.seconds]) }

guard let coverAt = URL(string: args[3]), let source = CGImageSourceCreateWithURL(coverAt as CFURL, nil),
      let cover = CGImageSourceCreateThumbnailAtIndex(source, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 1440] as CFDictionary)
else { say(["error": "cover did not open"]) }

// Both as a small grid (48 across), each square's colour against the other's, less what the whole picture differs by
// (another phone's way with colours is not another moment): `mean` over all of them, `worst` over the tenth that differ
// most (a player who has moved changes only a few squares of a court).
let gw = 48, gh = max(8, Int((48.0 * Double(h) / Double(w)).rounded()))
let a = drawn(still, gw, gh), b = drawn(cover, gw, gh)
let pa = a.data!.bindMemory(to: UInt8.self, capacity: a.bytesPerRow * gh), pb = b.data!.bindMemory(to: UInt8.self, capacity: b.bytesPerRow * gh)
var off = [0.0, 0.0, 0.0]
for y in 0..<gh { for x in 0..<gw { for c in 0..<3 {
  let i = y * a.bytesPerRow + x * 4 + c
  off[c] += (Double(pa[i]) - Double(pb[i])) / Double(gw * gh)
} } }
var diffs: [Double] = []
for y in 0..<gh { for x in 0..<gw {
  let i = y * a.bytesPerRow + x * 4
  var apart = 0.0
  for c in 0..<3 { apart += abs(Double(pa[i + c]) - Double(pb[i + c]) - off[c]) }
  diffs.append(apart / 3)
} }
diffs.sort(by: >)
let top = diffs.prefix(max(1, diffs.count / 10))
say(["width": w, "height": h, "coverWidth": cover.width, "coverHeight": cover.height, "at": actual.seconds,
     "shapeOff": abs(Double(cover.width) / Double(cover.height) - Double(w) / Double(h)),
     "tint": off.map(abs).max()!, "mean": diffs.reduce(0, +) / Double(diffs.count), "worst": top.reduce(0, +) / Double(top.count)])
