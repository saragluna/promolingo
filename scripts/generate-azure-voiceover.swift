import AVFoundation
import AppKit
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

struct Cue {
    let start: Double
    let end: Double
    let text: String
}

struct AzureResource: Decodable {
    let id: String
    let location: String
}

enum VoiceoverError: Error, CustomStringConvertible {
    case message(String)

    var description: String {
        switch self {
        case .message(let value): return value
        }
    }
}

struct Options {
    var video = ""
    var subtitles = ""
    var script: String?
    var output = ""
    var audioOutput: String?
    var resourceName = ""
    var resourceGroup = ""
    var subscription: String?
    var voice = "en-US-AvaMultilingualNeural"
    var baseRate = 5
}

func log(_ message: String) {
    fputs("\(message)\n", stderr)
    fflush(stderr)
}

func usage(_ status: Int32 = 2) -> Never {
    print("""
    Usage:
      scripts/generate-azure-voiceover.sh \\
        --video <input.mp4> \\
        --srt <subtitles.srt> \\
        --script <voiceover.txt> \\
        --resource-name <azure-resource> \\
        --resource-group <azure-resource-group> \\
        --output <output.mp4>

    Optional:
      --subscription <name-or-id>
      --voice <Azure-neural-voice>       Default: en-US-AvaMultilingualNeural
      --rate <percent>                   Default: 5
      --audio-output <output.wav>        Default: output path with .voiceover.wav

    Authentication uses the current `az login` identity. No API key is required.
    """)
    exit(status)
}

func parseOptions() -> Options {
    var options = Options()
    var index = 1
    let args = CommandLine.arguments
    while index < args.count {
        let key = args[index]
        if key == "--help" || key == "-h" { usage(0) }
        guard index + 1 < args.count else { usage() }
        let value = args[index + 1]
        switch key {
        case "--video": options.video = value
        case "--srt": options.subtitles = value
        case "--script": options.script = value
        case "--output": options.output = value
        case "--audio-output": options.audioOutput = value
        case "--resource-name": options.resourceName = value
        case "--resource-group": options.resourceGroup = value
        case "--subscription": options.subscription = value
        case "--voice": options.voice = value
        case "--rate":
            guard let rate = Int(value), (-50...100).contains(rate) else {
                fputs("--rate must be an integer from -50 through 100.\n", stderr)
                exit(2)
            }
            options.baseRate = rate
        default:
            fputs("Unknown option: \(key)\n", stderr)
            usage()
        }
        index += 2
    }

    guard !options.video.isEmpty,
          !options.subtitles.isEmpty,
          !options.output.isEmpty,
          !options.resourceName.isEmpty,
          !options.resourceGroup.isEmpty else {
        usage()
    }
    return options
}

func run(_ executable: String, _ arguments: [String]) throws -> Data {
    let process = Process()
    let stdout = Pipe()
    let stderrPipe = Pipe()
    process.executableURL = URL(fileURLWithPath: executable)
    process.arguments = arguments
    process.standardOutput = stdout
    process.standardError = stderrPipe
    try process.run()
    process.waitUntilExit()
    let output = stdout.fileHandleForReading.readDataToEndOfFile()
    let error = stderrPipe.fileHandleForReading.readDataToEndOfFile()
    guard process.terminationStatus == 0 else {
        let detail = String(data: error, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        throw VoiceoverError.message("\(executable) failed: \(detail)")
    }
    return output
}

func parseTime(_ value: String) throws -> Double {
    let parts = value.split(separator: ":")
    guard parts.count == 3 else { throw VoiceoverError.message("Invalid SRT timestamp: \(value)") }
    let secondsParts = parts[2].split(separator: ",")
    guard secondsParts.count == 2,
          let hours = Double(parts[0]),
          let minutes = Double(parts[1]),
          let seconds = Double(secondsParts[0]),
          let milliseconds = Double(secondsParts[1]) else {
        throw VoiceoverError.message("Invalid SRT timestamp: \(value)")
    }
    return hours * 3600 + minutes * 60 + seconds + milliseconds / 1000
}

func parseSRT(_ url: URL) throws -> [Cue] {
    let content = try String(contentsOf: url, encoding: .utf8)
        .replacingOccurrences(of: "\r\n", with: "\n")
    let blocks = content.components(separatedBy: "\n\n")
    var cues: [Cue] = []
    for block in blocks {
        let lines = block.split(separator: "\n", omittingEmptySubsequences: false).map(String.init)
        guard lines.count >= 3, let timingIndex = lines.firstIndex(where: { $0.contains(" --> ") }) else { continue }
        let timing = lines[timingIndex].components(separatedBy: " --> ")
        guard timing.count == 2 else { throw VoiceoverError.message("Invalid SRT timing line: \(lines[timingIndex])") }
        let text = lines.dropFirst(timingIndex + 1).joined(separator: " ").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { continue }
        cues.append(Cue(start: try parseTime(timing[0]), end: try parseTime(timing[1]), text: text))
    }
    guard !cues.isEmpty else { throw VoiceoverError.message("No narration cues found in the SRT file.") }
    return cues
}

func normalized(_ value: String) -> String {
    value.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
}

func xmlEscaped(_ value: String) -> String {
    value
        .replacingOccurrences(of: "&", with: "&amp;")
        .replacingOccurrences(of: "<", with: "&lt;")
        .replacingOccurrences(of: ">", with: "&gt;")
        .replacingOccurrences(of: "\"", with: "&quot;")
        .replacingOccurrences(of: "'", with: "&apos;")
}

func fileDuration(_ url: URL) throws -> Double {
    let file = try AVAudioFile(forReading: url)
    return Double(file.length) / file.processingFormat.sampleRate
}

func synthesize(
    cue: Cue,
    voice: String,
    rate: Int,
    endpoint: URL,
    authorization: String,
    output: URL
) async throws {
    let signedRate = rate >= 0 ? "+\(rate)%" : "\(rate)%"
    let ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='\(xmlEscaped(voice))'><prosody rate='\(signedRate)' pitch='-1st'>\(xmlEscaped(cue.text))</prosody></voice></speak>"
    var request = URLRequest(url: endpoint)
    request.httpMethod = "POST"
    request.httpBody = Data(ssml.utf8)
    request.setValue("Bearer \(authorization)", forHTTPHeaderField: "Authorization")
    request.setValue("application/ssml+xml", forHTTPHeaderField: "Content-Type")
    request.setValue("riff-24khz-16bit-mono-pcm", forHTTPHeaderField: "X-Microsoft-OutputFormat")
    request.setValue("PromoLingoVoiceover", forHTTPHeaderField: "User-Agent")

    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        let detail = String(data: data, encoding: .utf8) ?? ""
        throw VoiceoverError.message("Azure Speech returned HTTP \(status): \(detail)")
    }
    try data.write(to: output, options: .atomic)
}

func runStreaming(_ executable: String, _ arguments: [String]) throws {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: executable)
    process.arguments = arguments
    process.standardOutput = FileHandle.standardOutput
    process.standardError = FileHandle.standardError
    try process.run()
    process.waitUntilExit()
    guard process.terminationStatus == 0 else {
        throw VoiceoverError.message("\(arguments.first ?? executable) failed with status \(process.terminationStatus).")
    }
}

func writePNG(_ image: CGImage, to url: URL) throws {
    guard let destination = CGImageDestinationCreateWithURL(
        url as CFURL,
        UTType.png.identifier as CFString,
        1,
        nil
    ) else {
        throw VoiceoverError.message("Could not create \(url.lastPathComponent).")
    }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else {
        throw VoiceoverError.message("Could not write \(url.lastPathComponent).")
    }
}

func assembleWithFFmpeg(
    cues: [Cue],
    clips: [URL],
    captions: [URL],
    video: URL,
    audioOutput: URL,
    movieOutput: URL
) throws {
    let duration = cues.map(\.end).max() ?? 0
    var audioArguments = ["ffmpeg", "-hide_banner", "-loglevel", "warning", "-y"]
    for clip in clips { audioArguments += ["-i", clip.path] }
    var audioFilters: [String] = []
    var audioLabels: [String] = []
    for (index, cue) in cues.enumerated() {
        let label = "a\(index)"
        let delay = Int((cue.start * 1000).rounded())
        audioFilters.append("[\(index):a]adelay=\(delay):all=1[\(label)]")
        audioLabels.append("[\(label)]")
    }
    audioFilters.append("\(audioLabels.joined())amix=inputs=\(clips.count):normalize=0,apad=whole_dur=\(duration),atrim=duration=\(duration)[voice]")
    audioArguments += [
        "-filter_complex", audioFilters.joined(separator: ";"),
        "-map", "[voice]",
        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le",
        audioOutput.path,
    ]
    try runStreaming("/usr/bin/env", audioArguments)

    var videoArguments = [
        "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y",
        "-i", video.path,
        "-i", audioOutput.path,
    ]
    for caption in captions {
        videoArguments += ["-loop", "1", "-framerate", "30", "-i", caption.path]
    }
    var videoFilters = ["[0:v]setpts=PTS-STARTPTS[v0]"]
    for (index, cue) in cues.enumerated() {
        let inputIndex = index + 2
        videoFilters.append("[\(inputIndex):v]scale=1613:108[caption\(index)]")
        videoFilters.append(
            "[v\(index)][caption\(index)]overlay=x=(W-w)/2:y=H-h-130:enable='gte(t,\(cue.start))*lt(t,\(cue.end))':shortest=1[v\(index + 1)]"
        )
    }
    videoArguments += [
        "-filter_complex", videoFilters.joined(separator: ";"),
        "-map", "[v\(cues.count)]", "-map", "1:a",
        "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
        movieOutput.path,
    ]
    try runStreaming("/usr/bin/env", videoArguments)
}

func captionImage(text: String, size: CGSize, fontSize: CGFloat) throws -> CGImage {
    let image = NSImage(size: size)
    image.lockFocus()

    NSColor.clear.setFill()
    NSBezierPath(rect: CGRect(origin: .zero, size: size)).fill()

    let paragraph = NSMutableParagraphStyle()
    paragraph.alignment = .center
    let attributes: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: fontSize, weight: .semibold),
        .foregroundColor: NSColor(
            calibratedRed: 124.0 / 255.0,
            green: 203.0 / 255.0,
            blue: 1.0,
            alpha: 1.0
        ),
        .paragraphStyle: paragraph,
    ]
    let horizontalPadding = size.height * 0.22
    let available = CGRect(x: horizontalPadding, y: 0, width: size.width - horizontalPadding * 2, height: size.height)
    let measured = (text as NSString).boundingRect(
        with: available.size,
        options: [.usesLineFragmentOrigin, .usesFontLeading],
        attributes: attributes
    )
    let textRect = CGRect(
        x: available.minX,
        y: max(0, (size.height - measured.height) / 2),
        width: available.width,
        height: measured.height
    )
    (text as NSString).draw(
        with: textRect,
        options: [.usesLineFragmentOrigin, .usesFontLeading],
        attributes: attributes
    )
    image.unlockFocus()

    var proposed = CGRect(origin: .zero, size: size)
    guard let result = image.cgImage(forProposedRect: &proposed, context: nil, hints: nil) else {
        throw VoiceoverError.message("Could not render subtitle text: \(text)")
    }
    return result
}

@main
struct GenerateAzureVoiceover {
    static func main() async {
        do {
            let options = parseOptions()
            let fileManager = FileManager.default
            let videoURL = URL(fileURLWithPath: options.video).standardizedFileURL
            let srtURL = URL(fileURLWithPath: options.subtitles).standardizedFileURL
            let outputURL = URL(fileURLWithPath: options.output).standardizedFileURL
            let audioURL = options.audioOutput.map { URL(fileURLWithPath: $0).standardizedFileURL }
                ?? outputURL.deletingPathExtension().appendingPathExtension("voiceover.wav")

            guard fileManager.fileExists(atPath: videoURL.path) else { throw VoiceoverError.message("Video not found: \(videoURL.path)") }
            guard fileManager.fileExists(atPath: srtURL.path) else { throw VoiceoverError.message("SRT not found: \(srtURL.path)") }
            guard outputURL.pathExtension.lowercased() == "mp4" else {
                throw VoiceoverError.message("--output must use the .mp4 extension.")
            }
            try fileManager.createDirectory(at: outputURL.deletingLastPathComponent(), withIntermediateDirectories: true)

            let cues = try parseSRT(srtURL)
            log("Parsed \(cues.count) subtitle cues.")
            if let scriptPath = options.script {
                let scriptText = try String(contentsOfFile: scriptPath, encoding: .utf8)
                let cueText = cues.map(\.text).joined(separator: " ")
                guard normalized(scriptText) == normalized(cueText) else {
                    throw VoiceoverError.message("The TXT narration does not match the SRT cue text.")
                }
            }

            var resourceArgs = ["cognitiveservices", "account", "show", "--name", options.resourceName, "--resource-group", options.resourceGroup]
            if let subscription = options.subscription { resourceArgs += ["--subscription", subscription] }
            resourceArgs += ["--query", "{id:id,location:location}", "--output", "json"]
            let resourceData = try run("/usr/bin/env", ["az"] + resourceArgs)
            let resource = try JSONDecoder().decode(AzureResource.self, from: resourceData)
            log("Using Azure Speech in \(resource.location).")

            var tokenArgs = ["account", "get-access-token", "--scope", "https://cognitiveservices.azure.com/.default", "--query", "accessToken", "--output", "tsv"]
            if let subscription = options.subscription { tokenArgs += ["--subscription", subscription] }
            let tokenData = try run("/usr/bin/env", ["az"] + tokenArgs)
            guard let token = String(data: tokenData, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines), !token.isEmpty else {
                throw VoiceoverError.message("Azure CLI did not return an access token. Run `az login` and try again.")
            }
            let authorization = "aad#\(resource.id)#\(token)"
            log("Authenticated with the current Azure CLI identity.")
            guard let speechEndpoint = URL(string: "https://\(resource.location.lowercased()).tts.speech.microsoft.com/cognitiveservices/v1") else {
                throw VoiceoverError.message("Could not construct the regional Speech endpoint.")
            }

            let clipsDirectory = outputURL.deletingLastPathComponent().appendingPathComponent(".voiceover-clips-\(UUID().uuidString)")
            try fileManager.createDirectory(at: clipsDirectory, withIntermediateDirectories: true)
            defer { try? fileManager.removeItem(at: clipsDirectory) }

            var clips: [URL] = []
            var captions: [URL] = []
            for (index, cue) in cues.enumerated() {
                let clip = clipsDirectory.appendingPathComponent(String(format: "%03d.wav", index + 1))
                var rate = options.baseRate
                for attempt in 0..<3 {
                    try await synthesize(cue: cue, voice: options.voice, rate: rate, endpoint: speechEndpoint, authorization: authorization, output: clip)
                    let duration = try fileDuration(clip)
                    if duration <= cue.end - cue.start { break }
                    guard attempt < 2 else {
                        throw VoiceoverError.message("Cue \(index + 1) is \(String(format: "%.2f", duration))s but its SRT window is only \(String(format: "%.2f", cue.end - cue.start))s.")
                    }
                    rate += 12
                }
                clips.append(clip)
                let caption = clipsDirectory.appendingPathComponent(String(format: "%03d.png", index + 1))
                let captionSize = CGSize(width: 1920 * 0.84, height: 1080 * 0.10)
                try writePNG(
                    try captionImage(text: cue.text, size: captionSize, fontSize: 1080 * 0.038),
                    to: caption
                )
                captions.append(caption)
                log("Generated cue \(index + 1)/\(cues.count).")
            }

            log("Assembling audio, captions, and video with FFmpeg.")
            try assembleWithFFmpeg(
                cues: cues,
                clips: clips,
                captions: captions,
                video: videoURL,
                audioOutput: audioURL,
                movieOutput: outputURL
            )
            print("Voiceover: \(audioURL.path)")
            print("Video: \(outputURL.path)")
        } catch {
            fputs("Error: \(error)\n", stderr)
            exit(1)
        }
    }
}
