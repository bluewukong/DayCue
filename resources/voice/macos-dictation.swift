import Foundation
import Speech
import AVFoundation

// DayCue macOS local dictation helper (SFSpeechRecognizer, on-device only).
// stdout JSON lines: ready / hypothesis / result / error. Diagnostics go to stderr.

func emit(_ payload: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: payload, options: []),
          let line = String(data: data, encoding: .utf8) else { return }
    FileHandle.standardOutput.write(Data((line + "\n").utf8))
}

func fail(_ code: String, _ diagnostic: String = "") {
    if !diagnostic.isEmpty {
        FileHandle.standardError.write(Data((diagnostic + "\n").utf8))
    }
    emit(["type": "error", "code": code])
    exit(0)
}

func requestSpeechAuthorization() -> SFSpeechRecognizerAuthorizationStatus {
    var status = SFSpeechRecognizerAuthorizationStatus.notDetermined
    let semaphore = DispatchSemaphore(value: 0)
    SFSpeechRecognizer.requestAuthorization { newStatus in
        status = newStatus
        semaphore.signal()
    }
    _ = semaphore.wait(timeout: .now() + 30)
    return status
}

func requestMicrophoneAccess() -> Bool {
    switch AVCaptureDevice.authorizationStatus(for: .audio) {
    case .authorized:
        return true
    case .notDetermined:
        var granted = false
        let semaphore = DispatchSemaphore(value: 0)
        AVCaptureDevice.requestAccess(for: .audio) { ok in
            granted = ok
            semaphore.signal()
        }
        _ = semaphore.wait(timeout: .now() + 30)
        return granted
    default:
        return false
    }
}

guard requestSpeechAuthorization() == .authorized else {
    fail("no-permission", "Speech recognition is not authorized.")
}
guard requestMicrophoneAccess() else {
    fail("no-permission", "Microphone access was denied.")
}

let preferred = Locale(identifier: "zh-CN")
guard let recognizer = SFSpeechRecognizer(locale: preferred) ?? SFSpeechRecognizer(locale: Locale.current),
      recognizer.isAvailable else {
    fail("unavailable", "No speech recognizer is available.")
}
// DayCue never falls back to a server-based recognizer by default.
guard recognizer.supportsOnDeviceRecognition else {
    fail("unavailable", "On-device speech recognition is not supported for this locale.")
}

let request = SFSpeechAudioBufferRecognitionRequest()
request.shouldReportPartialResults = true
request.requiresOnDeviceRecognition = true

let engine = AVAudioEngine()
let inputNode = engine.inputNode
let format = inputNode.outputFormat(forBus: 0)
guard format.sampleRate > 0 && format.channelCount > 0 else {
    fail("no-audio", "No usable audio input device.")
}

inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
    request.append(buffer)
}
engine.prepare()
do {
    try engine.start()
} catch {
    fail("no-audio", "Unable to start the audio engine.")
}

emit(["type": "ready", "locale": recognizer.locale.identifier])

var lastPartial = ""
let _ = recognizer.recognitionTask(with: request) { result, error in
    if let result = result {
        let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
        if result.isFinal {
            if !text.isEmpty {
                emit(["type": "result", "text": text])
            }
        } else if !text.isEmpty && text != lastPartial {
            lastPartial = text
            emit(["type": "hypothesis", "text": text])
        }
    }
    if let error = error {
        let nsError = error as NSError
        // kAFAssistantErrorDomain code 1110 = no speech detected; the parent
        // process enforces the 15s no-final-result timeout.
        if nsError.domain == "kAFAssistantErrorDomain" && nsError.code == 1110 {
            return
        }
        let code: String
        switch nsError.code {
        case 201:
            code = "no-permission"
        case 301, 1101, 1700:
            code = "network"
        default:
            code = "unavailable"
        }
        fail(code, "Speech recognition error: \(nsError.domain) \(nsError.code)")
    }
}

RunLoop.main.run()
