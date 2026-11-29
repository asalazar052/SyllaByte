Pod::Spec.new do |s|
  s.name = 'SyllabusReader'
  s.version = '1.0.0'
  s.summary = 'On-device PDF text and OCR reader'
  s.description = s.summary
  s.license = 'MIT'
  s.author = 'SyllaByte'
  s.homepage = 'https://github.com/SyllaByte'
  s.platform = :ios, '16.4'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit', 'Vision'
  s.source_files = '**/*.swift'
  s.swift_version = '5.9'
end
