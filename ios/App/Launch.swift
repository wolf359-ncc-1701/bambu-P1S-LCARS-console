import UIKit

@main final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        JobTracking.shared.register()
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: session.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let console = Console()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        self.window = window
        window.rootViewController = console
        window.makeKeyAndVisible()
        Navigation.deliver = { [weak self] page in self?.console.route(page) }
        if let link = options.urlContexts.first?.url, let target = ConsolePage(link: link) { console.route(target) }
        else if let item = options.shortcutItem, let target = ConsolePage(rawValue: item.type) { console.route(target) }
        else if let target = Navigation.pending { console.route(target) }
        Navigation.pending = nil
    }
    func scene(_ scene: UIScene, openURLContexts urls: Set<UIOpenURLContext>) {
        if let link = urls.first?.url, let target = ConsolePage(link: link) { console.route(target) }
    }
    func windowScene(_ scene: UIWindowScene, performActionFor item: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        guard let target = ConsolePage(rawValue: item.type) else { completionHandler(false); return }
        console.route(target)
        completionHandler(true)
    }
    func sceneDidBecomeActive(_ scene: UIScene) { console.lifecycle("foreground") }
    func sceneDidEnterBackground(_ scene: UIScene) { console.lifecycle("background") }
    func sceneDidDisconnect(_ scene: UIScene) { Navigation.deliver = nil }
}
