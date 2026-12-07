/* Public Objective-C interfaces used by the Windows cross-build. Xcode uses
 * the SDK headers instead. The types below match the arm64 iOS ABI. */
typedef signed char BOOL;
typedef unsigned long NSUInteger;
typedef long NSInteger;
typedef double CGFloat;
typedef struct CGPoint { CGFloat x, y; } CGPoint;
typedef struct CGSize { CGFloat width, height; } CGSize;
typedef struct CGRect { CGPoint origin; CGSize size; } CGRect;
typedef struct UIEdgeInsets { CGFloat top, left, bottom, right; } UIEdgeInsets;

#define YES ((BOOL)1)
#define NO ((BOOL)0)
#define nil ((id)0)

@class NSString, NSCharacterSet, NSDictionary, NSURL, NSURLRequest, NSError;
@class UIViewController, UIWindow, UIColor, UITextField, WKNavigation, WKWebView;

@protocol NSObject
@end

__attribute__((objc_root_class))
@interface NSObject <NSObject>
+ (id)alloc;
+ (instancetype)new;
+ (Class)class;
@end

@interface NSString : NSObject
@property (readonly) NSUInteger length;
@property (readonly) NSString *lowercaseString;
- (NSString *)stringByTrimmingCharactersInSet:(NSCharacterSet *)set;
- (BOOL)isEqualToString:(NSString *)other;
@end

@interface NSCharacterSet : NSObject
+ (NSCharacterSet *)whitespaceAndNewlineCharacterSet;
@end

@interface NSArray<ObjectType> : NSObject
@property (readonly) ObjectType firstObject;
@end

@interface NSUserDefaults : NSObject
+ (NSUserDefaults *)standardUserDefaults;
- (NSString *)stringForKey:(NSString *)key;
- (void)setObject:(id)value forKey:(NSString *)key;
@end

@interface NSURL : NSObject
+ (instancetype)URLWithString:(NSString *)string;
@property (readonly) NSString *scheme, *host, *user, *password, *fragment, *absoluteString;
@end

@interface NSURLRequest : NSObject
+ (instancetype)requestWithURL:(NSURL *)url;
@end

@interface NSError : NSObject
@property (readonly) NSInteger code;
@end
enum { NSURLErrorCancelled = -999 };

@interface UIResponder : NSObject
@end

@interface UIView : UIResponder
@property CGRect frame;
@property (readonly) CGRect bounds;
@property (readonly) UIEdgeInsets safeAreaInsets;
@property (nonatomic, strong) UIColor *backgroundColor;
@property (nonatomic, getter=isOpaque) BOOL opaque;
- (instancetype)initWithFrame:(CGRect)frame;
- (void)addSubview:(UIView *)view;
@end

@interface UIViewController : UIResponder
@property (nonatomic, strong) UIView *view;
@property (readonly) UIViewController *presentedViewController;
- (void)viewDidLoad;
- (void)viewDidLayoutSubviews;
- (void)viewDidAppear:(BOOL)animated;
- (void)presentViewController:(UIViewController *)controller animated:(BOOL)animated completion:(void (^)(void))completion;
@end

@interface UIColor : NSObject
+ (UIColor *)blackColor;
+ (UIColor *)whiteColor;
+ (UIColor *)colorWithRed:(CGFloat)red green:(CGFloat)green blue:(CGFloat)blue alpha:(CGFloat)alpha;
@end

enum { UIButtonTypeSystem = 1, UIControlStateNormal = 0, UIControlEventTouchUpInside = 1 << 6 };
@interface UIButton : UIView
+ (instancetype)buttonWithType:(NSInteger)type;
- (void)setTitle:(NSString *)title forState:(NSUInteger)state;
- (void)setTitleColor:(UIColor *)color forState:(NSUInteger)state;
- (void)addTarget:(id)target action:(SEL)action forControlEvents:(NSUInteger)events;
@end

@interface UILabel : UIView
@property (nonatomic, copy) NSString *text;
@property (nonatomic, strong) UIColor *textColor;
@end

enum { UIAlertControllerStyleAlert = 1, UIAlertActionStyleDefault = 0, UIAlertActionStyleCancel = 1 };
@interface UIAlertAction : NSObject
+ (instancetype)actionWithTitle:(NSString *)title style:(NSInteger)style handler:(void (^)(UIAlertAction *))handler;
@end

@interface UIAlertController : UIViewController
+ (instancetype)alertControllerWithTitle:(NSString *)title message:(NSString *)message preferredStyle:(NSInteger)style;
@property (readonly) NSArray<UITextField *> *textFields;
- (void)addTextFieldWithConfigurationHandler:(void (^)(UITextField *))handler;
- (void)addAction:(UIAlertAction *)action;
@end

enum { UIKeyboardTypeURL = 3, UITextAutocorrectionTypeNo = 1, UITextAutocapitalizationTypeNone = 0 };
@interface UITextField : UIView
@property (nonatomic, copy) NSString *placeholder, *text;
@property (nonatomic) NSInteger keyboardType, autocorrectionType, autocapitalizationType;
@end

enum { UIScrollViewContentInsetAdjustmentNever = 2 };
@interface UIScrollView : UIView
@property (nonatomic) BOOL bounces;
@property (nonatomic) NSInteger contentInsetAdjustmentBehavior;
@end

@interface WKWebViewConfiguration : NSObject
@property (nonatomic) BOOL allowsInlineMediaPlayback;
@end

@protocol WKNavigationDelegate <NSObject>
@end

@interface WKWebView : UIView
@property (readonly) UIScrollView *scrollView;
@property (nonatomic, weak) id<WKNavigationDelegate> navigationDelegate;
- (instancetype)initWithFrame:(CGRect)frame configuration:(WKWebViewConfiguration *)configuration;
- (WKNavigation *)loadRequest:(NSURLRequest *)request;
@end

@class UISceneSession, UISceneConnectionOptions;
@interface UIScene : UIResponder
@end

@interface UIWindowScene : UIScene
@end

@interface UIWindow : UIView
@property (nonatomic, strong) UIViewController *rootViewController;
- (instancetype)initWithWindowScene:(UIWindowScene *)windowScene;
- (void)makeKeyAndVisible;
@end

@class UIApplication;
@protocol UIApplicationDelegate <NSObject>
@end
@protocol UIWindowSceneDelegate <NSObject>
@end

extern int UIApplicationMain(int argc, char *argv[], NSString *principalClassName, NSString *delegateClassName);
extern NSString *NSStringFromClass(Class cls);
