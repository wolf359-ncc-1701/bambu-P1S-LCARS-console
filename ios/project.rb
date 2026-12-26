# frozen_string_literal: true
# Regenerate an ordinary Xcode project. Native targets have no CocoaPods/SPM dependencies.
gem 'xcodeproj', '1.27.0'
require 'xcodeproj'
require 'fileutils'
Dir.chdir(__dir__)
name = 'LCARS'
id = ENV.fetch('LCARS_BUNDLE_ID', 'com.wolf359.p1slcars')
project = Xcodeproj::Project.new("#{name}.xcodeproj")
app = project.new_target(:application, name, :ios, '16.2')
widget = project.new_target(:app_extension, 'LCARSWidgets', :ios, '16.2')
app.add_dependency(widget)
embed = app.new_copy_files_build_phase('Embed App Extensions')
embed.dst_subfolder_spec = '13'
embed.add_file_reference(widget.product_reference, true).settings = {'ATTRIBUTES' => ['RemoveHeadersOnCopy']}

shared = project.main_group.new_file('Shared/Activity.swift')
readout = project.main_group.new_file('Shared/Readout.swift')
[app, widget].each do |t|
  main = t == app
  folder = main ? 'App' : 'Widgets'
  bundle = main ? id : "#{id}.widgets"
  info = {
    'CFBundleDevelopmentRegion' => 'zh_CN',
    'CFBundleDisplayName' => main ? 'P1S LCARS' : 'P1S',
    'CFBundleExecutable' => '$(EXECUTABLE_NAME)',
    'CFBundleIdentifier' => '$(PRODUCT_BUNDLE_IDENTIFIER)',
    'CFBundleInfoDictionaryVersion' => '6.0',
    'CFBundleName' => '$(PRODUCT_NAME)',
    'CFBundlePackageType' => main ? 'APPL' : 'XPC!',
    'CFBundleShortVersionString' => '$(MARKETING_VERSION)',
    'CFBundleVersion' => '$(CURRENT_PROJECT_VERSION)'
  }
  if main
    info.merge!({
      'LSRequiresIPhoneOS' => true,
      'UILaunchScreen' => {},
      'UISupportedInterfaceOrientations' => %w[UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight],
      'UIRequiresFullScreen' => true,
      'UIStatusBarHidden' => true,
      'CADisableMinimumFrameDurationOnPhone' => true,
      'NSCameraUsageDescription' => '仅在你选择扫码时读取 G7 屏幕上的仓温配对二维码。也可以改用文件配对。',
      'NSLocalNetworkUsageDescription' => '连接已授权的 G7，同步仓温、曲线和定时计划。恒温由 G7 执行。',
      'UIViewControllerBasedStatusBarAppearance' => true,
      'UIApplicationSceneManifest' => {'UIApplicationSupportsMultipleScenes' => false, 'UISceneConfigurations' => {}},
      'NSSupportsLiveActivities' => true,
      'UIBackgroundModes' => ['processing'],
      'BGTaskSchedulerPermittedIdentifiers' => ['$(PRODUCT_BUNDLE_IDENTIFIER).tracking.*', '$(PRODUCT_BUNDLE_IDENTIFIER).tracking.active'],
      'CFBundleURLTypes' => [{'CFBundleURLName' => id, 'CFBundleURLSchemes' => ['p1slcars'], 'CFBundleTypeRole' => 'Viewer'}],
      'UIApplicationShortcutItems' => [
        ['chamber','仓温控制','thermometer.medium'], ['camera','打印仓画面','video'],
        ['connection','iPhone 连接','antenna.radiowaves.left.and.right'], ['home','打印进度','cube']
      ].map { |page, label, icon| {'UIApplicationShortcutItemType' => page, 'UIApplicationShortcutItemTitle' => label,
                                     'UIApplicationShortcutItemIconSymbolName' => icon} }
    })
    web = project.main_group.new_file('Web')
    web.last_known_file_type = 'folder'
    t.resources_build_phase.add_file_reference(web, true)
    t.resources_build_phase.add_file_reference(project.main_group.new_file('Assets.xcassets'), true)
    if ENV['LCARS_SIMULATOR_TEST'] == '1'
      # Only the loopback test exchanges traffic without TLS. The device app
      # uses wss: exclusively and never ships this dictionary.
      info['NSAppTransportSecurity'] = { 'NSAllowsLocalNetworking' => true }
      t.resources_build_phase.add_file_reference(project.main_group.new_file('Tests/Smoke.js'), true)
      t.source_build_phase.add_file_reference(project.main_group.new_file('Tests/ActivityProbe.swift'), true)
      t.source_build_phase.add_file_reference(readout, true)
    end
  else
    t.source_build_phase.add_file_reference(readout, true)
    info['NSExtension'] = { 'NSExtensionPointIdentifier' => 'com.apple.widgetkit-extension' }
  end
  Xcodeproj::Plist.write_to_path(info, "#{folder}/Info.plist")
  t.source_build_phase.add_file_reference(shared, true)
  Dir.glob("#{folder}/*.swift").sort.each do |src|
    t.source_build_phase.add_file_reference(project.main_group.new_file(src), true)
  end
  t.build_configurations.each do |cfg|
    cfg.build_settings.update({
      'PRODUCT_BUNDLE_IDENTIFIER' => bundle, 'PRODUCT_NAME' => '$(TARGET_NAME)',
      'TARGETED_DEVICE_FAMILY' => '1,2', 'SWIFT_VERSION' => '5.0',
      'IPHONEOS_DEPLOYMENT_TARGET' => '16.2', 'GENERATE_INFOPLIST_FILE' => 'NO',
      'INFOPLIST_FILE' => "#{folder}/Info.plist", 'CURRENT_PROJECT_VERSION' => ENV.fetch('LCARS_BUILD', '10300'),
      'MARKETING_VERSION' => '1.0.3', 'SKIP_INSTALL' => main ? 'NO' : 'YES',
      'LD_RUNPATH_SEARCH_PATHS' => main ? '$(inherited) @executable_path/Frameworks' : '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks',
      'CODE_SIGN_STYLE' => 'Automatic', 'ENABLE_USER_SCRIPT_SANDBOXING' => 'YES'
    })
    cfg.build_settings['APPLICATION_EXTENSION_API_ONLY'] = 'YES' unless main
    if main && ENV['LCARS_SIMULATOR_TEST'] == '1'
      cfg.build_settings['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = '$(inherited) LCARS_SIMULATOR_TEST'
    end
    cfg.build_settings['ASSETCATALOG_COMPILER_APPICON_NAME'] = 'AppIcon' if main
  end
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
scheme.save_as(project.path, name, true)
