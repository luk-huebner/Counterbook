// On-device booklet reader. Uses the text recogniser built into macOS.
// Nothing is sent anywhere and nothing is written to disk.
//
// usage: reader <image>    -> JSON on stdout
//        reader --serve    -> stays in memory: 4-byte length + image on stdin, 4-byte length + JSON on stdout
//
// The program only transcribes. It returns every reading of every cell, so the
// caller can see when several looks at the same handwriting disagree.

import CoreGraphics
import CoreImage
import Foundation
import ImageIO
import Vision

// MARK: - geometry

struct P { var x: Double; var y: Double }

/// Where a date begins and ends inside a longer line of text.
struct Inner { let a: Int; let tl: P, tr: P, br: P, bl: P }
struct Tok {
  let s: String
  let c: Double
  let alts: [String]
  let tl: P, tr: P, br: P, bl: P
  var inner: [Inner] = []
  var left: Double { (tl.x + bl.x) / 2 }
  var right: Double { (tr.x + br.x) / 2 }
  var cx: Double { (tl.x + tr.x + br.x + bl.x) / 4 }
  var cy: Double { (tl.y + tr.y + br.y + bl.y) / 4 }
  var ly: Double { (tl.y + bl.y) / 2 }
  var w: Double { hypot(tr.x - tl.x, tr.y - tl.y) }
  var h: Double { hypot(bl.x - tl.x, bl.y - tl.y) }
  var low: String { s.lowercased() }
}

struct Box { var x: Double; var y: Double; var w: Double; var h: Double }

func median(_ a: [Double]) -> Double { if a.isEmpty { return 0 }; let s = a.sorted(); return s[s.count / 2] }

// MARK: - image

let ci = CIContext(options: [.useSoftwareRenderer: false])

func loadImage(_ data: Data) -> CGImage? {
  guard var im = CIImage(data: data, options: [.applyOrientationProperty: true]) else { return nil }
  let longest = max(im.extent.width, im.extent.height)
  if longest > 3000 { let k = 3000 / longest; im = im.transformed(by: CGAffineTransform(scaleX: k, y: k), highQualityDownsample: true) }
  return ci.createCGImage(im, from: im.extent, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
}

func rotated(_ im: CGImage, _ quarter: Int) -> CGImage {
  if quarter % 4 == 0 { return im }
  let o: CGImagePropertyOrientation = [1: .right, 2: .down, 3: .left][quarter % 4]!
  let c = CIImage(cgImage: im).oriented(o)
  return ci.createCGImage(c, from: c.extent, format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))!
}

final class Gray {
  let w: Int, h: Int
  let p: [UInt8]
  init(_ im: CGImage) {
    let W = im.width, H = im.height
    var buf = [UInt8](repeating: 0, count: W * H)
    buf.withUnsafeMutableBytes { b in
      let c = CGContext(data: b.baseAddress, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
      c.draw(im, in: CGRect(x: 0, y: 0, width: W, height: H))
    }
    w = W; h = H; p = buf
  }
  @inline(__always) func at(_ x: Double, _ y: Double) -> Double {
    let xi = Int(x.rounded()), yi = Int(y.rounded())
    if xi < 0 || yi < 0 || xi >= w || yi >= h { return -1 }
    return Double(p[yi * w + xi])
  }
  /// Share of clearly darker pixels inside a box, without its rim where the ruled lines are.
  func ink(_ b: Box) -> Double {
    let x0 = max(0, Int(b.x + b.w * 0.08)), y0 = max(0, Int(b.y + b.h * 0.16)), x1 = min(w, Int(b.x + b.w * 0.92)), y1 = min(h, Int(b.y + b.h * 0.84))
    if x1 - x0 < 8 || y1 - y0 < 8 { return 0 }
    var count = [Int](repeating: 0, count: 256), n = 0
    for y in y0..<y1 { for x in x0..<x1 { count[Int(p[y * w + x])] += 1; n += 1 } }
    var half = 0, paper = 255
    for v in 0..<256 { half += count[v]; if half >= n / 2 { paper = v; break } }
    return Double(count[0..<max(1, paper * 7 / 10)].reduce(0, +)) / Double(n)
  }
  /// How crisp the darkest strokes inside a box are: strongest gradients divided by contrast.
  func sharpness(_ b: Box, _ d: Int) -> Double { // d = pixels to either side, more in larger photos
    let x0 = max(d, Int(b.x)), y0 = max(d, Int(b.y)), x1 = min(w - d - 1, Int(b.x + b.w)), y1 = min(h - d - 1, Int(b.y + b.h))
    if x1 - x0 < 8 || y1 - y0 < 8 { return 0 }
    var grads: [Int] = [], lo = 255, hi = 0
    grads.reserveCapacity((x1 - x0) * (y1 - y0))
    for y in y0..<y1 { for x in x0..<x1 {
      let v = Int(p[y * w + x]); lo = min(lo, v); hi = max(hi, v)
      let gx = abs(Int(p[y * w + x + d]) - Int(p[y * w + x - d])), gy = abs(Int(p[(y + d) * w + x]) - Int(p[(y - d) * w + x]))
      grads.append(max(gx, gy))
    } }
    grads.sort()
    let top = grads[(grads.count * 99) / 100]
    return hi - lo < 12 ? 0 : Double(top) / Double(hi - lo)
  }
}

// MARK: - recognition

func recognise(_ im: CGImage, guided: Bool) -> [Tok] {
  let r = VNRecognizeTextRequest()
  r.recognitionLevel = .accurate
  r.usesLanguageCorrection = guided
  r.recognitionLanguages = ["de-DE", "fr-FR", "it-IT"]
  let t0 = Date()
  do { try VNImageRequestHandler(cgImage: im, options: [:]).perform([r]) } catch { return [] }
  if ProcessInfo.processInfo.environment["TIMES"] != nil { FileHandle.standardError.write("pass \(im.width)x\(im.height) guided \(guided) lines \(r.results?.count ?? 0) \(Int(Date().timeIntervalSince(t0) * 1000)) ms\n".data(using: .utf8)!) }
  let W = Double(im.width), H = Double(im.height)
  func p(_ q: CGPoint) -> P { P(x: Double(q.x) * W, y: (1 - Double(q.y)) * H) }
  return (r.results ?? []).compactMap { o in
    let c = o.topCandidates(3)
    guard let f = c.first else { return nil }
    let n = f.string as NSString
    let inner: [Inner] = fullDate.matches(in: f.string, range: NSRange(location: 0, length: n.length)).compactMap { m in
      guard m.range.length < n.length - 2, let r = Range(m.range, in: f.string), let b = try? f.boundingBox(for: r) else { return nil }
      return Inner(a: m.range.location, tl: p(b.topLeft), tr: p(b.topRight), br: p(b.bottomRight), bl: p(b.bottomLeft))
    }
    return Tok(s: f.string, c: Double(f.confidence), alts: c.dropFirst().map { $0.string }, tl: p(o.topLeft), tr: p(o.topRight), br: p(o.bottomRight), bl: p(o.bottomLeft), inner: inner)
  }
}

/// Cuts a cell out, stretches it and optionally leans it, so that each pass sees the handwriting differently.
func view(_ im: CGImage, _ b: Box, _ kx: Double, _ ky: Double, _ lean: Double) -> CGImage? {
  let r = CGRect(x: b.x, y: b.y, width: b.w, height: b.h).integral.intersection(CGRect(x: 0, y: 0, width: im.width, height: im.height))
  guard r.width > 4, r.height > 4, let cut = im.cropping(to: r) else { return nil }
  let pad = 14.0
  let w = Int(Double(cut.width) * kx + 2 * pad), h = Int(Double(cut.height) * ky + 2 * pad)
  guard let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
  // pad with the paper colour found in the corner of the cell
  var px = [UInt8](repeating: 240, count: 4)
  if let one = cut.cropping(to: CGRect(x: 3, y: 3, width: 1, height: 1)), let k = CGContext(data: &px, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) { k.draw(one, in: CGRect(x: 0, y: 0, width: 1, height: 1)) }
  c.setFillColor(CGColor(srgbRed: CGFloat(px[0]) / 255, green: CGFloat(px[1]) / 255, blue: CGFloat(px[2]) / 255, alpha: 1))
  c.fill(CGRect(x: 0, y: 0, width: w, height: h))
  c.interpolationQuality = .high
  c.concatenate(CGAffineTransform(a: 1, b: 0, c: lean, d: 1, tx: pad - lean * Double(h) / 2, ty: pad))
  c.draw(cut, in: CGRect(x: 0, y: 0, width: Double(cut.width) * kx, height: Double(cut.height) * ky))
  return c.makeImage()
}

struct Reading { let s: String; let c: Double; var json: [String: Any] { ["s": s, "c": c] } }

func joined(_ t: [Tok]) -> Reading? {
  if t.isEmpty { return nil }
  let o = t.sorted { abs($0.cy - $1.cy) > max($0.h, $1.h) * 0.6 ? $0.cy < $1.cy : $0.left < $1.left }
  return Reading(s: o.map { $0.s }.joined(separator: " ¦ "), c: o.map { $0.c }.reduce(0, +) / Double(o.count))
}

/// One look at one cell: how far it is stretched and leaned, and whether the recogniser may correct spelling.
struct Look { let kx: Double; let ky: Double; let lean: Double; let guided: Bool
  init(_ kx: Double, _ ky: Double, _ lean: Double = 0, guided: Bool = false) { self.kx = kx; self.ky = ky; self.lean = lean; self.guided = guided } }
let dateLooks = [Look(1.5, 1.5), Look(2, 1.4), Look(3, 2), Look(4, 2.2), Look(2, 2, 0.2), Look(3, 2, 0.25), Look(2, 2, guided: true)]
let textLooks = [Look(2, 2, guided: true), Look(1.6, 1.6), Look(3, 2.4, guided: true)]
let nameLooks = [Look(2, 2), Look(3, 2.2)], townLooks = [Look(2, 2), Look(1.5, 1.5)], sexLooks = [Look(3, 3), Look(2, 2), Look(4, 4), Look(3, 3, 0.2)], noteLooks = [Look(1.6, 1.6), Look(2, 2, guided: true)]

/// Two page-wide passes that agree on a printed or clearly written name are enough; every further line costs time.
func settled(_ page: [Reading]) -> Bool {
  func norm(_ r: Reading) -> String { r.s.lowercased().filter { $0.isLetter && $0.isASCII || $0.isNumber || $0 == "¦" } }
  return page.count > 1 && norm(page[0]) == norm(page[1]) && page[0].s.components(separatedBy: " ¦ ")[0].filter { $0.isLetter }.count >= 5
}
func allSame(_ r: [Reading]) -> Bool { let n = r.map { $0.s.lowercased().filter { $0.isLetter || $0.isNumber } }; return n.count > 2 && n.allSatisfy { $0 == n[0] } }
/// Do these looks at a date all say the same complete date?
func sameDate(_ r: [Reading]) -> Bool {
  let l = r.map { $0.s.components(separatedBy: " ¦ ")[0] }, d = l.map { $0.filter { $0.isNumber } }
  return l.count > 3 && d.allSatisfy { $0 == d[0] } && l.allSatisfy { $0.range(of: #"^\D*\d{1,2}\s?[.,/]\s?\d{1,2}\s?[.,/]\s?(\d\d|\d{4})\D*$"#, options: .regularExpression) != nil }
}

/// Reads many cells in few passes: the cut-outs are stacked on sheets, and each line is given back to the cell it lies in.
func readCells(_ im: CGImage, _ jobs: [(box: Box, look: Look)], _ k: Double) -> (readings: [Reading?], passes: Int) {
  var out = [Reading?](repeating: nil, count: jobs.count), passes = 0
  for guided in [false, true] {
    var sheet: [(i: Int, cell: CGImage)] = [], height = 0
    let gap = 26, most = 1900
    func flush() {
      if sheet.isEmpty { return }
      let w = sheet.map { $0.cell.width }.max()! + 2 * gap, h = height + gap
      if let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) {
        c.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: w, height: h))
        var y = gap, spans: [(i: Int, a: Double, b: Double)] = []
        for s in sheet { c.draw(s.cell, in: CGRect(x: gap, y: h - y - s.cell.height, width: s.cell.width, height: s.cell.height)); spans.append((s.i, Double(y) - 6, Double(y + s.cell.height) + 6)); y += s.cell.height + gap }
        if let all = c.makeImage() {
          let toks = recognise(all, guided: guided)
          passes += 1
          for s in spans { out[s.i] = joined(toks.filter { $0.cy > s.a && $0.cy < s.b }) }
        }
      }
      sheet = []; height = 0
    }
    for (i, j) in jobs.enumerated() where j.look.guided == guided {
      guard let cell = view(im, j.box, j.look.kx / k, j.look.ky / k, j.look.lean) else { continue }
      if height + cell.height + gap > most { flush() }
      sheet.append((i, cell)); height += cell.height + gap
    }
    flush()
  }
  return (out, passes)
}

// MARK: - layout

let unruled = 8.0 // a printed line scores about 20, letters standing one below the other 5
/// A near-vertical ruled line: x = x0 + s * (y - y0)
struct VLine { var x0: Double; var y0: Double; var s: Double; var score: Double
  func x(_ y: Double) -> Double { x0 + s * (y - y0) } }

func fitVertical(_ g: Gray, x: Double, y: Double, len: Double, lean: Double, k: Double) -> VLine {
  var best = VLine(x0: x, y0: y, s: lean, score: -1)
  let off = 3 * k, step = 4 * k, n = Int(len / step)
  if n < 12 { return best }
  var d = -12 * k
  while d <= 12 * k {
    var s = lean - 0.07
    while s <= lean + 0.07 {
      var sum = 0.0, cnt = 0
      for i in 0..<n {
        let yy = y + Double(i) * step, xx = x + d + s * Double(i) * step
        let m = g.at(xx, yy), a = g.at(xx - off, yy), b = g.at(xx + off, yy)
        if m < 0 || a < 0 || b < 0 { continue }
        sum += min(22, max(-6, (a + b) / 2 - m)); cnt += 1
      }
      if cnt > n * 2 / 3 { let sc = sum / Double(cnt); if sc > best.score { best = VLine(x0: x + d, y0: y, s: s, score: sc) } }
      s += 0.0025
    }
    d += 1 * k
  }
  return best
}

/// Is `word` in the text, give or take a letter or two? Small print is the first thing a soft photo spoils.
func has(_ text: String, _ word: String) -> Bool {
  if text.contains(word) { return true }
  let t = Array(text), w = Array(word), allowed = w.count / 4
  if allowed == 0 || t.count < w.count - allowed { return false }
  var row = [Int](repeating: 0, count: t.count + 1)
  for (i, c) in w.enumerated() {
    var next = [i + 1]
    next.reserveCapacity(t.count + 1)
    for j in 1...t.count { next.append(min(row[j - 1] + (t[j - 1] == c ? 0 : 1), row[j] + 1, next[j - 1] + 1)) }
    row = next
  }
  return row.min()! <= allowed
}
func isDateHeader(_ t: Tok) -> Bool {
  if t.s.count > 34 || digits(t.s) > 0 { return false }
  return t.low.components(separatedBy: CharacterSet(charactersIn: "/|·•,")).contains { let l = $0.trimmingCharacters(in: CharacterSet(charactersIn: " :.")); return ["datum", "date", "data", "date given", "impfdatum", "date du vaccin", "datum der impfung"].contains(l) || (l.count < 7 && has(l, "datum")) }
}
func isVaccineHeader(_ t: Tok) -> Bool {
  let l = t.low
  if t.s.count > 60 { return false }
  return has(l, "impfstoff") || has(l, "handelsname") || has(l, "nom commercial") || has(l, "nome commerciale") || (l.hasPrefix("vacc") && l.contains("/"))
}
/// Words that head the vaccine column in other booklets. Elsewhere on a page they may be a title, so they only count next to a "Date".
func isVaccineWord(_ t: Tok) -> Bool {
  let l = t.low
  return t.s.count < 40 && ["vaccin", "vaccino", "vaccine", "impfung", "präparat", "produkt", "produit", "prodotto", "trade name", "brand name", "immunisation", "immunization"].contains { l.contains($0) }
}
func isStampHeader(_ t: Tok) -> Bool { let l = t.low; return t.s.count < 40 && (has(l, "stempel") || has(l, "timbre") || has(l, "timbro") || has(l, "unterschrift") || has(l, "signature") || has(l, "firma")) }
/// Anything printed in the head of a table, also its second and third line.
func isHeadWord(_ t: Tok) -> Bool { isDateHeader(t) || isVaccineHeader(t) || isVaccineWord(t) || isStampHeader(t) || ["batch", "ch.-b", "charge", "lot"].contains { t.low.contains($0) && t.s.count < 40 && digits(t.s) == 0 } }
/// A complete date somewhere in a line of text, and words that say a date is no vaccination.
let monthName = #"(?:jan|jän|gen|feb|fév|fev|mär|mar|mrz|apr|avr|mai|may|mag|jun|juin|giu|jul|juil|lug|aug|aoû|aou|ago|sep|set|okt|oct|ott|nov|dez|déc|dec|dic)\p{L}*"#
let fullDate = try! NSRegularExpression(pattern: #"(?<![\dA-Za-z])(?:(?:19|20)\d\d\s?[-–]\s?[01]\d\s?[-–]\s?[0-3]\d|[0-3]?\d\s?\.?\s?"# + monthName + #"\.?\s?(?:(?:19|20)\d\d|\d\d)|[\dOoIl|]{1,2}\s?[.,/:|-]\s?[\dOoIl|]{1,2}\s?[.,/:|-]\s?(?:[\dOoIl|SB]{4}|[\dOoIl|SB]{2}))(?![\dA-Za-z])"#, options: .caseInsensitive)
let aMonth = try! NSRegularExpression(pattern: #"(?<!\p{L})"# + monthName, options: .caseInsensitive)
/// May this line be a date, perhaps a badly read one?
func isDateText(_ s: String) -> Bool { digits(s) >= 2 && digitish(s) >= 3 && (s.count <= 14 || (s.count <= 20 && aMonth.firstMatch(in: s, range: NSRange(location: 0, length: (s as NSString).length)) != nil)) }
let otherDates = #"\b(exp|verf\w*|verw\w*|geb\w*|born|birth|n[ée]e?|naiss\w*|nat[oa]|nasc\w*|gedruckt|imprim\w*|stampat\w*|printed|g[üu]ltig|valid\w*|valable|bis|until|jusqu\w*|n[äa]chst\w*|next|prochain\w*|prossim\w*|stand|f[äa]llig)\b"#
func isFooter(_ t: Tok) -> Bool { let l = t.low; return l.contains("fictional") || l.contains("not a real document") || l.contains("start hack") }
func digitish(_ s: String) -> Int { s.filter { "0123456789lI|/JOoSBZbgq?".contains($0) }.count }
func digits(_ s: String) -> Int { s.filter { $0.isNumber }.count }

// MARK: - person page

enum Field: String { case name, firstName, birth, sex, address, allergies, remarks }
func personLabel(_ t: Tok) -> Field? {
  let l = t.low.trimmingCharacters(in: CharacterSet(charactersIn: " :."))
  if l.contains("allergi") { return .allergies }
  if l.contains("bemerkungen") || l.contains("remarques") || l.contains("osservazioni") { return .remarks }
  // "Geburtsdatum / Date de naissance / Data di nascita": the first language is enough
  let first = l.hasPrefix("nato/a") ? "nato il" : l.components(separatedBy: CharacterSet(charactersIn: "/|·•"))[0].trimmingCharacters(in: CharacterSet(charactersIn: " :.,"))
  switch first {
  case "name", "nom", "cognome", "nachname", "familienname", "nom de famille", "surname", "last name", "family name": return .name
  case "vorname", "vornamen", "prénom", "prénoms", "prenom", "nome", "first name", "given name", "given names": return .firstName
  case "geburtsdatum", "geburtstag", "geb.-datum", "geb. datum", "geboren am", "geb. am", "geboren", "geb", "date de naissance", "né(e) le", "né le", "née le", "data di nascita", "nato il", "nata il", "date of birth", "born": return .birth
  case "geschlecht", "sexe", "sesso", "sex", "gender": return .sex
  case "adresse", "wohnadresse", "indirizzo", "address": return .address
  default: return nil
  }
}
/// "Meier Daniel, geb. 23.01.1981": printed records often name the birth date within a line.
let bornInLine = try! NSRegularExpression(pattern: #"(?:\bgeb(?:oren|urtsdatum|\.)?(?:\s+am)?|\bn[ée]\(?e?\)?\s+le|date\s+de\s+naissance|data\s+di\s+nascita|\bnat[oa](?:/a)?\s+il|\bborn(?:\s+on)?|date\s+of\s+birth|\bdob)\W{0,4}$"#, options: .caseInsensitive)

// MARK: - which way is up

/// The recogniser reads text in any direction and says where each line begins. That tells how the photo lies.
/// quarter = clockwise quarter turns the photo needs; tilt = how far the writing then still leans clockwise, in degrees.
func direction(_ toks: [Tok]) -> (quarter: Int, tilt: Double) {
  let t = toks.filter { $0.s.count > 3 && $0.c >= 0.3 }.map { (a: atan2($0.tr.y - $0.tl.y, $0.tr.x - $0.tl.x) * 180 / .pi, w: $0.w) }
  var sum = [0.0, 0, 0, 0]
  for x in t { sum[(Int((x.a / 90).rounded()) + 4) % 4] += x.w }
  let way = sum.indices.max { sum[$0] < sum[$1] }!
  let rest = t.map { x -> (a: Double, w: Double) in var a = x.a - Double(way) * 90; if a < -180 { a += 360 }; return (a, x.w) }.filter { abs($0.a) < 45 }.sorted { $0.a < $1.a }
  let half = rest.reduce(0) { $0 + $1.w } / 2
  var run = 0.0, tilt = 0.0
  for x in rest { run += x.w; if run >= half { tilt = x.a; break } }
  return ((4 - way) % 4, tilt)
}

/// Turns the photo back by the angle the writing leans, and the text already found with it.
func levelled(_ im: CGImage, _ toks: [Tok], _ deg: Double) -> (CGImage, [Tok]) {
  let a = deg * .pi / 180, w = Double(im.width), h = Double(im.height)
  let W = (abs(w * cos(a)) + abs(h * sin(a))).rounded(.up), H = (abs(w * sin(a)) + abs(h * cos(a))).rounded(.up)
  guard let c = CGContext(data: nil, width: Int(W), height: Int(H), bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return (im, toks) }
  c.setFillColor(CGColor(srgbRed: 0.5, green: 0.5, blue: 0.5, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: W, height: H))
  c.interpolationQuality = .high
  c.translateBy(x: W / 2, y: H / 2); c.rotate(by: a)
  c.draw(im, in: CGRect(x: -w / 2, y: -h / 2, width: w, height: h))
  guard let out = c.makeImage() else { return (im, toks) }
  func m(_ q: P) -> P { let x = q.x - w / 2, y = q.y - h / 2; return P(x: x * cos(a) + y * sin(a) + W / 2, y: y * cos(a) - x * sin(a) + H / 2) }
  return (out, toks.map { Tok(s: $0.s, c: $0.c, alts: $0.alts, tl: m($0.tl), tr: m($0.tr), br: m($0.br), bl: m($0.bl), inner: $0.inner.map { Inner(a: $0.a, tl: m($0.tl), tr: m($0.tr), br: m($0.br), bl: m($0.bl)) }) })
}

/// The part of the photo with writing in it, if the booklet is small in the picture.
func writing(_ toks: [Tok], _ im: CGImage) -> CGRect? {
  let t = toks.filter { $0.s.count > 1 && $0.c >= 0.3 }, W = Double(im.width), H = Double(im.height)
  if t.count < 6 { return nil }
  let x0 = t.map { min($0.tl.x, $0.bl.x) }.min()!, x1 = t.map { max($0.tr.x, $0.br.x) }.max()!, y0 = t.map { min($0.tl.y, $0.tr.y) }.min()!, y1 = t.map { max($0.bl.y, $0.br.y) }.max()!
  let mx = (x1 - x0) * 0.07 + 20, my = (y1 - y0) * 0.1 + 20
  let r = CGRect(x: x0 - mx, y: y0 - my, width: x1 - x0 + 2 * mx, height: y1 - y0 + 2 * my).intersection(CGRect(x: 0, y: 0, width: W, height: H)).integral
  return r.width * r.height < W * H * 0.75 ? r : nil
}

// MARK: - one photo

struct Table { let d: P; let v: P; let s: P; let slope: Double; let headH: Double; var title: String; var l0: VLine; var l1: VLine; var l2: VLine; let colW: Double }

struct Row { var y: Double; var dateToks: [Tok]; var noteToks: [Tok]; var vacToks: [Tok] }
func inColumn(_ t: Tok, _ a: VLine, _ b: VLine) -> Bool { t.cx > a.x(t.cy) && t.cx < b.x(t.cy) }

final class Page {
  let started = Date()
  var image: CGImage, plain: [Tok], guided: [Tok] = []
  var angle = 0.0 // clockwise turn that makes the photo upright
  let off: P // where the part that is read begins in the upright photo
  let full: (w: Int, h: Int)
  let g: Gray, W: Double, H: Double
  let k: Double // photos from phones are larger than the sample scans
  let apart: Int
  var passes = 0
  var jobs: [(box: Box, look: Look)] = []

  init(_ photo: CGImage) {
    image = photo
    plain = recognise(image, guided: false); passes = 1
    let way = direction(plain)
    if way.quarter != 0 { image = rotated(image, way.quarter); angle = Double(way.quarter) * 90; plain = recognise(image, guided: false); passes += 1 }
    let tilt = direction(plain).tilt
    if abs(tilt) > 1.2 { (image, plain) = levelled(image, plain, tilt); angle -= tilt }
    full = (image.width, image.height)
    if let r = writing(plain, image), let cut = image.cropping(to: r) { image = cut; off = P(x: r.minX, y: r.minY); plain = recognise(image, guided: false); passes += 1 } else { off = P(x: 0, y: 0) }
    guided = recognise(image, guided: true); passes += 1
    g = Gray(image); W = Double(image.width); H = Double(image.height)
    k = max(1, max(W, H) / 1920); apart = max(1, Int(k.rounded()))
  }

  /// Cells are collected first and read together afterwards.
  func ask(_ b: Box, _ looks: [Look]) -> Range<Int> { let a = jobs.count; jobs += looks.map { (b, $0) }; return a..<jobs.count }
  func json(_ b: Box) -> [String: Double] { ["x": (b.x + off.x).rounded(), "y": (b.y + off.y).rounded(), "w": b.w.rounded(), "h": b.h.rounded()] }

  func buildTables() -> [Table] {
    let all = plain + guided, k = self.k
    var out: [Table] = []
    // the usual headings first, then any word for vaccine that stands right of a "Date" in the same line
    let heads = all.filter(isVaccineHeader) + all.filter { v in !isVaccineHeader(v) && isVaccineWord(v) && all.contains { d in isDateHeader(d) && d.left < v.left - 30 * k && v.left - d.left < 480 * k && abs(d.cy - v.cy) < v.h * 1.2 && !all.contains { $0.cx > d.right && $0.cx < v.left && abs($0.cy - (d.cy + v.cy) / 2) < v.h * 0.8 } } }.sorted { $0.left < $1.left }
    for v in heads {
      if out.contains(where: { hypot($0.v.x - v.left, $0.v.y - v.ly) < v.h * 2 }) { continue }
      let near = { (t: Tok) in abs(t.cy - v.cy) < max(v.h * 4, 60 * k) }
      let stamp = all.filter { isStampHeader($0) && $0.left > v.left + v.w * 0.6 && near($0) }.min { $0.left < $1.left }
      let date = all.filter { isDateHeader($0) && $0.left < v.left && v.left - $0.left < 480 * k && near($0) }.max { $0.left < $1.left }
      if let d = date, out.contains(where: { abs($0.d.x - d.left) < 40 * k && abs($0.v.y - v.ly) < v.h * 4 }) { continue }
      // the date column on the right: left to looseRows
      if date == nil, all.contains(where: { isDateHeader($0) && $0.left > v.right && $0.left - v.left < 480 * k && abs($0.cy - v.cy) < v.h * 1.5 }) { continue }
      let vW = stamp.map { $0.left - v.left } ?? (date.map { (v.left - $0.left) * 2.05 } ?? v.w * 1.45)
      let below = date != nil ? [] : all.filter { $0.cy > v.cy + v.h && $0.left > v.left - 480 * k && $0.right < v.left + 20 * k && fullDate.firstMatch(in: $0.s, range: NSRange(location: 0, length: ($0.s as NSString).length))?.range.length ?? 0 >= ($0.s as NSString).length - 2 }.map { $0.left }
      let dX = date?.left ?? (below.isEmpty ? v.left - vW * 0.49 : median(below))
      let dY = date?.ly ?? v.ly
      if v.left - dX < 30 * k { continue }
      let sX = stamp?.left ?? v.left + vW, sY = stamp?.ly ?? v.ly + (v.ly - dY) * 2
      let slope = (sY - dY) / max(1, sX - dX)
      // section title: the biggest line of text just above the header
      let title = all.filter { t in t.cy < v.cy - v.h * 1.5 && t.cy > v.cy - v.h * 9 && t.left > dX - 40 * k && t.left < sX && t.h > v.h * 1.05 && !isFooter(t) }.max { $0.h < $1.h }?.s ?? ""
      let gap = 8.0 * k, y0 = v.cy + v.h * 1.2
      let colW = v.left - dX, len = min(colW * 6.3, H - y0 - 10)
      var l1 = fitVertical(g, x: v.left - gap, y: y0, len: len, lean: -slope * 0.4, k: k)
      var l0 = fitVertical(g, x: dX - gap, y: y0, len: len, lean: l1.score > 1.5 ? l1.s : -slope * 0.4, k: k)
      var l2 = fitVertical(g, x: sX - gap, y: y0, len: len, lean: l1.score > 1.5 ? l1.s : -slope * 0.4, k: k)
      // neighbouring lines of one table lean almost equally; repair an outlier
      let ms = median([l0.s, l1.s, l2.s])
      for i in 0..<3 {
        let l = [l0, l1, l2][i]
        if abs(l.s - ms) > 0.035 || l.score < 0.8 {
          let x = [dX - gap, v.left - gap, sX - gap][i]
          let r = VLine(x0: x, y0: y0, s: ms, score: 0)
          if i == 0 { l0 = r } else if i == 1 { l1 = r } else { l2 = r }
        }
      }
      if max(l0.score, l1.score) < unruled {
        let c = all.filter { $0.cy > y0 && abs($0.left - dX) < colW * 0.5 && digits($0.s) >= 4 && $0.s.count <= 14 }, my = c.map { $0.cy }.reduce(0, +) / Double(max(1, c.count)), mx = c.map { $0.left }.reduce(0, +) / Double(max(1, c.count))
        let spread = c.map { pow($0.cy - my, 2) }.reduce(0, +), s = c.count < 3 || spread < 1 ? -slope : c.map { ($0.cy - my) * ($0.left - mx) }.reduce(0, +) / spread
        l0 = VLine(x0: dX - gap, y0: y0, s: s, score: 0); l1 = VLine(x0: v.left - gap, y0: y0, s: s, score: 0); if l2.score < unruled { l2 = VLine(x0: sX - gap, y0: y0, s: s, score: 0) }
      }
      out.append(Table(d: P(x: dX, y: dY), v: P(x: v.left, y: v.ly), s: P(x: sX, y: sY), slope: slope, headH: v.h, title: title, l0: l0, l1: l1, l2: l2, colW: colW))
    }
    return out
  }


  /// "20.09.2004Engerix-B": written so close together that the recogniser takes date and name for one line. Cut it where the ruled line runs.
  func parted(_ x: Tok, _ t: Table) -> [Tok] {
    let at = t.l1.x(x.cy)
    if let i = x.inner.first, i.a <= 2, x.cy > t.v.y + t.headH * 0.9, x.left > t.l0.x(x.cy) - t.colW * 0.3, x.left < at - t.colW * 0.3, i.tr.x < at + t.colW * 0.3 {
      let n = x.s as NSString, m = fullDate.firstMatch(in: x.s, range: NSRange(location: 0, length: n.length))!.range, rest = n.substring(from: m.location + m.length).trimmingCharacters(in: .whitespaces)
      return [Tok(s: n.substring(with: m), c: x.c, alts: [], tl: i.tl, tr: i.tr, br: i.br, bl: i.bl), Tok(s: rest, c: x.c, alts: [], tl: i.tr, tr: x.tr, br: x.br, bl: i.br)]
    }
    guard x.cy > t.v.y + t.headH * 0.9, x.cy < H, x.left > t.l0.x(x.cy) - t.colW * 0.3, x.left < at - t.colW * 0.3, x.right > at + t.colW * 0.15,
          let r = x.s.range(of: #"^\W{0,2}\d{1,4}(\s?[.,/|:-]\s?\d{1,4}){0,2}"#, options: .regularExpression) else { return [x] }
    let date = String(x.s[r]), name = String(x.s[r.upperBound...]).trimmingCharacters(in: .whitespaces)
    if digits(date) < 2 || name.filter({ $0.isLetter }).count < 2 { return [x] }
    let f = (at - x.left) / (x.right - x.left)
    func mid(_ a: P, _ b: P) -> P { P(x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f) }
    return [Tok(s: date, c: x.c, alts: [], tl: x.tl, tr: mid(x.tl, x.tr), br: mid(x.bl, x.br), bl: x.bl), Tok(s: name, c: x.c, alts: [], tl: mid(x.tl, x.tr), tr: x.tr, br: x.br, bl: mid(x.bl, x.br))]
  }

  /// Height of the printed rows, measured on the ruled lines themselves. Nil when they are too faint to tell.
  func ruledPitch(_ t: Table) -> Double? {
    let top = t.v.y + t.headH * 1.2, bottom = min(H - 8 * k, top + t.colW * 8)
    var found: [(y: Double, share: Double)] = []
    var y: Double = top
    while y < bottom {
      let a = t.l0.x(y) + 5 * k, b = t.l2.x(y) - 5 * k
      var best: Double = 0, turn: Double = -0.024
      while turn < 0.025 {
        var hit = 0, n = 0
        var x: Double = a
        while x < b {
          let yy: Double = y + (t.slope + turn) * (x - a)
          let m: Double = g.at(x, yy), o: Double = g.at(x, yy - 4 * k), u: Double = g.at(x, yy + 4 * k)
          if m >= 0, o >= 0, u >= 0 { n += 1; if (o + u) / 2 - m > 2.5 { hit += 1 } }
          x += 7 * k
        }
        if n > 20 { best = max(best, Double(hit) / Double(n)) }
        turn += 0.004
      }
      if best > 0.6 { if let l = found.last, y - l.y < t.colW * 0.2 { if best > l.share { found[found.count - 1] = (y, best) } } else { found.append((y, best)) } }
      y += k
    }
    var gaps: [Double] = []
    for i in 1..<max(1, found.count) where found.count > 1 { gaps.append(found[i].y - found[i - 1].y) }
    let fit = gaps.filter { $0 > t.colW * 0.3 && $0 < t.colW * 1.5 }, p = median(fit)
    return fit.filter { abs($0 - p) < p * 0.08 }.count >= 3 ? p : nil
  }

  func rows(of t: Table) -> (rows: [Row], pitch: Double) {
    let head = (plain + guided).filter { isHeadWord($0) && $0.cy > t.v.y - t.headH && $0.cy < t.v.y + t.headH * 3.6 && $0.left > t.d.x - 20 * k && $0.left < t.s.x + t.colW }
    let top = max(t.v.y + t.headH * 0.9, head.map { $0.cy + $0.h * 0.4 - t.slope * ($0.cx - t.v.x) }.max() ?? 0)
    func below(_ x: Tok) -> Bool { x.cy > top + t.slope * (x.cx - t.v.x) && !isFooter(x) }
    let dateCol = (plain + guided).filter { below($0) && inColumn($0, t.l0, t.l1) && $0.w < t.colW * 1.3 && $0.h < t.colW * 0.6 }
    let vacCol = (plain + guided).filter { below($0) && inColumn($0, t.l1, t.l2) }
    // anchors: lines in the date column with at least three digit-like characters
    var anchors: [(y: Double, toks: [Tok])] = []
    for d in dateCol.filter({ isDateText($0.s) }).sorted(by: { $0.cy < $1.cy }) {
      if let i = anchors.firstIndex(where: { abs($0.y - d.cy) < t.colW * 0.2 }) { anchors[i].toks.append(d) } else { anchors.append((d.cy, [d])) }
    }
    var gaps: [Double] = []
    for i in 1..<max(1, anchors.count) where anchors.count > 1 { gaps.append(anchors[i].y - anchors[i - 1].y) }
    // two complete dates one below the other are two entries, however wide the date column is
    func whole(_ i: Int) -> Bool { anchors[i].toks.contains { x in (fullDate.firstMatch(in: x.s, range: NSRange(location: 0, length: (x.s as NSString).length))?.range.length ?? 0) >= 6 } }
    let sure = gaps.indices.filter { whole($0) && whole($0 + 1) && gaps[$0] > t.colW * 0.3 }.map { gaps[$0] }
    let ruled = ruledPitch(t), usual = ruled ?? min(t.colW * 0.81, sure.min() ?? t.colW * 0.81)
    let good = gaps.filter { $0 > usual * 0.6 && $0 < usual * 1.5 }
    let pitch = good.count >= 3 ? median(good) : ruled ?? (good.isEmpty ? usual : median(good))
    if ProcessInfo.processInfo.environment["TIMES"] != nil { FileHandle.standardError.write("table \(t.title): ruled \(ruled ?? 0) usual \(t.colW * 0.81) anchors \(gaps.map { $0.rounded() }) → \(pitch)\n".data(using: .utf8)!) }
    // a second short line under a date ("1re dose", "1/2") is a note, not another row
    var keep: [(y: Double, toks: [Tok])] = []
    var last = 0
    for (i, a) in anchors.enumerated() { if let l = keep.last, a.y - l.y < pitch * 0.55, !(whole(i) && whole(last)) { continue } else { keep.append(a); last = i } }
    var rows = keep.map { Row(y: $0.y, dateToks: $0.toks, noteToks: [], vacToks: []) }
    func nearest(_ t2: Tok, _ lim: Double) -> Int? {
      let y = t2.cy - t.slope * (t2.cx - t.l0.x(t2.cy) - t.colW / 2)
      guard let i = rows.indices.min(by: { abs(rows[$0].y - y) < abs(rows[$1].y - y) }) else { return nil }
      return abs(rows[i].y - y) < pitch * lim ? i : nil
    }
    // text in the vaccine column without any date next to it still is an entry
    var orphans: [Tok] = []
    for v in vacCol { if nearest(v, 0.62) == nil { orphans.append(v) } }
    for o in orphans.sorted(by: { $0.cy < $1.cy }) where o.s.filter({ $0.isLetter }).count >= 2 {
      if nearest(o, 0.62) != nil { continue }
      let y = o.cy - t.slope * (o.cx - t.l0.x(o.cy) - t.colW / 2)
      rows.append(Row(y: y, dateToks: [], noteToks: [], vacToks: []))
    }
    rows.sort { $0.y < $1.y }
    for v in vacCol { if let i = nearest(v, 0.62) { rows[i].vacToks.append(v) } }
    for d in dateCol { if let i = nearest(d, 0.62), !rows[i].dateToks.contains(where: { $0.s == d.s && abs($0.cy - d.cy) < 2 }) {
      if abs(rows[i].y - d.cy) < t.colW * 0.14 { if digits(d.s) < 2 || digitish(d.s) < 3 { rows[i].dateToks.append(d) } } else if d.cy > rows[i].y { rows[i].noteToks.append(d) }
    } }
    return (rows, pitch)
  }

  func cells(_ t: Table, _ y: Double, _ pitch: Double, _ r: Row? = nil) -> (date: Box, vaccine: Box, x0: Double, x2: Double) {
    let half = pitch * 0.46
    var x0 = t.l0.x(y) + 3 * k, x1 = t.l1.x(y) - 1 * k
    let x2 = t.l2.x(y) - 1 * k
    if max(t.l0.score, t.l1.score) < unruled, let r = r { // no ruled lines to keep to
      if let a = r.dateToks.map({ min($0.tl.x, $0.bl.x) }).min() { x0 = min(x0, a - 5 * k) }
      if let b = r.dateToks.map({ max($0.tr.x, $0.br.x) }).max() { x1 = max(x1, b + 3 * k) }
      if let c = r.vacToks.map({ min($0.tl.x, $0.bl.x) }).min() { x1 = min(x1, c - 3 * k) }
    }
    let vy = y + t.slope * ((x1 + x2) / 2 - (x0 + x1) / 2)
    return (Box(x: x0, y: max(0, y - half * 0.82), w: x1 - x0 + 6 * k, h: half * 1.64), Box(x: x1 - 2 * k, y: max(0, vy - half * 1.05), w: x2 - x1, h: half * 2.1), x0, x2)
  }

  /// The printed rows all have one height. A row position with ink on it but no row yet becomes a row,
  /// so that no entry is dropped without a word when neither look at the whole page noticed it.
  func withForgotten(_ found: [Row], _ t: Table, _ pitch: Double) -> [Row] {
    var out = found
    let heads = (plain + guided).filter { isDateHeader($0) || isVaccineHeader($0) || isFooter($0) || (isHeadWord($0) && $0.cy < t.v.y + t.headH * 3.6) }
    func ruled(_ y: Double) -> Bool { // does the line between the columns still run here?
      var sum = 0.0, n = 0
      for i in -10...10 { let yy = y + Double(i) * pitch * 0.04, x = t.l1.x(yy); var best = -20.0
        for d in -2...2 { let m = g.at(x + Double(d) * k, yy), a = g.at(x + Double(d - 4) * k, yy), b = g.at(x + Double(d + 4) * k, yy); if m >= 0, a >= 0, b >= 0 { best = max(best, (a + b) / 2 - m) } }
        sum += min(20, best); n += 1 }
      return sum / Double(n) > 3
    }
    func written(_ y: Double) -> Bool {
      if y + pitch * 0.4 > H || out.contains(where: { abs($0.y - y) < pitch * 0.6 }) || heads.contains(where: { abs($0.cy - y) < pitch * (isFooter($0) ? 0.7 : 0.45) && $0.right > t.d.x && $0.left < t.s.x }) { return false }
      let c = cells(t, y, pitch)
      return g.ink(c.date) > 0.004 || g.ink(c.vaccine) > 0.004
    }
    func add(_ y: Double) { out.append(Row(y: y, dateToks: [], noteToks: [], vacToks: [])) }
    let first = t.v.y + pitch * 0.72
    if found.isEmpty { var y = first; for _ in 0..<3 { if written(y), ruled(y) { add(y) }; y += pitch } } else {
      var y = found.first!.y - pitch
      while y > first - pitch * 0.3 { if written(y) { add(y) }; y -= pitch }
      for i in 1..<max(1, found.count) where found.count > 1 {
        let gap = found[i].y - found[i - 1].y, n = Int((gap / pitch).rounded())
        if n > 1 { for j in 1..<n { let y = found[i - 1].y + gap * Double(j) / Double(n); if written(y) { add(y) } } }
      }
      y = found.last!.y + pitch
      while ruled(y), written(y) { add(y); y += pitch }
    }
    return out.sorted { $0.y < $1.y }
  }


  var answers: [Reading?] = []
  func got(_ r: Range<Int>) -> [Reading] { r.compactMap { answers[$0] } }
  func readAsked() {
    let (a, n) = readCells(image, Array(jobs[answers.count...]), k)
    answers += a; passes += n
  }

  final class Cell {
    let r: Row, date: Box, vaccine: Box, x0: Double, x2: Double, page: [Reading]
    var d: [Range<Int>] = [], v: [Range<Int>] = []
    var left: Box?, leftPage: [Reading] = [], l: [Range<Int>] = [], far: (left: [Reading], right: [Reading]) = ([], []) // only for dates outside a table
    init(_ r: Row, _ c: (date: Box, vaccine: Box, x0: Double, x2: Double), _ page: [Reading]) { self.r = r; date = c.date; vaccine = c.vaccine; x0 = c.x0; x2 = c.x2; self.page = page }
  }

  // MARK: booklets with another layout

  /// Complete dates outside every table found above, column by column, each with the text to its left and to its right.
  /// Which side holds the vaccine, and whether it is a vaccination at all, is decided where the vaccine names are known.
  func looseRows(_ found: [(t: Table, pitch: Double, rows: [Cell])], _ fields: [Box]) -> [(pitch: Double, rows: [Cell])] {
    func taken(_ t: Tok) -> Bool {
      fields.contains { t.cx > $0.x - 10 * k && t.cx < $0.x + $0.w + 10 * k && t.cy > $0.y - 10 * k && t.cy < $0.y + $0.h + 10 * k }
        || found.contains { f in t.cy > f.t.v.y - f.pitch * 0.5 && t.cy < (f.rows.last?.r.y ?? f.t.v.y) + f.pitch * 1.5 && t.cx > f.t.l0.x(t.cy) - f.t.colW * 0.3 && t.cx < f.t.l2.x(t.cy) + f.t.colW * 1.2 }
    }
    func otherDate(_ s: String) -> Bool { s.lowercased().range(of: otherDates, options: .regularExpression) != nil }
    struct Spot { var t: Tok; var toks: [Tok]; var whole: Bool }
    var spots: [Spot] = [], words: [[Tok]] = [[], []]
    func add(_ t: Tok, _ whole: Bool) {
      if let i = spots.firstIndex(where: { abs($0.t.cy - t.cy) < max($0.t.h, t.h) * 0.6 && min($0.t.right, t.right) - max($0.t.left, t.left) > min($0.t.w, t.w) * 0.5 }) {
        spots[i].toks.append(t)
        if whole, !spots[i].whole { spots[i].t = t; spots[i].whole = true }
      } else { spots.append(Spot(t: t, toks: [t], whole: whole)) }
    }
    for (i, set) in [plain, guided].enumerated() {
      for t in set where !isFooter(t) {
        let n = t.s as NSString, len = Double(max(1, n.length))
        func text(_ a: Int, _ b: Int) -> String { n.substring(with: NSRange(location: a, length: b - a)).trimmingCharacters(in: .whitespaces) }
        func date(_ a: Int, _ b: Int) -> Tok {
          if a == 0, b == n.length { return t }
          if let i = t.inner.first(where: { $0.a == a }) { return Tok(s: text(a, b), c: t.c, alts: [], tl: i.tl, tr: i.tr, br: i.br, bl: i.bl) }
          func mid(_ p: P, _ q: P, _ f: Double) -> P { P(x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f) }
          return Tok(s: text(a, b), c: t.c, alts: [], tl: mid(t.tl, t.tr, Double(a) / len), tr: mid(t.tl, t.tr, Double(b) / len), br: mid(t.bl, t.br, Double(b) / len), bl: mid(t.bl, t.br, Double(a) / len))
        }
        var at = 0, last: Tok? = nil
        for m in fullDate.matches(in: t.s, range: NSRange(location: 0, length: n.length)) {
          let a = m.range.location, b = a + m.range.length, d = date(a, b)
          if otherDate(text(at, a)) || taken(d) { continue }
          if a > at { words[i].append(Tok(s: text(at, a), c: t.c, alts: [], tl: last?.tr ?? t.tl, tr: d.tl, br: d.bl, bl: last?.br ?? t.bl)) }
          add(d, b - a >= n.length - 2)
          at = b; last = d
        }
        if at < n.length { words[i].append(last.map { Tok(s: text(at, n.length), c: t.c, alts: [], tl: $0.tr, tr: t.tr, br: t.br, bl: $0.br) } ?? t) }
      }
      words[i] = words[i].filter { $0.s.filter { $0.isLetter }.count >= 2 }
    }
    if spots.isEmpty { return [] }
    let dw = median((spots.contains { $0.whole } ? spots.filter { $0.whole } : spots).map { $0.t.w })
    let wide = plain.filter { $0.w > 100 * k }, slope = wide.isEmpty ? 0 : median(wide.map { ($0.tr.y - $0.tl.y) / max(1, $0.tr.x - $0.tl.x) })
    func sameLine(_ a: Tok, _ b: Tok) -> Bool { abs(a.cy - b.cy - slope * (a.cx - b.cx)) < max(a.h, b.h) * 0.65 }
    // a word just before the date that says it is something else ("geb.", "EXP", "gültig bis")
    spots = spots.filter { s in !words[0].contains { $0.right < s.t.left + 4 * k && s.t.left - $0.right < dw * 1.2 && sameLine($0, s.t) && otherDate($0.s) } }
    var cols: [[Spot]] = []
    for s in spots.sorted(by: { $0.t.cy < $1.t.cy }) {
      if let i = cols.firstIndex(where: { abs($0.last!.t.left - s.t.left) < dw * 0.55 }) { cols[i].append(s) } else { cols.append([s]) }
    }
    func gaps(_ c: [Spot]) -> [Double] { var g: [Double] = []; for i in 1..<max(1, c.count) where c.count > 1 { g.append(c[i].t.cy - c[i - 1].t.cy) }; return g }
    // dates in the same column that are written or read less completely
    for i in cols.indices where cols[i].count > 1 {
      let p = median(gaps(cols[i])), top = cols[i].first!.t.cy - p * 1.5, bottom = cols[i].last!.t.cy + p * 1.5
      for t in plain + guided where t.cy > top && t.cy < bottom && digits(t.s) >= 3 && isDateText(t.s) && !taken(t) {
        guard let n = cols[i].min(by: { abs($0.t.cy - t.cy) < abs($1.t.cy - t.cy) }), abs(n.t.left - t.left) < dw * 0.35, t.w < dw * 1.5, !spots.contains(where: { abs($0.t.cy - t.cy) < max($0.t.h, t.h) * 0.8 && $0.t.right > t.left && $0.t.left < t.right }) else { continue }
        let s = Spot(t: t, toks: [t], whole: true)
        spots.append(s); cols[i].append(s); cols[i].sort { $0.t.cy < $1.t.cy }
      }
    }
    // the first date of a line of dates: its left neighbour is what all of them belong to ("Tetanus | 1979 | 1981 | 1990")
    func first(_ s: Spot) -> Spot {
      guard let p = spots.filter({ $0.t.right < s.t.left + dw * 0.1 && sameLine($0.t, s.t) }).max(by: { $0.t.right < $1.t.right }), s.t.left - p.t.right < dw * 1.1,
            !words[0].contains(where: { $0.cx > p.t.right && $0.cx < s.t.left && sameLine($0, s.t) }) else { return s }
      return first(p)
    }
    var out: [(pitch: Double, rows: [Cell])] = []
    for c in cols {
      let h = median(c.map { $0.t.h }), g = gaps(c).filter { $0 > h * 1.1 }, pitch = g.isEmpty ? h * 2.6 : min(median(g), h * 7)
      let y0 = c[0].t.cy, x0 = c[0].t.left, x1 = c[0].t.right
      if words[0].contains(where: { $0.cy < y0 - h * 0.6 && $0.cy > y0 - pitch * 2.2 && $0.cx > x0 - dw * 0.3 && $0.cx < x1 + dw * 0.3 && otherDate($0.s) }) { continue }
      var cells: [Cell] = []
      for (i, s) in c.enumerated() {
        let t = s.t, up = min(pitch * 0.46, i > 0 ? (t.cy - c[i - 1].t.cy) * 0.5 : 1e9), down = min(pitch * 0.46, i + 1 < c.count ? (c[i + 1].t.cy - t.cy) * 0.5 : 1e9)
        let date = Box(x: t.left - h * 0.35, y: max(0, t.cy - min(up, h * 1.1)), w: t.right - t.left + h * 0.7, h: min(up, h * 1.1) + min(down, h * 1.1))
        func side(_ a: Double, _ b: Double) -> (Box, [Reading]) {
          let y = t.cy + slope * ((a + b) / 2 - t.cx), box = Box(x: max(0, a), y: max(0, y - up), w: max(0, min(W, b) - max(0, a)), h: up + down)
          return (box, words.compactMap { joined($0.filter { $0.cx > box.x && $0.cx < box.x + box.w && abs($0.cy - t.cy - slope * ($0.cx - t.cx) - (down - up) / 2) < (up + down) / 2 }) })
        }
        let next = spots.filter { $0.t.left > t.right && sameLine($0.t, t) }.map { $0.t.left }.min() ?? 1e9
        let a = first(s).t, before = spots.filter { $0.t.right < a.left && sameLine($0.t, a) }.map { $0.t.right }.max() ?? -1e9
        let (rb, rp) = side(t.right + h * 0.2, min(t.right + dw * 2.8, next - h * 0.4)), (lb, lp) = side(max(a.left - dw * 2.8, before + h * 0.2), a.left - h * 0.2)
        let cell = Cell(Row(y: t.cy, dateToks: s.toks, noteToks: [], vacToks: []), (date, rb, date.x, rb.x + rb.w), rp)
        cell.left = lb; cell.leftPage = lp
        if h < dw * 0.4 { cell.far = (side(max(a.left - dw * 7, before + h * 0.2), a.left - h * 0.2).1, side(t.right + h * 0.2, min(t.right + dw * 5, next - h * 0.4)).1) }
        cells.append(cell)
      }
      out.append((pitch, cells))
    }
    return out
  }

  func read() -> [String: Any] {
    // --- first round: a few looks at everything
    var found: [(t: Table, pitch: Double, rows: [Cell])] = []
    let tables = buildTables()
    for t in tables { plain = plain.flatMap { parted($0, t) }; guided = guided.flatMap { parted($0, t) } }
    for t in tables {
      let (noticed, pitch) = rows(of: t)
      found.append((t, pitch, withForgotten(noticed, t, pitch).map { r in
        Cell(r, cells(t, r.y, pitch, r), [plain, guided].compactMap { set in joined(r.vacToks.filter { x in set.contains { $0.s == x.s && $0.cy == x.cy && $0.cx == x.cx } }) })
      }))
    }
    found.sort { $0.t.d.x < $1.t.d.x }
    var fields = personFields(found.map { $0.t.d.x })
    let loose = looseRows(found, fields.map { $0.box }), all = found.flatMap { $0.rows } + loose.flatMap { $0.rows }
    for c in all {
      c.d = [ask(c.date, Array(dateLooks[..<3]))]
      if !settled(c.page), c.vaccine.w > 20 * k { c.v = [ask(c.vaccine, Array(textLooks[..<2]))] }
      if let b = c.left, b.w > 20 * k, !settled(c.leftPage) { c.l = [ask(b, Array(textLooks[..<2]))] }
    }
    readAsked()
    // --- second round: more looks where the first ones did not agree
    for c in all {
      if !sameDate(c.r.dateToks.prefix(2).map { Reading(s: $0.s, c: $0.c) } + got(c.d[0])) { c.d.append(ask(c.date, Array(dateLooks[3...]))) }
      if let v = c.v.first, !allSame(c.page + got(v)) { c.v.append(ask(c.vaccine, Array(textLooks[2...]))) }
      if let l = c.l.first, let b = c.left, !allSame(c.leftPage + got(l)) { c.l.append(ask(b, Array(textLooks[2...]))) }
    }
    if let i = fields.firstIndex(where: { $0.name == "birth" }), !sameDate((fields[i].first.map { [$0] } ?? []) + got(fields[i].asked[0])) { fields[i].asked.append(ask(fields[i].box, Array(dateLooks[3...]))) }
    readAsked()

    // --- tables
    func row(_ x: Cell) -> [String: Any]? {
      let r = x.r, dr = r.dateToks.map { Reading(s: $0.s, c: $0.c) } + x.d.flatMap(got), vr = x.page + x.v.flatMap(got), lr = x.leftPage + x.l.flatMap(got)
      // a forgotten row that turns out to have no text at all is a stain
      if r.dateToks.isEmpty, r.vacToks.isEmpty, (dr + vr).allSatisfy({ $0.s.filter { $0.isLetter || $0.isNumber }.count < 2 }) || (dr + vr).contains(where: { let l = $0.s.lowercased(); return l.contains("real document") || l.contains("fictional") }) { return nil }
      let ink: Box = r.dateToks.max(by: { $0.w < $1.w }).map { Box(x: min($0.tl.x, $0.bl.x), y: min($0.tl.y, $0.tr.y), w: $0.w, h: max($0.h, 14 * k)) } ?? x.date
      func around(_ v: Box) -> Box { let top = min(x.date.y, v.y), a = min(x.x0, v.x), b = max(x.date.x + x.date.w, v.x + v.w); return Box(x: a - 4 * k, y: top, w: (x.left == nil ? x.x2 : b) - a + 8 * k, h: max(x.date.y + x.date.h, v.y + v.h) - top) }
      var js: [String: Any] = ["date": dr.map { $0.json }, "vaccine": vr.map { $0.json }, "notes": Array(Set(r.noteToks.map { $0.s })), "sharp": (g.sharpness(ink, apart) * 1000).rounded() / 1000,
                               "dateBox": json(x.date), "vaccineBox": json(x.vaccine), "rowBox": json(around(x.vaccine))]
      if let l = x.left { js["left"] = lr.map { $0.json }; js["leftBox"] = json(l); js["leftRowBox"] = json(around(l)); js["farLeft"] = x.far.left.map { $0.json }; js["farRight"] = x.far.right.map { $0.json } }
      return js
    }
    var outTables: [[String: Any]] = []
    for f in found {
      outTables.append(["title": f.t.title, "pitch": f.pitch.rounded(), "x": (f.t.d.x + off.x).rounded(), "y": (f.t.v.y + off.y).rounded(), "lineScores": [f.t.l0.score, f.t.l1.score, f.t.l2.score].map { ($0 * 10).rounded() / 10 }, "rows": f.rows.compactMap(row)])
    }
    for f in loose { outTables.append(["title": "", "loose": true, "pitch": f.pitch.rounded(), "x": (f.rows[0].date.x + off.x).rounded(), "y": (f.rows[0].date.y + off.y).rounded(), "rows": f.rows.compactMap(row)]) }
    let person = Dictionary(uniqueKeysWithValues: fields.map { f in (f.name, ["readings": (f.first.map { [$0] } ?? []).map { $0.json } + f.asked.flatMap(got).map { $0.json }, "box": json(f.box)] as [String: Any]) })
    /// How crisp the writing on the whole page is, also where no table was found.
    let crisp = plain.filter { $0.s.count > 3 }.map { t in g.sharpness(Box(x: min(t.tl.x, t.bl.x), y: min(t.tl.y, t.tr.y), w: t.w, h: max(t.h, 12 * k)), apart) }
    return [
      "width": full.w, "height": full.h, "angle": (angle * 100).rounded() / 100, "crisp": (median(crisp) * 1000).rounded() / 1000, "tables": outTables, "person": person,
      // lines that belong to nothing recognised above, so that a human can see nothing was dropped silently
      "lines": plain.filter { !isFooter($0) }.map { ["s": $0.s, "c": $0.c, "x": ($0.left + off.x).rounded(), "y": ($0.cy + off.y).rounded(), "w": $0.w.rounded(), "h": $0.h.rounded()] },
      "ms": Int(Date().timeIntervalSince(started) * 1000), "passes": passes,
    ]
  }

  func personFields(_ tables: [Double]) -> [(name: String, first: Reading?, asked: [Range<Int>], box: Box)] {
    var out: [(name: String, first: Reading?, asked: [Range<Int>], box: Box)] = []
    var seen: [Field: Tok] = [:]
    for t in plain + guided { if let f = personLabel(t), seen[f] == nil { seen[f] = t } }
    guard seen[.birth] != nil || (seen[.name] != nil && seen[.firstName] != nil) else {
      for t in plain + guided {
        let n = t.s as NSString
        for m in fullDate.matches(in: t.s, range: NSRange(location: 0, length: n.length)) {
          let before = n.substring(to: m.range.location)
          guard bornInLine.firstMatch(in: before, range: NSRange(location: 0, length: (before as NSString).length)) != nil, let i = t.inner.first(where: { $0.a == m.range.location }) else { continue }
          let h = hypot(i.bl.x - i.tl.x, i.bl.y - i.tl.y), x = min(i.tl.x, i.bl.x), y = min(i.tl.y, i.tr.y)
          let b = Box(x: x - h * 0.3, y: max(0, y - h * 0.3), w: max(i.tr.x, i.br.x) - x + h * 0.6, h: max(i.bl.y, i.br.y) - y + h * 0.6)
          return [("birth", Reading(s: n.substring(with: m.range), c: t.c), [ask(b, Array(dateLooks[..<3]))], b)]
        }
      }
      return []
    }
    let tableLeft = tables.filter { x in seen.values.allSatisfy { $0.left < x } }.min() ?? W
    let ys = [Field.name, .firstName, .birth, .sex, .address].compactMap { seen[$0]?.cy }
    var gaps: [Double] = []; for i in 1..<max(1, ys.count) where ys.count > 1 { gaps.append(ys[i] - ys[i - 1]) }
    let pitch = gaps.isEmpty ? 74 * k : median(gaps)
    let slope: Double = { let l = plain.filter { $0.w > 200 * k && $0.left < tableLeft }; return l.isEmpty ? 0 : median(l.map { ($0.tr.y - $0.tl.y) / max(1, $0.tr.x - $0.tl.x) }) }()
    let labelRight = [Field.name, .firstName, .birth, .sex, .address].compactMap { seen[$0]?.right }.max() ?? 0
    let pageRight = min(W, tableLeft - 60 * k)
    // in some booklets one writes on a line well below the printed word
    let values: [Tok] = plain.filter { (t: Tok) -> Bool in t.left > labelRight && t.left < (labelRight + pageRight) / 2 && t.cx < pageRight && personLabel(t) == nil && !isFooter(t) }
    var drops: [Double] = []
    for f in [Field.name, .firstName, .birth, .sex, .address] {
      guard let l = seen[f] else { continue }
      var d: Double? = nil
      for v in values {
        let x: Double = v.cy - l.cy - slope * (v.cx - l.cx)
        if x > -0.35 * pitch, x < 0.65 * pitch, abs(x) < abs(d ?? pitch) { d = x }
      }
      if let d = d { drops.append(d) }
    }
    let usualDrop = median(drops), drop: Double = drops.count >= 3 && abs(usualDrop) > pitch * 0.16 ? usualDrop : 0
    func valueBox(_ t: Tok, _ line: Double) -> Box {
      let x = labelRight + 18 * k
      let y = t.cy + drop + line * pitch + slope * (x + (pageRight - x) * 0.3 - t.cx)
      return Box(x: x, y: max(0, y - pitch * 0.62), w: max(40, pageRight - x), h: pitch * 0.98)
    }
    func inside(_ b: Box) -> [Tok] { plain.filter { $0.cx > b.x && $0.cx < b.x + b.w && $0.cy > b.y && $0.cy < b.y + b.h && personLabel($0) == nil && !isFooter($0) } }
    for f in [Field.name, .firstName, .birth, .sex, .address] {
      guard let t = seen[f] else { continue }
      var b = valueBox(t, 0)
      let first = inside(b)
      if let f0 = first.min(by: { $0.left < $1.left }), f != .sex { // tighten the window to the handwriting so it is enlarged properly
        let r = first.map { $0.right }.max()!, top = first.map { min($0.tl.y, $0.tr.y) }.min()!, bot = first.map { max($0.bl.y, $0.br.y) }.max()!
        b = Box(x: f0.left - 16 * k, y: top - 12 * k, w: r - f0.left + 34 * k, h: bot - top + 24 * k)
      }
      if f == .sex { b.w = 150 * k }
      out.append((f.rawValue, joined(first), [ask(b, f == .birth ? Array(dateLooks[..<3]) : f == .sex ? sexLooks : nameLooks)], b))
      if f == .address { let b2 = valueBox(t, 1); out.append(("address2", joined(inside(b2)), [ask(b2, townLooks)], b2)) }
    }
    for f in [Field.allergies, .remarks] {
      guard let t = seen[f] else { continue }
      let next = f == .allergies ? seen[.remarks] : nil
      let y0 = t.cy + t.h * 0.8, y1 = next.map { $0.cy - $0.h } ?? min(H, t.cy + pitch * 2.7)
      let b = Box(x: t.left - 6 * k, y: y0, w: pageRight - t.left, h: max(30, y1 - y0)), m = inside(b)
      out.append((f.rawValue, joined(m), m.isEmpty ? [] : [ask(b, noteLooks)], b))
    }
    return out
  }
}

// MARK: - main

func answer(_ data: Data) -> Data {
  autoreleasepool {
    guard let im = loadImage(data) else { return "{\"error\":\"unreadable-image\"}".data(using: .utf8)! }
    return try! JSONSerialization.data(withJSONObject: Page(im).read(), options: [.sortedKeys])
  }
}

let args = CommandLine.arguments
guard args.count > 1 else { FileHandle.standardError.write("usage: reader <image> | reader --serve\n".data(using: .utf8)!); exit(2) }
if args[1] == "--serve" {
  let input = FileHandle.standardInput, output = FileHandle.standardOutput
  // load the recogniser now, so that the first real photo is not slow
  if let c = CGContext(data: nil, width: 700, height: 160, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) {
    c.setFillColor(CGColor(gray: 1, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: 700, height: 160))
    c.setFillColor(CGColor(gray: 0, alpha: 1)); for i in 0..<9 { c.fill(CGRect(x: 40 + i * 60, y: 50, width: 14, height: 60)) }
    if let i = c.makeImage() { _ = recognise(i, guided: false); _ = recognise(i, guided: true) }
  }
  func take(_ n: Int) -> Data? { var d = Data(); while d.count < n { let x = input.readData(ofLength: n - d.count); if x.isEmpty { return nil }; d.append(x) }; return d }
  while let head = take(4) {
    let n = head.reduce(0) { $0 << 8 | Int($1) }
    guard n > 0, n < 64 << 20, let data = take(n) else { break }
    let a = answer(data)
    output.write(Data([UInt8(a.count >> 24 & 255), UInt8(a.count >> 16 & 255), UInt8(a.count >> 8 & 255), UInt8(a.count & 255)]) + a)
  }
  exit(0)
}
guard let data = args[1] == "-" ? FileHandle.standardInput.readDataToEndOfFile() : try? Data(contentsOf: URL(fileURLWithPath: args[1])) else { print("{\"error\":\"unreadable-image\"}"); exit(1) }
FileHandle.standardOutput.write(answer(data))
