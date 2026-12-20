# CourtSide's own native module: tells the app when the phone's volume buttons are pressed, so a
# muted clip's sound comes on as Instagram's does (see VolumeKeysModule.swift). Linked into the
# iPhone build automatically (Expo's autolinking finds every folder in modules/).
Pod::Spec.new do |s|
  s.name           = 'VolumeKeys'
  s.version        = '1.0.0'
  s.summary        = 'Volume button presses, for CourtSide.'
  s.description    = 'Watches the phone volume and tells the app when the volume buttons change it.'
  s.license        = { :type => 'Proprietary' }
  s.author         = 'CourtSide'
  s.homepage       = 'https://oatmealandsilk-dotcom.github.io/Courtside/'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
