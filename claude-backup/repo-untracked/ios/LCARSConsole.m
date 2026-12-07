#if __has_include(<UIKit/UIKit.h>) && __has_include(<WebKit/WebKit.h>)
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#else
#import "PublicInterfaces.h"
#endif

static NSString *const ServerKey = @"LCARSConsoleServer";

@interface ConsoleViewController : UIViewController <WKNavigationDelegate>
@property (nonatomic, strong) WKWebView *console;
@property (nonatomic, strong) UIButton *settingsButton;
@property (nonatomic, strong) UILabel *status;
@property (nonatomic, copy) NSString *server;
@property (nonatomic) BOOL configuredOnLaunch;
@end

@implementation ConsoleViewController

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = [UIColor blackColor];

    WKWebViewConfiguration *configuration = [WKWebViewConfiguration new];
    configuration.allowsInlineMediaPlayback = YES;
    self.console = [[WKWebView alloc] initWithFrame:self.view.bounds configuration:configuration];
    self.console.backgroundColor = [UIColor blackColor];
    self.console.opaque = NO;
    self.console.scrollView.bounces = NO;
    self.console.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    self.console.navigationDelegate = self;
    [self.view addSubview:self.console];

    self.settingsButton = [UIButton buttonWithType:UIButtonTypeSystem];
    self.settingsButton.backgroundColor = [UIColor colorWithRed:0.11 green:0.23 blue:0.35 alpha:1];
    [self.settingsButton setTitle:@"服务器设置" forState:UIControlStateNormal];
    [self.settingsButton setTitleColor:[UIColor whiteColor] forState:UIControlStateNormal];
    [self.settingsButton addTarget:self action:@selector(showSettings) forControlEvents:UIControlEventTouchUpInside];
    [self.view addSubview:self.settingsButton];

    self.status = [UILabel new];
    self.status.textColor = [UIColor whiteColor];
    [self.view addSubview:self.status];

    self.server = [[NSUserDefaults standardUserDefaults] stringForKey:ServerKey];
    if (self.server.length > 0) {
        [self loadConsole];
    } else {
        self.status.text = @"V1.3.2beta2";
    }
}

- (BOOL)prefersStatusBarHidden {
    return YES;
}

- (void)viewDidLayoutSubviews {
    [super viewDidLayoutSubviews];
    CGRect bounds = self.view.bounds;
    UIEdgeInsets safe = self.view.safeAreaInsets;
    CGFloat width = bounds.size.width - safe.left - safe.right;
    CGFloat height = bounds.size.height - safe.top - safe.bottom - 44;
    if (width < 1 || height < 1) {
        return;
    }
    self.console.frame = (CGRect){{safe.left, safe.top}, {width, height}};
    self.settingsButton.frame = (CGRect){{safe.left + width - 116, safe.top + height}, {116, 44}};
    self.status.frame = (CGRect){{safe.left, safe.top + height}, {width - 124, 44}};
}

- (void)viewDidAppear:(BOOL)animated {
    [super viewDidAppear:animated];
    if (!self.configuredOnLaunch) {
        self.configuredOnLaunch = YES;
        if (self.server.length == 0) {
            [self showSettings];
        }
    }
}

- (void)loadConsole {
    NSURL *url = [NSURL URLWithString:self.server];
    if (url) {
        self.status.text = @"正在连接…";
        [self.console loadRequest:[NSURLRequest requestWithURL:url]];
    }
}

- (void)showSettings {
    [self showSettingsWithMessage:@"填写运行 LCARS 控制台后端的电脑地址和端口。"];
}

- (void)showSettingsWithMessage:(NSString *)message {
    if (self.presentedViewController) {
        return;
    }
    UIAlertController *dialog = [UIAlertController alertControllerWithTitle:@"LCARS CONSOLE"
                                                                     message:message
                                                              preferredStyle:UIAlertControllerStyleAlert];
    [dialog addTextFieldWithConfigurationHandler:^(UITextField *field) {
        field.placeholder = @"http://[IPENC:50c644a4]:8888/";
        field.text = self.server;
        field.keyboardType = UIKeyboardTypeURL;
        field.autocorrectionType = UITextAutocorrectionTypeNo;
        field.autocapitalizationType = UITextAutocapitalizationTypeNone;
    }];
    [dialog addAction:[UIAlertAction actionWithTitle:@"取消" style:UIAlertActionStyleCancel handler:nil]];
    UITextField *addressField = dialog.textFields.firstObject;
    [dialog addAction:[UIAlertAction actionWithTitle:@"连接" style:UIAlertActionStyleDefault handler:^(UIAlertAction *action) {
        NSString *address = [addressField.text stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
        NSURL *url = address.length ? [NSURL URLWithString:address] : nil;
        NSString *scheme = url.scheme.lowercaseString;
        if (!url.host.length || url.user || url.password || url.fragment ||
            (![scheme isEqualToString:@"http"] && ![scheme isEqualToString:@"https"])) {
            self.status.text = @"地址无效，请填写完整的 HTTP 或 HTTPS 地址。";
            return;
        }
        self.server = url.absoluteString;
        [[NSUserDefaults standardUserDefaults] setObject:self.server forKey:ServerKey];
        [self loadConsole];
    }]];
    [self presentViewController:dialog animated:YES completion:nil];
}

- (void)webView:(WKWebView *)webView didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) {
        self.status.text = @"无法连接，请检查地址和网络。";
    }
}

- (void)webView:(WKWebView *)webView didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    [self webView:webView didFailProvisionalNavigation:navigation withError:error];
}

- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    self.status.text = nil;
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [self loadConsole];
}

@end

@interface ConsoleAppDelegate : UIResponder <UIApplicationDelegate>
@end
@implementation ConsoleAppDelegate
@end

@interface ConsoleSceneDelegate : UIResponder <UIWindowSceneDelegate>
@property (nonatomic, strong) UIWindow *window;
@end

@implementation ConsoleSceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = [ConsoleViewController new];
    [self.window makeKeyAndVisible];
}
@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass([ConsoleAppDelegate class]));
    }
}
