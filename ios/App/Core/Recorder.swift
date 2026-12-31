import AVFoundation

/// 录一段话，得到 16 kHz、单声道、16 位的 WAV。临时文件读完就删，不留录音。
@MainActor
final class Recorder {
    enum Start { case recording, asking, denied, failed }

    static let longest = 58.0 // 服务端一次最多听 60 秒
    private static let file = URL.temporaryDirectory.appending(path: "saying.wav")
    private var recorder: AVAudioRecorder?
    private var began = Date.now

    init() { Self.erase() } // 上次被中途关掉时留下的

    /// 模拟器里可以用 `-voice 某段.wav` 代替麦克风，后面走同一条路
    private var sample: URL? {
        #if targetEnvironment(simulator)
        UserDefaults.standard.string(forKey: "voice").map { URL(filePath: $0) }
        #else
        nil
        #endif
    }

    /// asked：第一次用麦克风时，系统问完之后调用
    func start(asked: @escaping @MainActor (Bool) -> Void) -> Start {
        began = .now
        if sample != nil { return .recording }
        switch AVAudioApplication.shared.recordPermission {
        case .undetermined:
            AVAudioApplication.requestRecordPermission { yes in Task { @MainActor in asked(yes) } }
            return .asking
        case .denied: return .denied
        default: break
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record)
            try session.setAllowHapticsAndSystemSoundsDuringRecording(true)
            try session.setActive(true)
            let next = try AVAudioRecorder(url: Self.file, settings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16_000, AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false,
            ])
            next.isMeteringEnabled = true
            guard next.record(forDuration: Self.longest) else { throw CocoaError(.fileWriteUnknown) }
            recorder = next
            return .recording
        } catch {
            _ = stop()
            return .failed
        }
    }

    var seconds: Double { Date.now.timeIntervalSince(began) }

    /// 0…1，只用来让光球跟着声音动
    var level: Double {
        guard let recorder else { return sample == nil ? 0 : 0.5 }
        recorder.updateMeters()
        return min(1, max(0, (Double(recorder.averagePower(forChannel: 0)) + 50) / 40))
    }

    func stop() -> Data? {
        if let sample { return try? Data(contentsOf: sample) }
        recorder?.stop()
        recorder = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        defer { Self.erase() }
        return try? Data(contentsOf: Self.file)
    }

    private static func erase() { try? FileManager.default.removeItem(at: file) }
}
