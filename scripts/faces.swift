#!/usr/bin/env swift
import Foundation
import Vision
import ImageIO
import CoreML

// Accept one or more photo paths. The box is normalized in the upright image,
// in [centerX, centerY, width, height] order, with a top-left origin.
func inspect(_ file: String) -> [String: Any] {
    var row: [String: Any] = ["file": file, "face": NSNull(), "count": 0]
    guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: file) as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        row["error"] = "Cannot read image"
        return row
    }
    let metadata = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [String: Any]
    let raw = (metadata?[kCGImagePropertyOrientation as String] as? NSNumber)?.uint32Value ?? 1
    let orientation = CGImagePropertyOrientation(rawValue: raw) ?? .up
    let request = VNDetectFaceRectanglesRequest()
    // Use the local CPU even when a sandbox disallows the Neural Engine.
    if #available(macOS 14.0, *), let stages = try? request.supportedComputeStageDevices {
        for (stage, devices) in stages {
            for case let .cpu(cpu) in devices {
                request.setComputeDevice(.cpu(cpu), for: stage)
            }
        }
    }
    do {
        try VNImageRequestHandler(cgImage: image, orientation: orientation).perform([request])
        let boxes = (request.results ?? []).map { $0.boundingBox.intersection(CGRect(x: 0, y: 0, width: 1, height: 1)) }.filter { !$0.isEmpty }
        row["count"] = boxes.count
        if let box = boxes.max(by: { $0.width * $0.height < $1.width * $1.height }) {
            row["face"] = [box.midX, 1 - box.midY, box.width, box.height].map { ($0 * 100000).rounded() / 100000 }
        }
    } catch {
        row["error"] = error.localizedDescription
    }
    return row
}
let rows = CommandLine.arguments.dropFirst().map { file in autoreleasepool { inspect(file) } }
let data = try JSONSerialization.data(withJSONObject: rows, options: [.sortedKeys, .withoutEscapingSlashes])
print(String(decoding: data, as: UTF8.self))
