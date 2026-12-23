// swiftc -O movie.swift -o ../work/movie ; movie <frames dir> <count> <fps> <out.mp4>  — plain review video from numbered PNGs
import AVFoundation
import AppKit
let a = CommandLine.arguments, dir = a[1], n = Int(a[2])!, fps = Int32(a[3])!, out = URL(fileURLWithPath: a[4])
func load(_ i: Int) -> CGImage { NSImage(contentsOfFile: String(format: "%@/%04d.png", dir, i))!.cgImage(forProposedRect: nil, context: nil, hints: nil)! }
let first = load(0), w = first.width / 2 * 2, h = first.height / 2 * 2
try? FileManager.default.removeItem(at: out)
let wr = try! AVAssetWriter(outputURL: out, fileType: .mp4)
let inp = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h, AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: w * h * 6]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: inp, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: w, kCVPixelBufferHeightKey as String: h])
wr.add(inp); wr.startWriting(); wr.startSession(atSourceTime: .zero)
for i in 0..<n { autoreleasepool {
  while !inp.isReadyForMoreMediaData { usleep(2000) }
  var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); CVPixelBufferLockBaseAddress(pb!, [])
  let c = CGContext(data: CVPixelBufferGetBaseAddress(pb!), width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(pb!), space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  c.draw(load(i), in: CGRect(x: 0, y: 0, width: w, height: h)); CVPixelBufferUnlockBaseAddress(pb!, []); ad.append(pb!, withPresentationTime: CMTime(value: Int64(i), timescale: fps)) } }
inp.markAsFinished(); let s = DispatchSemaphore(value: 0); wr.finishWriting { s.signal() }; s.wait(); print("wrote", out.path, wr.status.rawValue)
