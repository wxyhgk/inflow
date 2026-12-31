import AVKit
import SwiftUI

struct OpenedLamp {
    let item: Item
    let icon: String
    let center: CGPoint
    let radius: Double
}

/// 灯从树上放大成一整个画面，关掉时回到原来的位置。
struct LampDetail: View {
    let lamp: OpenedLamp
    let api: API
    let online: Bool // 连着服务才有诗句，才能点亮
    let theme: any Theme
    let onDid: (Item) -> Void
    let onClose: () -> Void
    @State private var open = false
    @State private var closing = false
    @Environment(\.accessibilityReduceMotion) private var still

    private var media: [Media] { lamp.item.media ?? [] }

    var body: some View {
        GeometryReader { space in
            let big = media.isEmpty ? 270.0 : 150.0
            let height = media.isEmpty ? space.size.height * 0.34 : 170
            ZStack {
                theme.veil.opacity(open ? 0.96 : 0)
                    .onTapGesture(perform: close)
                Image(theme.icon(lamp.icon))
                    .resizable()
                    .frame(width: open ? big : lamp.radius * 2.18, height: open ? big : lamp.radius * 2.18)
                    .shadow(color: theme.glow.opacity(open ? 0.55 : 0), radius: 40)
                    .position(open ? CGPoint(x: space.size.width / 2, y: height) : lamp.center)
                    .accessibilityHidden(true)
                text
                    .padding(.top, height + big / 2 + 22)
                    .opacity(open ? 1 : 0)
                    .offset(y: open ? 0 : 30)
                VStack {
                    Spacer()
                    Button(action: close) {
                        Image(systemName: "xmark").font(.headline).frame(width: 56, height: 56)
                    }
                    .foregroundStyle(theme.ink)
                    .background(theme.card, in: .circle)
                    .accessibilityLabel("关闭")
                    .padding(.bottom, 40)
                }
                .scaleEffect(open ? 1 : 0.4, anchor: .bottom)
                .opacity(open ? 1 : 0)
            }
        }
        .ignoresSafeArea()
        .accessibilityAddTraits(.isModal)
        .accessibilityAction(.escape, close)
        .onAppear { withAnimation(still ? nil : .interpolatingSpring(theme.morph)) { open = true } }
    }

    private var text: some View {
        ScrollViewReader { reader in
            ScrollView {
                VStack(spacing: 10) {
                    Text(lamp.item.title)
                        .font(.title2)
                        .foregroundStyle(theme.ink)
                    if let day = lamp.item.completed_on {
                        Text(verbatim: day.replacingOccurrences(of: "-", with: ".")).foregroundStyle(theme.quiet)
                    } else {
                        Text(lamp.item.regretted ? "还没做，有一点遗憾。地留着，灯亮着。" : "还没做，地留着，灯亮着。").foregroundStyle(theme.quiet)
                        if online {
                            // 先收回去，再在原地长出来
                            Button("做到了，点亮它") { close { onDid(lamp.item) } }
                                .buttonStyle(Pill(theme: theme))
                                .frame(width: 220)
                                .padding(.vertical, 12)
                        }
                    }
                    if !lamp.item.note.isEmpty {
                        Text(lamp.item.note).foregroundStyle(theme.ink).padding(.top, 4)
                    }
                    ForEach(media) { MediaCard(media: $0, url: api.file($0), theme: theme).padding(.top, 12) }
                    if online { QuoteView(item: lamp.item.id, api: api, ink: theme.ink) {
                            withAnimation(still ? nil : .easeOut(duration: 0.4)) { reader.scrollTo("底", anchor: .bottom) }
                        }
                        .padding(.top, 14)
                    }
                    Color.clear.frame(height: 130).id("底")
                }
                .multilineTextAlignment(.center)
                .padding(.horizontal, 26)
                .frame(maxWidth: .infinity)
            }
            .scrollBounceBehavior(.basedOnSize)
            .mask { // 到关闭按钮上方就淡掉，不和它叠在一起
                VStack(spacing: 0) {
                    Rectangle()
                    LinearGradient(colors: [.black, .clear], startPoint: .top, endPoint: .bottom).frame(height: 24)
                    Color.clear.frame(height: 98)
                }
            }
            .allowsHitTesting(open)
        }
    }

    private func close() { close {} }

    private func close(then: @escaping () -> Void) {
        guard !closing else { return }
        closing = true
        let onClose = { onClose(); then() }
        guard !still else { return onClose() }
        withAnimation(.interpolatingSpring(theme.morph), completionCriteria: .logicallyComplete) { open = false } completion: { onClose() }
    }
}

private struct MediaCard: View {
    let media: Media
    let url: URL?
    let theme: any Theme

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Group {
                if media.kind == "video", let url {
                    LoopingVideo(url: url)
                } else {
                    AsyncImage(url: url) { phase in
                        if let image = phase.image {
                            image.resizable().scaledToFit()
                        } else if phase.error != nil {
                            Text("这张照片没有读出来").foregroundStyle(theme.quiet).padding(40)
                        } else {
                            ProgressView().padding(40)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity)
            .background(theme.card)
            .clipShape(.rect(cornerRadius: 26))
            if !media.caption.isEmpty { Text(media.caption).foregroundStyle(theme.ink) }
            if !media.credit.isEmpty {
                Group {
                    if let source = media.source {
                        Link("来源：\(media.credit)", destination: source).underline()
                    } else {
                        Text("来源：\(media.credit)")
                    }
                }
                .font(.footnote)
                .foregroundStyle(theme.quiet)
            }
        }
        .multilineTextAlignment(.leading)
    }
}

/// 静音自动循环；要听声音就点喇叭。
private struct LoopingVideo: View {
    @State private var player: AVQueuePlayer
    @State private var looper: AVPlayerLooper
    @State private var muted = true

    init(url: URL) {
        // 播放器不会自己带上身份，要交给它
        let asset = AVURLAsset(url: url, options: [AVURLAssetHTTPCookiesKey: HTTPCookieStorage.shared.cookies(for: url) ?? []])
        let player = AVQueuePlayer()
        player.isMuted = true
        _player = State(initialValue: player)
        _looper = State(initialValue: AVPlayerLooper(player: player, templateItem: AVPlayerItem(asset: asset)))
    }

    var body: some View {
        VideoPlayer(player: player)
            .aspectRatio(4 / 3, contentMode: .fit)
            .overlay(alignment: .topTrailing) {
                Button {
                    muted.toggle()
                    player.isMuted = muted
                } label: {
                    Image(systemName: muted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                        .foregroundStyle(.white)
                        .frame(width: 44, height: 44)
                        .background(.black.opacity(0.5), in: .circle)
                }
                .accessibilityLabel(muted ? "打开声音" : "静音")
                .padding(10)
            }
            .onAppear { player.play() }
            .onDisappear { player.pause() }
    }
}
