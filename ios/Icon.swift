// Vector geometry for the two LCARS elbows and the enclosed printer volume.
import CoreGraphics
import ImageIO
import Foundation
import UniformTypeIdentifiers

let ctx = CGContext(data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
let bg = CGColor(red: 0.018, green: 0.028, blue: 0.055, alpha: 1)
let cyan = CGColor(red: 0.36, green: 0.80, blue: 0.99, alpha: 1)
let peach = CGColor(red: 1, green: 0.59, blue: 0.43, alpha: 1)
let dim = CGColor(red: 0.47, green: 0.53, blue: 0.68, alpha: 1)
func fill(_ color: CGColor, _ x: CGFloat,_ y: CGFloat,_ w: CGFloat,_ h: CGFloat) {
    ctx.setFillColor(color); ctx.fill(CGRect(x:x, y:y, width:w, height:h))
}
fill(bg,0,0,1024,1024)
for top in [true, false] {
    ctx.saveGState()
    if !top { ctx.translateBy(x: 0,y: 1024); ctx.scaleBy(x: 1,y:-1) }
    let ink = top ? peach : dim
    ctx.setFillColor(ink)
    ctx.addPath(CGPath(roundedRect:CGRect(x:108,y:538,width:770,height:333),cornerWidth:148,cornerHeight:148,transform:nil))
    ctx.fillPath()
    fill(ink,108,538,153,163)
    fill(ink,267,798,380,73)
    ctx.setFillColor(bg)
    ctx.addPath(CGPath(roundedRect:CGRect(x:261,y:390,width:735,height:408),cornerWidth:82,cornerHeight:82,transform:nil))
    ctx.fillPath()
    fill(bg,653,788,280,125)
    fill(ink,670,798,92,73)
    fill(cyan,779,798,102,73)
    ctx.restoreGState()
}
fill(cyan,108,452,153,120)
let points = [(571,720),(765,612),(765,404),(571,297),(378,404),(378,612),(571,720)]
ctx.setStrokeColor(cyan); ctx.setLineWidth(38); ctx.setLineJoin(.round); ctx.setLineCap(.round)
for (idx,p) in points.enumerated() {
    let pt = CGPoint(x:p.0,y:p.1)
    if idx == 0 { ctx.move(to: pt) } else { ctx.addLine(to: pt) }
}
ctx.strokePath()
ctx.move(to: CGPoint(x:378,y:612));ctx.addLine(to:CGPoint(x:571,y:507))
ctx.addLine(to:CGPoint(x:765,y:612));ctx.move(to:CGPoint(x:571,y:507))
ctx.addLine(to:CGPoint(x:571,y:297));ctx.strokePath()
let out = URL(fileURLWithPath: "Assets.xcassets/AppIcon.appiconset/LCARS.png")
let dest = CGImageDestinationCreateWithURL(out as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(dest,ctx.makeImage()!,nil)
precondition(CGImageDestinationFinalize(dest))
