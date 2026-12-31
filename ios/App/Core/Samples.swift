import Foundation

enum Samples {
    /// 离线时没有人能听：按住时，由这些虚构的句子代替说话。
    static let sentences = [
        "第一次一个人爬上了山顶",
        "和老朋友去了一趟泉州",
        "学会弹一首完整的吉他曲",
        "给外婆做了一顿饭",
        "跑完了人生第一个十公里",
        "在海边等到了一次日落",
    ]

    /// 离线时那块还空着的地
    static let waiting = [Item(id: -200, title: "一个人去看一次海", note: "虚构的演示内容。", status: "open")]

    /// 连不上服务时的虚构内容
    static func items(year: Int) -> [Item] {
        [("读完了一本很厚的书", "02-11"), ("学会了自由泳", "05-20"), ("陪爸爸去看了日出", "08-03"), ("给阳台种满了花", "10-18")]
            .enumerated()
            .map { Item(id: -100 - $0, title: $1.0, note: "虚构的演示内容。", completed_on: "\(year)-\($1.1)") }
    }
}
