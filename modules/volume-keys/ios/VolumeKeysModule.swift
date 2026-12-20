import AVFoundation
import ExpoModulesCore

/**
 * The phone's volume buttons, for the app (src/features/feed/volumeKeys.ts). Instagram turns a muted
 * clip's sound on the moment either volume button is pressed; the app cannot see those buttons
 * itself, only the volume they change, so this watches the phone's output volume and sends
 * "onVolume" each time it moves while the app is listening.
 *
 * The volume is only reported while the app's sound is active, which it is from every open
 * (stopMusicOnOpen turns it on). A press at full volume up, or at silent down, moves nothing and so
 * says nothing; one press the other way does.
 *
 * Builds before this module do not carry it: the app's JavaScript finds it missing and does nothing
 * (requireOptionalNativeModule).
 */
public class VolumeKeysModule: Module {
  private var observation: NSKeyValueObservation?

  public func definition() -> ModuleDefinition {
    Name("VolumeKeys")

    Events("onVolume")

    OnStartObserving("onVolume") { [weak self] in
      guard let self = self, self.observation == nil else { return }
      self.observation = AVAudioSession.sharedInstance().observe(\.outputVolume, options: [.new]) { [weak self] _, change in
        guard let volume = change.newValue else { return }
        self?.sendEvent("onVolume", ["volume": Double(volume)])
      }
    }

    OnStopObserving("onVolume") { [weak self] in
      self?.observation?.invalidate()
      self?.observation = nil
    }

    OnDestroy { [weak self] in
      self?.observation?.invalidate()
      self?.observation = nil
    }
  }
}
